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
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const steps = interaction?.steps;
  if (Array.isArray(steps)) {
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const text = step.content
          .filter((c: any) => c?.type === 'text' && typeof c?.text === 'string')
          .map((c: any) => c.text)
          .join('')
          .trim();
        if (text) return text;
      }
    }
  }
  const outputs = interaction?.outputs;
  if (Array.isArray(outputs)) {
    for (let i = outputs.length - 1; i >= 0; i--) {
      if (outputs[i]?.type === 'text' && typeof outputs[i]?.text === 'string') {
        return outputs[i].text.trim();
      }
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

  app.post('/api/ai/suggest-captions', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI caption suggestions are unavailable until GEMINI_API_KEY is configured in Settings > Secrets.',
      });
      return;
    }
    try {
      const { title, location, mood, tags, capturedAt, existingCaption, imageDataUrl, mediaType } =
        req.body ?? {};

      const contextLines = [
        typeof title === 'string' && title.trim() ? `Title: ${title.trim().slice(0, 140)}` : '',
        typeof location === 'string' && location.trim() ? `Location: ${location.trim().slice(0, 140)}` : '',
        typeof mood === 'string' && mood.trim() ? `Mood: ${mood.trim().slice(0, 60)}` : '',
        typeof capturedAt === 'string' && capturedAt.trim() ? `Date: ${capturedAt.trim().slice(0, 40)}` : '',
        typeof tags === 'string' && tags.trim() ? `Tags: ${tags.trim().slice(0, 200)}` : '',
        typeof existingCaption === 'string' && existingCaption.trim()
          ? `Draft note from user: ${existingCaption.trim().slice(0, 300)}`
          : '',
        mediaType === 'video' ? 'This is a video memory frame.' : '',
      ].filter(Boolean);

      const prompt = [
        'Write 3 distinct, calm, heartfelt, and inspirational photo caption suggestions for a personal memories archive.',
        'Keep each suggestion concise (1–2 sentences, warm and genuine, no hashtags, no emojis, no clichés).',
        contextLines.length > 0
          ? `Memory context:\n${contextLines.join('\n')}`
          : 'No details were entered yet—use the image (if attached) or offer timeless, serene memory captions.',
      ].join('\n\n');

      const inputParts: any[] = [];
      if (typeof imageDataUrl === 'string') {
        const inlineImage = parseDataUrl(imageDataUrl);
        if (inlineImage) {
          inputParts.push({
            type: 'image',
            mime_type: inlineImage.mimeType,
            data: inlineImage.data,
          });
        }
      }
      inputParts.push({ type: 'text', text: prompt });

      const schema = {
        type: 'object',
        properties: {
          suggestions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Three distinct, warm, inspirational memory captions.',
          },
        },
        required: ['suggestions'],
      };

      const interaction = await ai.interactions.create({
        model: MODEL,
        store: false,
        system_instruction:
          'You craft serene, poetic, emotionally honest captions for personal life memories. Output clean JSON matching the schema.',
        input: inputParts,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = extractTextFromInteraction(interaction);
      if (!text) {
        res.status(502).json({ error: 'The AI returned an empty response. Please try again.' });
        return;
      }
      const parsed = JSON.parse(text) as { suggestions?: unknown };
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 400))
            .slice(0, 4)
        : [];
      if (suggestions.length === 0) {
        res.status(502).json({ error: 'No caption suggestions were returned. Please try again.' });
        return;
      }
      res.json({ suggestions });
    } catch (err: any) {
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Failed to generate caption suggestions.' });
    }
  });

  app.post('/api/ai/suggest-titles', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI title suggestions are unavailable until GEMINI_API_KEY is configured in Settings > Secrets.',
      });
      return;
    }
    try {
      const {
        imageDataUrl,
        fileName,
        mediaType,
        location,
        mood,
        tags,
        capturedAt,
        existingTitle,
        caption,
        avoidTitles,
      } = req.body ?? {};

      const cleanFileName =
        typeof fileName === 'string' && fileName.trim()
          ? fileName.trim().replace(/\.[a-zA-Z0-9]{1,6}$/, '').slice(0, 120)
          : '';
      const avoidList = Array.isArray(avoidTitles)
        ? avoidTitles
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 90))
            .slice(0, 8)
        : [];

      const contextLines = [
        mediaType === 'video' ? 'Attached media: Video clip (shown via extracted frame).' : 'Attached media: Photo.',
        cleanFileName ? `Original file label: ${cleanFileName}` : '',
        typeof location === 'string' && location.trim() ? `Location: ${location.trim().slice(0, 140)}` : '',
        typeof mood === 'string' && mood.trim() ? `Mood: ${mood.trim().slice(0, 60)}` : '',
        typeof capturedAt === 'string' && capturedAt.trim() ? `Date: ${capturedAt.trim().slice(0, 40)}` : '',
        typeof tags === 'string' && tags.trim() ? `Tags: ${tags.trim().slice(0, 200)}` : '',
        typeof caption === 'string' && caption.trim() ? `Caption note: ${caption.trim().slice(0, 300)}` : '',
        typeof existingTitle === 'string' && existingTitle.trim()
          ? `Draft title from user: ${existingTitle.trim().slice(0, 120)}`
          : '',
        avoidList.length > 0
          ? `Offer fresh ideas distinct from: ${avoidList.join(' | ')}`
          : '',
      ].filter(Boolean);

      const prompt = [
        'Suggest 3 distinct, inspiring, heartfelt, and memorable titles for a personal photo/video archive entry.',
        'Ground every title directly in what is visible in the attached image or video frame whenever provided.',
        'Rules: 2 to 7 words each, natural Title Case, no quotation marks, no emojis, no hashtags, no numbering, no file extensions, no clichés.',
        `Memory context:\n${contextLines.join('\n')}`,
      ].join('\n\n');

      const inputParts: any[] = [];
      if (typeof imageDataUrl === 'string') {
        const inlineImage = parseDataUrl(imageDataUrl);
        if (inlineImage) {
          inputParts.push({
            type: 'image',
            mime_type: inlineImage.mimeType,
            data: inlineImage.data,
          });
        }
      }
      inputParts.push({ type: 'text', text: prompt });

      const schema = {
        type: 'object',
        properties: {
          suggestions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Three distinct, concise, inspiring memory titles (2 to 7 words each).',
          },
        },
        required: ['suggestions'],
      };

      const interaction = await ai.interactions.create({
        model: MODEL,
        store: false,
        system_instruction:
          'You name cherished personal photos and videos with short, vivid, emotionally warm titles. Output clean JSON matching the schema.',
        input: inputParts,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = extractTextFromInteraction(interaction);
      if (!text) {
        res.status(502).json({ error: 'The AI returned an empty response. Please try again.' });
        return;
      }
      const parsed = JSON.parse(text) as { suggestions?: unknown };
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) =>
              s
                .trim()
                .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
                .replace(/^\d+[.)]\s*/, '')
                .slice(0, 90)
                .trim()
            )
            .filter((s) => s.length > 0)
            .slice(0, 4)
        : [];
      if (suggestions.length === 0) {
        res.status(502).json({ error: 'No title suggestions were returned. Please try again.' });
        return;
      }
      res.json({ suggestions });
    } catch (err: any) {
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Failed to generate title suggestions.' });
    }
  });

  // =========================================================================
  // Live Viral Asia Music Discovery & Real Audio Preview Search
  // =========================================================================

  interface ItunesTrackResult {
    title: string;
    artist: string;
    previewUrl: string;
    artworkUrl: string;
    trackViewUrl: string;
  }

  async function searchItunesTracks(
    query: string,
    limit = 6,
    country = 'PH'
  ): Promise<ItunesTrackResult[]> {
    const cleanQ = query.trim().slice(0, 120);
    if (!cleanQ) return [];
    const safeCountry = /^[A-Z]{2}$/.test(country) ? country : 'PH';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=music&entity=song&country=${safeCountry}&limit=${Math.max(1, Math.min(10, limit))}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) return [];
      const json = (await resp.json()) as { results?: Array<Record<string, any>> };
      const rows = Array.isArray(json.results) ? json.results : [];
      return rows
        .map((r) => ({
          title: typeof r.trackName === 'string' ? r.trackName.trim().slice(0, 140) : '',
          artist: typeof r.artistName === 'string' ? r.artistName.trim().slice(0, 140) : '',
          previewUrl: typeof r.previewUrl === 'string' && r.previewUrl.startsWith('https://') ? r.previewUrl : '',
          artworkUrl:
            typeof r.artworkUrl100 === 'string' && r.artworkUrl100.startsWith('https://')
              ? r.artworkUrl100.replace('100x100bb', '300x300bb')
              : '',
          trackViewUrl:
            typeof r.trackViewUrl === 'string' && r.trackViewUrl.startsWith('https://')
              ? r.trackViewUrl
              : '',
        }))
        .filter((t) => Boolean(t.title && t.artist));
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  function regionToItunesCountry(region: string): string {
    const lower = region.toLowerCase();
    if (lower.includes('philippines') || lower.includes('opm') || lower.includes('p-pop')) return 'PH';
    if (lower.includes('korea') || lower.includes('k-pop')) return 'KR';
    if (lower.includes('japan') || lower.includes('j-pop')) return 'JP';
    if (lower.includes('thailand') || lower.includes('sea')) return 'TH';
    if (lower.includes('taiwan') || lower.includes('c-pop')) return 'TW';
    return 'PH';
  }

  app.get('/api/music/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const country = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : 'PH';
      if (q.length < 2) {
        res.json({ tracks: [] });
        return;
      }
      let tracks = await searchItunesTracks(q, 8, country);
      if (tracks.length === 0 && country !== 'US') {
        tracks = await searchItunesTracks(q, 8, 'US');
      }
      res.json({ tracks });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Could not search music right now.' });
    }
  });

  interface LiveChartTrack {
    title: string;
    artist: string;
    region: string;
    countryCode: string;
    rank: number;
    vibe?: string;
    previewUrl?: string;
    artworkUrl?: string;
    trackViewUrl?: string;
    sourceUrl?: string;
  }

  async function fetchItunesTopChart(
    countryCode: string,
    regionLabel: string,
    limit = 10
  ): Promise<LiveChartTrack[]> {
    const code = /^[a-z]{2}$/.test(countryCode.toLowerCase()) ? countryCode.toLowerCase() : 'ph';
    const url = `https://itunes.apple.com/${code}/rss/topsongs/limit=${Math.max(5, Math.min(25, limit))}/json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) return [];
      const data = (await resp.json()) as { feed?: { entry?: Array<Record<string, any>> } };
      const entries = Array.isArray(data.feed?.entry) ? data.feed!.entry! : [];
      return entries
        .map((e, idx): LiveChartTrack | null => {
          const title = typeof e['im:name']?.label === 'string' ? e['im:name'].label.trim() : '';
          const artist = typeof e['im:artist']?.label === 'string' ? e['im:artist'].label.trim() : '';
          if (!title || !artist) return null;
          const imgs = Array.isArray(e['im:image']) ? e['im:image'] : [];
          const bestImg = imgs[imgs.length - 1]?.label;
          const artworkUrl =
            typeof bestImg === 'string' && bestImg.startsWith('https://')
              ? bestImg.replace(/\/\d+x\d+bb\./, '/300x300bb.')
              : undefined;
          const links = Array.isArray(e.link) ? e.link : [];
          let previewUrl: string | undefined;
          let trackViewUrl: string | undefined;
          for (const lk of links) {
            const attrs = lk?.attributes;
            if (!attrs || typeof attrs.href !== 'string') continue;
            if (attrs.rel === 'enclosure' && attrs.href.startsWith('https://')) {
              previewUrl = attrs.href;
            } else if (attrs.rel === 'alternate' && attrs.href.startsWith('https://')) {
              trackViewUrl = attrs.href;
            }
          }
          const chartUrl = `https://rss.marketingtools.apple.com/api/v2/${code}/music/most-played/10/songs.json`;
          return {
            title: title.slice(0, 140),
            artist: artist.slice(0, 140),
            region: `${regionLabel} · #${idx + 1}`,
            countryCode: code.toUpperCase(),
            rank: idx + 1,
            previewUrl,
            artworkUrl,
            trackViewUrl,
            sourceUrl: trackViewUrl || chartUrl,
          };
        })
        .filter((item): item is LiveChartTrack => Boolean(item));
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchLiveAsiaChartPool(region: string): Promise<{
    tracks: LiveChartTrack[];
    sources: Array<{ url: string; title: string }>;
  }> {
    const lower = region.toLowerCase();
    let targets: Array<{ code: string; label: string; limit: number }>;
    if (lower.includes('philippines') || lower.includes('opm') || lower.includes('p-pop')) {
      targets = [{ code: 'ph', label: 'Philippines Top', limit: 20 }];
    } else if (lower.includes('korea') || lower.includes('k-pop')) {
      targets = [{ code: 'kr', label: 'Korea Top', limit: 20 }];
    } else if (lower.includes('japan') || lower.includes('j-pop')) {
      targets = [{ code: 'jp', label: 'Japan Top', limit: 20 }];
    } else if (lower.includes('thailand') || lower.includes('sea')) {
      targets = [
        { code: 'th', label: 'Thailand Top', limit: 12 },
        { code: 'sg', label: 'Singapore Top', limit: 12 },
      ];
    } else if (lower.includes('taiwan') || lower.includes('c-pop')) {
      targets = [{ code: 'tw', label: 'Taiwan Top', limit: 20 }];
    } else {
      targets = [
        { code: 'ph', label: 'Philippines', limit: 8 },
        { code: 'kr', label: 'Korea', limit: 8 },
        { code: 'jp', label: 'Japan', limit: 8 },
        { code: 'th', label: 'Thailand', limit: 8 },
        { code: 'tw', label: 'Taiwan', limit: 8 },
      ];
    }

    const groups = await Promise.all(
      targets.map((t) => fetchItunesTopChart(t.code, t.label, t.limit))
    );
    const seen = new Set<string>();
    const tracks: LiveChartTrack[] = [];
    // Interleave across countries for diverse All Asia results
    const maxLen = Math.max(0, ...groups.map((g) => g.length));
    for (let i = 0; i < maxLen; i++) {
      for (const g of groups) {
        const t = g[i];
        if (!t) continue;
        const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        tracks.push(t);
      }
    }
    const sources = targets.map((t) => ({
      url: `https://music.apple.com/${t.code}/browse/top-charts/songs`,
      title: `Apple Music Top Charts (${t.label})`,
    }));
    return { tracks, sources };
  }

  app.get('/api/music/charts', async (req, res) => {
    try {
      const region = typeof req.query.region === 'string' ? req.query.region : 'All Asia';
      const { tracks, sources } = await fetchLiveAsiaChartPool(region);
      res.json({ tracks: tracks.slice(0, 12), sources });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Could not load live Asia music charts.' });
    }
  });

  app.post('/api/ai/suggest-music', async (req, res) => {
    try {
      const { imageDataUrl, region, mood, title, caption, avoidTracks } = req.body ?? {};
      const selectedRegion =
        typeof region === 'string' && region.trim() ? region.trim().slice(0, 80) : 'All Asia';
      const avoidSet = new Set(
        (Array.isArray(avoidTracks) ? avoidTracks : [])
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toLowerCase())
      );

      // 1) Fetch real, live trending songs across Asia from official Apple Music / iTunes RSS feeds
      const { tracks: livePool, sources } = await fetchLiveAsiaChartPool(selectedRegion);
      if (livePool.length === 0) {
        res.status(502).json({ error: 'Could not reach live Asia music charts right now. Please try again.' });
        return;
      }

      const freshPool = livePool.filter(
        (t) => !avoidSet.has(`${t.title} - ${t.artist}`.toLowerCase())
      );
      const pool = freshPool.length >= 5 ? freshPool : livePool;

      // 2) Use Gemini (without paid/rate-limited google_search tool) to match the picture mood to live chart songs
      const ai = getAiClient();
      let selected: LiveChartTrack[] = [];
      let curatedByAi = false;

      if (ai) {
        try {
          const catalogText = pool
            .slice(0, 28)
            .map((t, idx) => `${idx}: "${t.title}" by ${t.artist} [${t.region}]`)
            .join('\n');

          const contextLines = [
            typeof mood === 'string' && mood.trim() ? `Mood: ${mood.trim().slice(0, 80)}` : '',
            typeof title === 'string' && title.trim() ? `Picture title: ${title.trim().slice(0, 140)}` : '',
            typeof caption === 'string' && caption.trim() ? `Caption note: ${caption.trim().slice(0, 240)}` : '',
          ].filter(Boolean);

          const prompt = [
            `Pick the 5 best-matching songs from this LIVE ${selectedRegion} Top Charts list for the attached photo/collage.`,
            'Choose varied regions when multiple regions appear. Write one short, warm vibe reason (5-11 words) explaining why each song matches the picture.',
            contextLines.length ? `Memory context:\n${contextLines.join('\n')}` : '',
            `LIVE Chart Songs:\n${catalogText}`,
          ]
            .filter(Boolean)
            .join('\n\n');

          const inputParts: any[] = [];
          if (typeof imageDataUrl === 'string') {
            const inlineImage = parseDataUrl(imageDataUrl);
            if (inlineImage) {
              inputParts.push({
                type: 'image',
                mime_type: inlineImage.mimeType,
                data: inlineImage.data,
              });
            }
          }
          inputParts.push({ type: 'text', text: prompt });

          const schema = {
            type: 'object',
            properties: {
              picks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    index: { type: 'integer' },
                    vibe: { type: 'string' },
                  },
                  required: ['index', 'vibe'],
                },
              },
            },
            required: ['picks'],
          };

          const interaction = await ai.interactions.create({
            model: MODEL,
            store: false,
            system_instruction:
              'You are a music curator pairing live viral Asian chart hits with cherished photos and collages. Return clean JSON matching the schema.',
            input: inputParts,
            generation_config: { thinking_level: 'low' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
          });

          const rawText = extractTextFromInteraction(interaction);
          if (rawText) {
            const parsed = JSON.parse(rawText) as { picks?: Array<{ index?: number; vibe?: string }> };
            const usedIdx = new Set<number>();
            for (const pick of parsed.picks ?? []) {
              const i = typeof pick?.index === 'number' ? Math.floor(pick.index) : -1;
              if (i >= 0 && i < pool.length && !usedIdx.has(i)) {
                usedIdx.add(i);
                selected.push({
                  ...pool[i],
                  vibe: typeof pick.vibe === 'string' ? pick.vibe.trim().slice(0, 180) : undefined,
                });
              }
              if (selected.length >= 5) break;
            }
            curatedByAi = selected.length > 0;
          }
        } catch {
          // Gracefully serve the real live Apple Music Asia chart pool when Gemini is rate-limited
          selected = [];
        }
      }

      if (selected.length === 0) {
        selected = pool.slice(0, 6).map((t) => ({
          ...t,
          vibe: `Trending now on ${t.region}`,
        }));
      }

      // Ensure tracks missing an RSS enclosure get enriched via iTunes Search if possible
      const enriched = await Promise.all(
        selected.map(async (track) => {
          if (track.previewUrl && track.artworkUrl) return track;
          const hits = await searchItunesTracks(`${track.title} ${track.artist}`, 1, track.countryCode);
          const hit = hits[0];
          return {
            ...track,
            previewUrl: track.previewUrl || hit?.previewUrl || undefined,
            artworkUrl: track.artworkUrl || hit?.artworkUrl || undefined,
            trackViewUrl: track.trackViewUrl || hit?.trackViewUrl || undefined,
          };
        })
      );

      res.json({
        tracks: enriched,
        sources,
        curatedByAi,
      });
    } catch (err: any) {
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Failed to discover viral Asian songs.' });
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
