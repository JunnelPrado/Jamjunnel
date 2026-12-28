import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function readLocalAssetAsBase64(assetPath: string): { data: string; mimeType: string } | null {
  if (!assetPath || typeof assetPath !== 'string') return null;
  const normalized = assetPath.replace(/^\/+/, '');
  if (!normalized.startsWith('assets/aistudio/')) return null;
  const allowedRoot = path.resolve(__dirname, 'public/assets/aistudio');
  const resolved = path.resolve(__dirname, 'public', normalized);
  if (!resolved.startsWith(allowedRoot + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  const ext = path.extname(resolved).toLowerCase();
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return {
    data: fs.readFileSync(resolved).toString('base64'),
    mimeType,
  };
}

function parseDataUrl(dataUrl: string): { data: string; mimeType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function extractTextFromInteraction(interaction: any): string {
  const outputs = interaction?.outputs;
  if (!Array.isArray(outputs)) return '';
  for (let i = outputs.length - 1; i >= 0; i--) {
    if (outputs[i]?.type === 'text' && typeof outputs[i]?.text === 'string') {
      return outputs[i].text;
    }
  }
  return '';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
  });

  app.get('/api/download/htdocs.zip', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'public/htdocs.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'htdocs.zip is not available.' });
      return;
    }
    const stat = fs.statSync(zipPath);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', 'attachment; filename="htdocs.zip"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(zipPath).pipe(res);
  });

  app.get('/api/htdocs/list', (_req, res) => {
    const htdocsDir = path.resolve(__dirname, 'htdocs');
    if (!fs.existsSync(htdocsDir)) {
      res.json({ files: [] });
      return;
    }
    const files = fs
      .readdirSync(htdocsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => ({
        name: entry.name,
        size: fs.statSync(path.join(htdocsDir, entry.name)).size,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json({ files });
  });

  app.get('/api/htdocs/file/:name', (req, res) => {
    const requested = String(req.params.name || '');
    if (!requested || path.basename(requested) !== requested) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const htdocsDir = path.resolve(__dirname, 'htdocs');
    const target = path.resolve(htdocsDir, requested);
    if (!target.startsWith(htdocsDir + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.download(target, requested);
  });

  app.post('/api/ai/analyze-memory', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI analysis is unavailable until GEMINI_API_KEY is configured in the server environment.',
      });
      return;
    }
    try {
      const { imageDataUrl, assetPath, mediaType, existingTitle, knownPeople } = req.body ?? {};
      const peopleSummary = Array.isArray(knownPeople)
        ? knownPeople
            .slice(0, 20)
            .map((p: any) => `${String(p.id)}: ${String(p.name)} (${String(p.notes || p.relationship || '')})`)
            .join('; ')
        : '';

      let inlineImage: { data: string; mimeType: string } | null = null;
      if (typeof imageDataUrl === 'string') {
        inlineImage = parseDataUrl(imageDataUrl);
      } else if (typeof assetPath === 'string') {
        inlineImage = readLocalAssetAsBase64(assetPath);
      }

      const prompt = [
        'Analyze this personal couple photo/video frame for a curated memories archive.',
        existingTitle ? `Current title: "${String(existingTitle).slice(0, 120)}".` : '',
        mediaType === 'video' ? 'This is a video frame/thumbnail.' : '',
        peopleSummary ? `Known archive people: ${peopleSummary}.` : '',
        'Return concise, warm editorial metadata and normalized [ymin, xmin, ymax, xmax] face bounding boxes on a 0-1000 scale for clearly visible faces.',
        'If a face matches a known person by description, include their exact personId and name; otherwise set personId to null and label to "Unidentified".',
      ]
        .filter(Boolean)
        .join('\n');

      const inputParts: any[] = [{ type: 'text', text: prompt }];
      if (inlineImage) {
        inputParts.push({
          type: 'image',
          data: inlineImage.data,
          mime_type: inlineImage.mimeType,
        });
      }

      const schema = {
        type: 'object',
        properties: {
          suggestedTitle: { type: 'string' },
          caption: { type: 'string' },
          locationCue: { type: 'string' },
          mood: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          detectedFaces: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                box: { type: 'array', items: { type: 'number' } },
                personId: { type: ['string', 'null'] },
                label: { type: 'string' },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                expression: { type: 'string' },
                appearanceNote: { type: 'string' },
              },
              required: ['box', 'label', 'confidence'],
            },
          },
        },
        required: ['suggestedTitle', 'caption', 'mood', 'tags', 'detectedFaces'],
      };

      const interaction = await ai.interactions.create({
        model: MODEL,
        store: false,
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = extractTextFromInteraction(interaction);
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to analyze memory.' });
    }
  });

  app.post('/api/ai/suggest-album', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI album suggestions are unavailable until GEMINI_API_KEY is configured.',
      });
      return;
    }
    try {
      const memories = Array.isArray(req.body?.memories) ? req.body.memories.slice(0, 30) : [];
      const summary = memories
        .map(
          (m: any) =>
            `- ${String(m.title || 'Untitled')} (${String(m.capturedAt || '')}, ${String(m.location || '')}, mood: ${String(m.mood || '')}, tags: ${(Array.isArray(m.tags) ? m.tags : []).join(', ')})`
        )
        .join('\n');

      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          category: { type: 'string', enum: ['travel', 'everyday', 'milestones', 'video-reels'] },
        },
        required: ['title', 'description', 'category'],
      };

      const interaction = await ai.interactions.create({
        model: MODEL,
        store: false,
        input: `Based on these archive memories, propose one compelling new album idea that groups them thoughtfully.\n${summary}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = extractTextFromInteraction(interaction);
      res.json(JSON.parse(text));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to suggest album.' });
    }
  });

  app.post('/api/ai/admin-insights', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI insights are unavailable until GEMINI_API_KEY is configured.',
      });
      return;
    }
    try {
      const stats = req.body?.summaryStats ?? {};
      const schema = {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                action: { type: 'string' },
                priority: { type: 'string', enum: ['high', 'medium', 'low'] },
              },
              required: ['title', 'action', 'priority'],
            },
          },
        },
        required: ['headline', 'recommendations'],
      };

      const interaction = await ai.interactions.create({
        model: MODEL,
        store: false,
        input: `You are an archive curation advisor. Review these real archive metrics and return one concise headline plus 3 practical curation recommendations:\n${JSON.stringify(stats).slice(0, 4000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = extractTextFromInteraction(interaction);
      res.json(JSON.parse(text));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to generate insights.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
