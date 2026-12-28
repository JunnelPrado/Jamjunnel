import type { HolidayStickerId } from '../utils/holiday';

interface HolidayStickerArtProps {
  id: HolidayStickerId;
  className?: string;
}

export function HolidayStickerArt({ id, className = 'h-8 w-8' }: HolidayStickerArtProps) {
  switch (id) {
    case 'tree':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <path
              d="M32 4 L39 16 L43 16 L39 24 L49 34 L43 36 L53 47 L40 47 L40 57 L24 57 L24 47 L11 47 L21 36 L15 34 L25 24 L21 16 L25 16 Z"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <rect x="27.5" y="45" width="9" height="9" rx="2" fill="#78350F" />
            <polygon points="32,20 15,46 49,46" fill="#15803D" />
            <polygon points="32,14 19,35 45,35" fill="#16A34A" />
            <polygon points="32,9 23,24 41,24" fill="#22C55E" />
            <circle cx="27" cy="30" r="2.7" fill="#F43F5E" />
            <circle cx="37" cy="33" r="2.6" fill="#FBBF24" />
            <circle cx="24" cy="41" r="2.8" fill="#38BDF8" />
            <circle cx="33" cy="40" r="2.6" fill="#F43F5E" />
            <circle cx="40" cy="42" r="2.4" fill="#FDE047" />
            <path
              d="M32 5 L34.2 10.2 L39.8 10.7 L35.5 14.3 L36.8 19.8 L32 16.9 L27.2 19.8 L28.5 14.3 L24.2 10.7 L29.8 10.2 Z"
              fill="#FBBF24"
              stroke="#B45309"
              strokeWidth="1"
            />
          </g>
        </svg>
      );

    case 'sparkler':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="32" r="25" fill="#FFFFFF" />
            <circle cx="32" cy="32" r="21" fill="#1E1B4B" />
            <g stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round">
              <line x1="32" y1="14" x2="32" y2="21" />
              <line x1="32" y1="43" x2="32" y2="50" />
              <line x1="14" y1="32" x2="21" y2="32" />
              <line x1="43" y1="32" x2="50" y2="32" />
              <line x1="19" y1="19" x2="24" y2="24" />
              <line x1="40" y1="40" x2="45" y2="45" />
              <line x1="45" y1="19" x2="40" y2="24" />
              <line x1="24" y1="40" x2="19" y2="45" />
            </g>
            <path
              d="M32 17 L34.7 26.8 L44.5 22 L38.5 29.8 L47 34.5 L37.2 35 L39.5 44.5 L32 37.8 L24.5 44.5 L26.8 35 L17 34.5 L25.5 29.8 L19.5 22 L29.3 26.8 Z"
              fill="#FBBF24"
            />
            <circle cx="32" cy="32" r="4.5" fill="#FEF08A" />
            <circle cx="23" cy="18" r="1.8" fill="#38BDF8" />
            <circle cx="43" cy="20" r="1.7" fill="#FB7185" />
            <circle cx="45" cy="41" r="1.9" fill="#FDE047" />
            <circle cx="20" cy="42" r="1.6" fill="#A78BFA" />
          </g>
        </svg>
      );

    case 'lantern':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <rect x="28" y="6" width="8" height="8" rx="2" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3" />
            <ellipse cx="32" cy="31" rx="20" ry="16" fill="#FFFFFF" />
            <rect x="29" y="45" width="6" height="13" rx="3" fill="#FFFFFF" />
            <line x1="32" y1="7" x2="32" y2="14" stroke="#B45309" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="23" y="13" width="18" height="5" rx="2" fill="#D97706" stroke="#92400E" strokeWidth="1" />
            <rect x="24" y="43" width="16" height="5" rx="2" fill="#D97706" stroke="#92400E" strokeWidth="1" />
            <ellipse cx="32" cy="30.5" rx="16.5" ry="13.5" fill="#DC2626" />
            <ellipse cx="32" cy="30.5" rx="10" ry="13.5" fill="none" stroke="#FCA5A5" strokeWidth="1.3" opacity="0.65" />
            <ellipse cx="32" cy="30.5" rx="4.5" ry="13.5" fill="none" stroke="#FDE047" strokeWidth="1.3" opacity="0.7" />
            <circle cx="32" cy="30.5" r="4" fill="#FBBF24" />
            <line x1="32" y1="48" x2="32" y2="55" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="29" y1="49" x2="27.5" y2="56" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="35" y1="49" x2="36.5" y2="56" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'wreath':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="32" r="25" fill="#FFFFFF" />
            <circle cx="32" cy="32" r="20" fill="none" stroke="#15803D" strokeWidth="10" />
            <circle cx="32" cy="32" r="19" fill="none" stroke="#22C55E" strokeWidth="4" strokeDasharray="6 6" />
            <circle cx="18" cy="26" r="2.8" fill="#E11D48" />
            <circle cx="46" cy="26" r="2.8" fill="#E11D48" />
            <circle cx="22" cy="44" r="2.5" fill="#FBBF24" />
            <circle cx="42" cy="44" r="2.5" fill="#FBBF24" />
            <circle cx="32" cy="50" r="2.4" fill="#E11D48" />
            <path d="M32 14 C25 7, 17 11, 21 18 C25 19, 29 17, 32 14 Z" fill="#BE123C" />
            <path d="M32 14 C39 7, 47 11, 43 18 C39 19, 35 17, 32 14 Z" fill="#E11D48" />
            <path d="M29 16 L24 27 L30 24 Z" fill="#BE123C" />
            <path d="M35 16 L40 27 L34 24 Z" fill="#BE123C" />
            <circle cx="32" cy="14" r="3" fill="#9F1239" />
          </g>
        </svg>
      );

    case 'snowman':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="42" r="17" fill="#FFFFFF" />
            <circle cx="32" cy="24" r="13" fill="#FFFFFF" />
            <rect x="20" y="9" width="24" height="5" rx="2" fill="#FFFFFF" />
            <circle cx="32" cy="42" r="13.5" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
            <circle cx="32" cy="24" r="10.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="22" y="13" width="20" height="3.5" rx="1.5" fill="#0F172A" />
            <rect x="25" y="6" width="14" height="8" rx="1.5" fill="#0F172A" />
            <rect x="25" y="10.5" width="14" height="2.5" fill="#BE123C" />
            <path d="M23 31 C28 35, 36 35, 41 31 L42 35 C37 38, 27 38, 22 35 Z" fill="#E11D48" />
            <path d="M37 34 L41 44 L36 45 L33 35 Z" fill="#BE123C" />
            <circle cx="28.5" cy="22" r="1.5" fill="#0F172A" />
            <circle cx="35.5" cy="22" r="1.5" fill="#0F172A" />
            <polygon points="32,24 41,26 32,27.5" fill="#EA580C" />
            <circle cx="32" cy="41" r="1.8" fill="#0F172A" />
            <circle cx="32" cy="47" r="1.8" fill="#0F172A" />
          </g>
        </svg>
      );

    case 'heart':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <path
              d="M32 54 C32 54, 10 40, 10 23 C10 14.5, 16.5 9, 24 9 C28.2 9, 30.8 11.2, 32 13.8 C33.2 11.2, 35.8 9, 40 9 C47.5 9, 54 14.5, 54 23 C54 40, 32 54, 32 54 Z"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M32 51 C32 51, 13 38.5, 13 23.5 C13 16.8, 18.2 12, 24.2 12 C28.2 12, 30.8 14.3, 32 17 C33.2 14.3, 35.8 12, 39.8 12 C45.8 12, 51 16.8, 51 23.5 C51 38.5, 32 51, 32 51 Z"
              fill="#E11D48"
            />
            <path
              d="M21 19 C18.5 20.5, 17.5 23, 17.8 25.5"
              fill="none"
              stroke="#FFE4E6"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>
      );

    case 'flower':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="30" r="22" fill="#FFFFFF" />
            <ellipse cx="22" cy="49" rx="10" ry="6" transform="rotate(-22 22 49)" fill="#FFFFFF" />
            <ellipse cx="42" cy="49" rx="10" ry="6" transform="rotate(22 42 49)" fill="#FFFFFF" />
            <ellipse cx="23" cy="48" rx="7.5" ry="4" transform="rotate(-24 23 48)" fill="#16A34A" />
            <ellipse cx="41" cy="48" rx="7.5" ry="4" transform="rotate(24 41 48)" fill="#22C55E" />
            <circle cx="32" cy="18" r="9.5" fill="#F472B6" />
            <circle cx="43.5" cy="26.5" r="9.5" fill="#EC4899" />
            <circle cx="39" cy="40" r="9.5" fill="#F472B6" />
            <circle cx="25" cy="40" r="9.5" fill="#EC4899" />
            <circle cx="20.5" cy="26.5" r="9.5" fill="#F472B6" />
            <circle cx="32" cy="30" r="8" fill="#FBBF24" stroke="#D97706" strokeWidth="1.2" />
            <circle cx="29.5" cy="27.8" r="2" fill="#FEF08A" />
          </g>
        </svg>
      );

    case 'egg':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <path
              d="M32 7 C43 7, 52 24, 52 38 C52 50, 43 57, 32 57 C21 57, 12 50, 12 38 C12 24, 21 7, 32 7 Z"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="4"
            />
            <path
              d="M32 10 C41.5 10, 49 25, 49 38 C49 48.2, 41.5 54, 32 54 C22.5 54, 15 48.2, 15 38 C15 25, 22.5 10, 32 10 Z"
              fill="#A78BFA"
            />
            <path
              d="M17.2 28 Q24.5 22 32 28 T46.8 28 L47.5 34 Q40 28 32 34 T16.5 34 Z"
              fill="#FDE047"
            />
            <path
              d="M15.4 40 Q24 45 32 40 T48.6 40 L47.5 46 Q40 50.5 32 46 T16.5 46 Z"
              fill="#38BDF8"
            />
            <circle cx="26" cy="20" r="2.2" fill="#FDE047" />
            <circle cx="38" cy="20" r="2.2" fill="#F9A8D4" />
            <circle cx="32" cy="17" r="2" fill="#FFFFFF" />
            <circle cx="24" cy="49" r="2" fill="#F9A8D4" />
            <circle cx="32" cy="50" r="2" fill="#FDE047" />
            <circle cx="40" cy="49" r="2" fill="#FFFFFF" />
          </g>
        </svg>
      );

    case 'earth':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="34" r="23" fill="#FFFFFF" />
            <circle cx="32" cy="34" r="19.5" fill="#0284C7" />
            <path
              d="M20 23 C25 20, 30 22, 31 27 C32 31, 27 33, 25 36 C22 40, 26 44, 24 48 C18 44, 14 38, 15 31 C16 28, 17 25, 20 23 Z"
              fill="#22C55E"
            />
            <path
              d="M36 18 C42 20, 48 25, 49 32 C45 33, 41 31, 39 34 C37 37, 42 40, 44 43 C42 46, 39 48, 36 48 C34 43, 33 38, 35 33 C37 28, 34 22, 36 18 Z"
              fill="#16A34A"
            />
            <path
              d="M26 20 C29 18, 34 18, 37 20"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
            />
            <path
              d="M39 16 C43 7, 51 8, 52 14 C47 19, 42 19, 39 16 Z"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M39 16 C43 8, 50 9, 51 14 C47 18, 42 18, 39 16 Z"
              fill="#15803D"
            />
            <path d="M40 16 Q45 13 49 14" fill="none" stroke="#86EFAC" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'sun':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <circle cx="32" cy="32" r="24" fill="#FFFFFF" />
            <g stroke="#F59E0B" strokeWidth="4" strokeLinecap="round">
              <line x1="32" y1="8" x2="32" y2="14" />
              <line x1="32" y1="50" x2="32" y2="56" />
              <line x1="8" y1="32" x2="14" y2="32" />
              <line x1="50" y1="32" x2="56" y2="32" />
              <line x1="15" y1="15" x2="19.5" y2="19.5" />
              <line x1="44.5" y1="44.5" x2="49" y2="49" />
              <line x1="49" y1="15" x2="44.5" y2="19.5" />
              <line x1="19.5" y1="44.5" x2="15" y2="49" />
            </g>
            <circle cx="32" cy="32" r="13" fill="#FBBF24" stroke="#D97706" strokeWidth="1.5" />
            <circle cx="28" cy="28" r="3.5" fill="#FEF08A" />
          </g>
        </svg>
      );

    case 'leaf':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <path
              d="M32 6 L37 18 L45 14 L42 24 L54 24 L47 33 L52 38 L40 41 L41 47 L34 45 L34 57 L30 57 L30 45 L23 47 L24 41 L12 38 L17 33 L10 24 L22 24 L19 14 L27 18 Z"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M32 9 L36.5 20 L44 16 L41 26 L51 26 L44.5 34 L49 38 L38.5 40.5 L39.5 45 L32 42.5 L24.5 45 L25.5 40.5 L15 38 L19.5 34 L13 26 L23 26 L20 16 L27.5 20 Z"
              fill="#EA580C"
            />
            <path
              d="M32 14 L35 24 L42 27 L35 33 L32 41 L29 33 L22 27 L29 24 Z"
              fill="#F59E0B"
              opacity="0.7"
            />
            <path d="M32 43 L32 55" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" />
            <path d="M32 41 L32 18 M32 34 L21 28 M32 34 L43 28" stroke="#7C2D12" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'pumpkin':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <rect x="28.5" y="10" width="7" height="10" rx="2.5" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3" />
            <ellipse cx="32" cy="36" rx="22" ry="18" fill="#FFFFFF" />
            <path d="M30 12 L34 12 L35 21 L29 21 Z" fill="#15803D" />
            <ellipse cx="22" cy="36" rx="10" ry="14" fill="#EA580C" />
            <ellipse cx="42" cy="36" rx="10" ry="14" fill="#EA580C" />
            <ellipse cx="32" cy="36" rx="11" ry="15" fill="#F97316" stroke="#C2410C" strokeWidth="1" />
            <path d="M26 24 C23 28, 22 33, 22 38" fill="none" stroke="#FDBA74" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            <polygon points="24,33 29,33 26.5,29" fill="#FEF08A" />
            <polygon points="35,33 40,33 37.5,29" fill="#FEF08A" />
            <path d="M23 41 Q32 47 41 41 Q37 44 32 44 Q27 44 23 41 Z" fill="#7C2D12" />
          </g>
        </svg>
      );

    case 'candle':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <ellipse cx="32" cy="17" rx="9" ry="12" fill="#FFFFFF" />
            <rect x="19" y="27" width="26" height="29" rx="5" fill="#FFFFFF" />
            <ellipse cx="32" cy="53" rx="20" ry="6" fill="#FFFFFF" />
            <ellipse cx="32" cy="52" rx="16.5" ry="4" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1" />
            <rect x="22" y="29" width="20" height="23" rx="2.5" fill="#FEF3C7" stroke="#E5E7EB" strokeWidth="1.2" />
            <path d="M22 31 Q26 36 28 31 Q30 39 32 34 Q36 37 42 31" fill="#FDE68A" opacity="0.75" />
            <line x1="32" y1="29" x2="32" y2="24" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
            <path
              d="M32 7 C37 13, 39 18, 37 22 C35.5 25, 28.5 25, 27 22 C25 18, 27 13, 32 7 Z"
              fill="#F59E0B"
            />
            <path
              d="M32 12 C34.5 16, 35.5 19, 34 21.5 C33 23, 31 23, 30 21.5 C28.5 19, 29.5 16, 32 12 Z"
              fill="#FEF08A"
            />
          </g>
        </svg>
      );

    case 'gift':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g>
            <rect x="10" y="21" width="44" height="35" rx="6" fill="#FFFFFF" />
            <rect x="14" y="28" width="36" height="24" rx="3" fill="#1E40AF" />
            <rect x="12" y="22" width="40" height="8" rx="2.5" fill="#2563EB" />
            <rect x="28.5" y="22" width="7" height="30" fill="#FBBF24" />
            <path d="M32 22 C24 10, 15 14, 20 22 Z" fill="#F59E0B" />
            <path d="M32 22 C40 10, 49 14, 44 22 Z" fill="#FBBF24" />
            <circle cx="32" cy="22" r="3" fill="#D97706" />
          </g>
        </svg>
      );
  }
}
