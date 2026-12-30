import type {
  HolidayCalendarEntry,
  HolidayConfig,
  HolidayMovableRule,
  HolidayStickerType,
  ResolvedHolidayGreeting,
} from '../types';

export type HolidayStickerId = HolidayStickerType;

export interface HolidayStickerSpec {
  id: HolidayStickerId;
  shortLabel: string;
  seasonTag: string;
  greeting: string;
  message: string;
  accentHex: string;
}

export interface HolidayThemeSpec {
  bannerClass: string;
  labelClass: string;
  shimmerClass: string;
  hoverBorderClass: string;
  twinkleClass: string;
  particleClass: string;
  glideSymbols: readonly string[];
  burstColors: readonly string[];
  burstSymbols: readonly string[];
}

export const HOLIDAY_STICKERS: readonly HolidayStickerSpec[] = [
  {
    id: 'sparkler',
    shortLabel: 'Fireworks',
    seasonTag: 'New Year',
    greeting: 'Happy New Year 2027',
    message: 'Cheers to fresh horizons, quiet mornings, and new chapters waiting to be captured together.',
    accentHex: '#D97706',
  },
  {
    id: 'lantern',
    shortLabel: 'Lantern',
    seasonTag: 'Lunar New Year',
    greeting: 'Happy Lunar New Year!',
    message: 'Wishing prosperity, joy, and warm family gatherings in the new lunar year.',
    accentHex: '#DC2626',
  },
  {
    id: 'heart',
    shortLabel: 'Heart',
    seasonTag: 'Love & Family',
    greeting: "Happy Valentine's Day",
    message: 'Celebrating love, kindness, and the people who make every day feel like home.',
    accentHex: '#E11D48',
  },
  {
    id: 'flower',
    shortLabel: 'Blossom',
    seasonTag: 'Spring',
    greeting: 'Happy First Day of Spring!',
    message: 'Bright blossoms, lighter days, and fresh beginnings ahead.',
    accentHex: '#EC4899',
  },
  {
    id: 'egg',
    shortLabel: 'Easter Egg',
    seasonTag: 'Easter',
    greeting: 'Happy Easter!',
    message: 'A joyful springtime celebration of hope, renewal, and gathering with loved ones.',
    accentHex: '#7C3AED',
  },
  {
    id: 'earth',
    shortLabel: 'Earth',
    seasonTag: 'Nature',
    greeting: 'Happy Earth Day!',
    message: 'Appreciating nature—from coastlines to mountain trails—and caring for our shared planet.',
    accentHex: '#0284C7',
  },
  {
    id: 'gift',
    shortLabel: 'Gift Box',
    seasonTag: 'Celebration',
    greeting: 'Happy Celebration!',
    message: 'The brightest gifts are the moments we share and look back on with a smile.',
    accentHex: '#1E40AF',
  },
  {
    id: 'sun',
    shortLabel: 'Sunshine',
    seasonTag: 'Summer',
    greeting: 'Hello Summer!',
    message: 'Bright days, warm evenings, and golden-hour memories ahead.',
    accentHex: '#EA580C',
  },
  {
    id: 'leaf',
    shortLabel: 'Maple Leaf',
    seasonTag: 'Autumn',
    greeting: 'Happy Autumn Season!',
    message: 'Crisp air, golden evenings, cozy gatherings, and gratitude.',
    accentHex: '#C2410C',
  },
  {
    id: 'pumpkin',
    shortLabel: 'Pumpkin',
    seasonTag: 'Halloween',
    greeting: 'Happy Halloween!',
    message: 'Autumn leaves, playful traditions, and warm evening lights.',
    accentHex: '#EA580C',
  },
  {
    id: 'candle',
    shortLabel: 'Candle',
    seasonTag: 'Remembrance',
    greeting: "Peaceful All Saints' & All Souls' Day",
    message: 'Honoring cherished memories of beloved family members with quiet gratitude.',
    accentHex: '#B45309',
  },
  {
    id: 'snowman',
    shortLabel: 'Snowman',
    seasonTag: 'Winter',
    greeting: 'Cozy Winter Wishes',
    message: 'Bundle up with good company, warm drinks, and stories worth keeping forever.',
    accentHex: '#0284C7',
  },
  {
    id: 'tree',
    shortLabel: 'Xmas Tree',
    seasonTag: 'Christmas',
    greeting: "Merry Christmas & Season's Greetings",
    message: 'Warmest wishes from Jamaica & Junnel — may every moment glow with laughter, peace, and favorite memories.',
    accentHex: '#15803D',
  },
  {
    id: 'wreath',
    shortLabel: 'Wreath',
    seasonTag: 'Christmas',
    greeting: "Warm Season's Greetings",
    message: 'Sending love, gratitude, and cozy holiday cheer from our memories archive to yours.',
    accentHex: '#BE123C',
  },
] as const;

const DEFAULT_THEME: HolidayThemeSpec = {
  bannerClass:
    'border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-white to-orange-50/70 dark:border-amber-500/25 dark:from-amber-950/30 dark:via-[#111827] dark:to-indigo-950/30',
  labelClass: 'text-amber-700 dark:text-amber-400',
  shimmerClass: 'via-white/60 dark:via-amber-300/10',
  hoverBorderClass: 'hover:border-amber-300 dark:hover:border-amber-500/60',
  twinkleClass: 'text-amber-500',
  particleClass: 'text-amber-500/75 dark:text-amber-300/70',
  glideSymbols: ['✦', '★', '✧', '•'],
  burstColors: ['#D97706', '#F59E0B', '#6366F1', '#38BDF8', '#FB7185'],
  burstSymbols: ['✦', '★', '✧', '●', '✶'],
};

const HOLIDAY_THEMES: Record<HolidayStickerId, HolidayThemeSpec> = {
  sparkler: DEFAULT_THEME,
  lantern: {
    bannerClass:
      'border-red-200/80 bg-gradient-to-r from-red-50/90 via-white to-amber-50/80 dark:border-red-500/25 dark:from-red-950/35 dark:via-[#111827] dark:to-amber-950/25',
    labelClass: 'text-red-700 dark:text-red-400',
    shimmerClass: 'via-amber-100/70 dark:via-red-300/10',
    hoverBorderClass: 'hover:border-red-300 dark:hover:border-red-500/60',
    twinkleClass: 'text-amber-500',
    particleClass: 'text-red-500/70 dark:text-amber-300/70',
    glideSymbols: ['✦', '★', '❋', '•'],
    burstColors: ['#DC2626', '#F59E0B', '#E11D48', '#FBBF24'],
    burstSymbols: ['✦', '★', '❋', '●'],
  },
  heart: {
    bannerClass:
      'border-rose-200/80 bg-gradient-to-r from-rose-50/90 via-white to-pink-50/80 dark:border-rose-500/25 dark:from-rose-950/35 dark:via-[#111827] dark:to-pink-950/25',
    labelClass: 'text-rose-700 dark:text-rose-400',
    shimmerClass: 'via-white/65 dark:via-rose-300/10',
    hoverBorderClass: 'hover:border-rose-300 dark:hover:border-rose-500/60',
    twinkleClass: 'text-rose-500',
    particleClass: 'text-rose-400/75 dark:text-rose-300/65',
    glideSymbols: ['♥', '♡', '✦', '•'],
    burstColors: ['#E11D48', '#F43F5E', '#FB7185', '#F472B6'],
    burstSymbols: ['♥', '♡', '✦', '●'],
  },
  flower: {
    bannerClass:
      'border-pink-200/80 bg-gradient-to-r from-pink-50/90 via-white to-emerald-50/70 dark:border-pink-500/25 dark:from-pink-950/30 dark:via-[#111827] dark:to-emerald-950/25',
    labelClass: 'text-pink-700 dark:text-pink-400',
    shimmerClass: 'via-white/65 dark:via-pink-300/10',
    hoverBorderClass: 'hover:border-pink-300 dark:hover:border-pink-500/60',
    twinkleClass: 'text-pink-500',
    particleClass: 'text-pink-400/75 dark:text-pink-300/65',
    glideSymbols: ['❀', '✿', '✦', '•'],
    burstColors: ['#EC4899', '#F472B6', '#22C55E', '#FBBF24'],
    burstSymbols: ['❀', '✿', '✦', '●'],
  },
  egg: {
    bannerClass:
      'border-violet-200/80 bg-gradient-to-r from-violet-50/90 via-white to-sky-50/80 dark:border-violet-500/25 dark:from-violet-950/30 dark:via-[#111827] dark:to-sky-950/25',
    labelClass: 'text-violet-700 dark:text-violet-400',
    shimmerClass: 'via-white/65 dark:via-violet-300/10',
    hoverBorderClass: 'hover:border-violet-300 dark:hover:border-violet-500/60',
    twinkleClass: 'text-violet-500',
    particleClass: 'text-violet-400/70 dark:text-violet-300/65',
    glideSymbols: ['❀', '✦', '✧', '•'],
    burstColors: ['#A78BFA', '#38BDF8', '#FBBF24', '#F472B6'],
    burstSymbols: ['❀', '✦', '✧', '●'],
  },
  earth: {
    bannerClass:
      'border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/80 dark:border-emerald-500/25 dark:from-emerald-950/30 dark:via-[#111827] dark:to-sky-950/25',
    labelClass: 'text-emerald-700 dark:text-emerald-400',
    shimmerClass: 'via-white/65 dark:via-emerald-300/10',
    hoverBorderClass: 'hover:border-emerald-300 dark:hover:border-emerald-500/60',
    twinkleClass: 'text-emerald-500',
    particleClass: 'text-emerald-500/70 dark:text-emerald-300/65',
    glideSymbols: ['❧', '✦', '✿', '•'],
    burstColors: ['#16A34A', '#22C55E', '#0284C7', '#38BDF8'],
    burstSymbols: ['❧', '✦', '✿', '●'],
  },
  gift: {
    bannerClass:
      'border-blue-200/80 bg-gradient-to-r from-blue-50/90 via-white to-amber-50/75 dark:border-blue-500/25 dark:from-blue-950/30 dark:via-[#111827] dark:to-amber-950/25',
    labelClass: 'text-blue-700 dark:text-blue-400',
    shimmerClass: 'via-white/65 dark:via-blue-300/10',
    hoverBorderClass: 'hover:border-blue-300 dark:hover:border-blue-500/60',
    twinkleClass: 'text-blue-500',
    particleClass: 'text-blue-500/70 dark:text-amber-300/65',
    glideSymbols: ['✦', '★', '✧', '•'],
    burstColors: ['#2563EB', '#F59E0B', '#38BDF8', '#FBBF24'],
    burstSymbols: ['✦', '★', '●', '✧'],
  },
  sun: {
    bannerClass:
      'border-amber-200/80 bg-gradient-to-r from-amber-50/95 via-white to-sky-50/70 dark:border-amber-500/25 dark:from-amber-950/30 dark:via-[#111827] dark:to-sky-950/25',
    labelClass: 'text-amber-700 dark:text-amber-400',
    shimmerClass: 'via-amber-100/65 dark:via-amber-300/10',
    hoverBorderClass: 'hover:border-amber-300 dark:hover:border-amber-500/60',
    twinkleClass: 'text-amber-500',
    particleClass: 'text-amber-500/75 dark:text-yellow-300/65',
    glideSymbols: ['☀', '✦', '✧', '•'],
    burstColors: ['#F59E0B', '#FBBF24', '#EA580C', '#38BDF8'],
    burstSymbols: ['☀', '✦', '✧', '●'],
  },
  leaf: {
    bannerClass:
      'border-orange-200/80 bg-gradient-to-r from-orange-50/90 via-white to-amber-50/80 dark:border-orange-500/25 dark:from-orange-950/30 dark:via-[#111827] dark:to-amber-950/25',
    labelClass: 'text-orange-700 dark:text-orange-400',
    shimmerClass: 'via-orange-100/65 dark:via-orange-300/10',
    hoverBorderClass: 'hover:border-orange-300 dark:hover:border-orange-500/60',
    twinkleClass: 'text-orange-500',
    particleClass: 'text-orange-500/70 dark:text-amber-300/65',
    glideSymbols: ['❦', '✦', '◆', '•'],
    burstColors: ['#EA580C', '#D97706', '#C2410C', '#F59E0B'],
    burstSymbols: ['❦', '✦', '◆', '●'],
  },
  pumpkin: {
    bannerClass:
      'border-orange-200/80 bg-gradient-to-r from-orange-50/90 via-white to-slate-100/80 dark:border-orange-500/30 dark:from-orange-950/35 dark:via-[#111827] dark:to-purple-950/30',
    labelClass: 'text-orange-700 dark:text-orange-400',
    shimmerClass: 'via-orange-100/60 dark:via-orange-300/10',
    hoverBorderClass: 'hover:border-orange-300 dark:hover:border-orange-500/60',
    twinkleClass: 'text-orange-500',
    particleClass: 'text-orange-500/75 dark:text-orange-300/70',
    glideSymbols: ['✦', '★', '◆', '•'],
    burstColors: ['#EA580C', '#F97316', '#7C3AED', '#FBBF24'],
    burstSymbols: ['✦', '★', '◆', '●'],
  },
  candle: {
    bannerClass:
      'border-amber-200/70 bg-gradient-to-r from-amber-50/75 via-white to-slate-50/90 dark:border-amber-500/20 dark:from-amber-950/25 dark:via-[#111827] dark:to-slate-900/60',
    labelClass: 'text-amber-700 dark:text-amber-400',
    shimmerClass: 'via-white/60 dark:via-amber-200/10',
    hoverBorderClass: 'hover:border-amber-300 dark:hover:border-amber-500/50',
    twinkleClass: 'text-amber-500',
    particleClass: 'text-amber-500/65 dark:text-amber-200/60',
    glideSymbols: ['✦', '✧', '•'],
    burstColors: ['#F59E0B', '#FBBF24', '#D97706', '#94A3B8'],
    burstSymbols: ['✦', '✧', '●'],
  },
  snowman: {
    bannerClass:
      'border-sky-200/80 bg-gradient-to-r from-sky-50/90 via-white to-slate-50/90 dark:border-sky-500/25 dark:from-sky-950/30 dark:via-[#111827] dark:to-slate-900/60',
    labelClass: 'text-sky-700 dark:text-sky-400',
    shimmerClass: 'via-white/70 dark:via-sky-200/10',
    hoverBorderClass: 'hover:border-sky-300 dark:hover:border-sky-500/60',
    twinkleClass: 'text-sky-500',
    particleClass: 'text-sky-400/80 dark:text-sky-200/70',
    glideSymbols: ['❄', '✦', '•'],
    burstColors: ['#0284C7', '#38BDF8', '#E11D48', '#94A3B8'],
    burstSymbols: ['❄', '✦', '✧', '●'],
  },
  tree: {
    bannerClass:
      'border-emerald-200/80 bg-gradient-to-r from-emerald-50/85 via-white to-rose-50/75 dark:border-emerald-500/25 dark:from-emerald-950/30 dark:via-[#111827] dark:to-rose-950/25',
    labelClass: 'text-emerald-700 dark:text-emerald-400',
    shimmerClass: 'via-white/65 dark:via-emerald-300/10',
    hoverBorderClass: 'hover:border-emerald-300 dark:hover:border-emerald-500/60',
    twinkleClass: 'text-amber-500',
    particleClass: 'text-sky-400/75 dark:text-sky-200/70',
    glideSymbols: ['❄', '✦', '•'],
    burstColors: ['#15803D', '#BE123C', '#D97706', '#0284C7'],
    burstSymbols: ['❄', '✦', '★', '●'],
  },
  wreath: {
    bannerClass:
      'border-rose-200/80 bg-gradient-to-r from-rose-50/80 via-white to-emerald-50/80 dark:border-rose-500/25 dark:from-rose-950/30 dark:via-[#111827] dark:to-emerald-950/25',
    labelClass: 'text-rose-700 dark:text-rose-400',
    shimmerClass: 'via-white/65 dark:via-rose-300/10',
    hoverBorderClass: 'hover:border-rose-300 dark:hover:border-rose-500/60',
    twinkleClass: 'text-amber-500',
    particleClass: 'text-sky-400/75 dark:text-sky-200/70',
    glideSymbols: ['❄', '✦', '•'],
    burstColors: ['#BE123C', '#15803D', '#D97706', '#E11D48'],
    burstSymbols: ['❄', '✦', '★', '●'],
  },
};

export function getHolidayTheme(stickerId?: HolidayStickerId | null): HolidayThemeSpec {
  if (!stickerId) return DEFAULT_THEME;
  return HOLIDAY_THEMES[stickerId] || DEFAULT_THEME;
}

const VALID_STICKER_IDS = new Set<HolidayStickerId>(HOLIDAY_STICKERS.map((s) => s.id));
const VALID_MOVABLE_RULES = new Set<HolidayMovableRule>([
  'fixed',
  'lunar_new_year',
  'easter',
  'mothers_day',
  'fathers_day',
  'friendship_day',
  'thanksgiving',
]);

// Old mismatched default stickers mapped to the new season-compatible sticker for built-in holidays
const LEGACY_MISMATCHED_DEFAULTS: Record<string, { old: HolidayStickerId; next: HolidayStickerId }> = {
  cal_lunar_new_year: { old: 'sparkler', next: 'lantern' },
  cal_womens_day: { old: 'heart', next: 'flower' },
  cal_spring_equinox: { old: 'wreath', next: 'flower' },
  cal_easter: { old: 'wreath', next: 'egg' },
  cal_earth_day: { old: 'tree', next: 'earth' },
  cal_autumn_equinox: { old: 'pumpkin', next: 'leaf' },
  cal_all_saints: { old: 'wreath', next: 'candle' },
  cal_thanksgiving: { old: 'gift', next: 'leaf' },
};

// Accurate Gregorian dates for Lunar New Year (Chinese New Year)
const LUNAR_NEW_YEAR_DATES: Record<number, [number, number]> = {
  2024: [2, 10],
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
};

// Gregorian Computus algorithm for Western Easter Sunday
export function computeEasterDate(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

// weekday: 0 = Sun, 1 = Mon, ..., 4 = Thu, ..., 6 = Sat
export function computeNthWeekdayOfMonth(
  year: number,
  month: number, // 1-12
  weekday: number,
  nth: number
): { month: number; day: number } {
  const firstDay = new Date(year, month - 1, 1).getDay();
  const offset = (weekday - firstDay + 7) % 7;
  return { month, day: 1 + offset + (nth - 1) * 7 };
}

export function resolveHolidayDateForYear(
  entry: Pick<HolidayCalendarEntry, 'month' | 'day' | 'movableRule'>,
  year: number
): Date {
  switch (entry.movableRule) {
    case 'lunar_new_year': {
      const tuple = LUNAR_NEW_YEAR_DATES[year] || [entry.month, entry.day];
      return new Date(year, tuple[0] - 1, tuple[1]);
    }
    case 'easter': {
      const e = computeEasterDate(year);
      return new Date(year, e.month - 1, e.day);
    }
    case 'mothers_day': {
      const d = computeNthWeekdayOfMonth(year, 5, 0, 2);
      return new Date(year, d.month - 1, d.day);
    }
    case 'fathers_day': {
      const d = computeNthWeekdayOfMonth(year, 6, 0, 3);
      return new Date(year, d.month - 1, d.day);
    }
    case 'friendship_day': {
      const d = computeNthWeekdayOfMonth(year, 8, 0, 1);
      return new Date(year, d.month - 1, d.day);
    }
    case 'thanksgiving': {
      const d = computeNthWeekdayOfMonth(year, 11, 4, 4);
      return new Date(year, d.month - 1, d.day);
    }
    case 'fixed':
    default: {
      const maxDay = new Date(year, entry.month, 0).getDate();
      return new Date(year, entry.month - 1, Math.max(1, Math.min(maxDay, entry.day)));
    }
  }
}

export const DEFAULT_CALENDAR_HOLIDAYS: readonly HolidayCalendarEntry[] = [
  {
    id: 'cal_new_year_day',
    name: "New Year's Day",
    month: 1,
    day: 1,
    windowBefore: 0,
    windowAfter: 6,
    stickerId: 'sparkler',
    seasonLabel: 'New Year',
    greeting: 'Happy New Year!',
    about: "New Year's Day marks the first day of the calendar year—a time for gratitude, fresh beginnings, and hoping for bright chapters ahead.",
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'January 1 every year',
  },
  {
    id: 'cal_lunar_new_year',
    name: 'Lunar New Year',
    month: 2,
    day: 6,
    windowBefore: 3,
    windowAfter: 2,
    stickerId: 'lantern',
    seasonLabel: 'Spring Festival',
    greeting: 'Happy Lunar New Year!',
    about: 'Lunar New Year celebrates the arrival of spring on the lunisolar calendar, bringing families together for renewal, good fortune, and joy.',
    enabled: true,
    movableRule: 'lunar_new_year',
    ruleNote: 'Movable lunar date (Jan–Feb)',
  },
  {
    id: 'cal_valentines',
    name: "Valentine's Day",
    month: 2,
    day: 14,
    windowBefore: 4,
    windowAfter: 1,
    stickerId: 'heart',
    seasonLabel: 'Season of Love',
    greeting: "Happy Valentine's Day!",
    about: "Valentine's Day honors love, affection, and deep appreciation for the partners, family, and friends who fill our lives with warmth.",
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'February 14 every year',
  },
  {
    id: 'cal_womens_day',
    name: "International Women's Day",
    month: 3,
    day: 8,
    windowBefore: 1,
    windowAfter: 1,
    stickerId: 'flower',
    seasonLabel: 'March Celebration',
    greeting: "Happy International Women's Day!",
    about: "A global day celebrating the achievements, strength, and care of women across our families, communities, and the world.",
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'March 8 every year',
  },
  {
    id: 'cal_spring_equinox',
    name: 'First Day of Spring',
    month: 3,
    day: 20,
    windowBefore: 1,
    windowAfter: 2,
    stickerId: 'flower',
    seasonLabel: 'Spring Season',
    greeting: 'Happy First Day of Spring!',
    about: 'The spring equinox marks balanced daylight and the start of blooming landscapes, renewal, and lighter days.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'March 20 every year',
  },
  {
    id: 'cal_easter',
    name: 'Easter Sunday',
    month: 4,
    day: 5,
    windowBefore: 3,
    windowAfter: 1,
    stickerId: 'egg',
    seasonLabel: 'Easter Season',
    greeting: 'Happy Easter!',
    about: 'Easter is a joyful springtime celebration of hope, renewal, reflection, and gathering with loved ones.',
    enabled: true,
    movableRule: 'easter',
    ruleNote: 'Movable Sunday (Mar–Apr)',
  },
  {
    id: 'cal_earth_day',
    name: 'Earth Day',
    month: 4,
    day: 22,
    windowBefore: 1,
    windowAfter: 1,
    stickerId: 'earth',
    seasonLabel: 'Earth Season',
    greeting: 'Happy Earth Day!',
    about: 'Earth Day invites us to appreciate nature—from coastlines to mountain trails—and care for the planet we share.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'April 22 every year',
  },
  {
    id: 'cal_mothers_day',
    name: "Mother's Day",
    month: 5,
    day: 10,
    windowBefore: 3,
    windowAfter: 1,
    stickerId: 'heart',
    seasonLabel: 'Family Celebration',
    greeting: "Happy Mother's Day!",
    about: "Mother's Day honors mothers and mother figures for their boundless love, patience, guidance, and everyday care.",
    enabled: true,
    movableRule: 'mothers_day',
    ruleNote: '2nd Sunday of May',
  },
  {
    id: 'cal_fathers_day',
    name: "Father's Day",
    month: 6,
    day: 21,
    windowBefore: 3,
    windowAfter: 1,
    stickerId: 'gift',
    seasonLabel: 'Family Celebration',
    greeting: "Happy Father's Day!",
    about: "Father's Day celebrates fathers and mentors for their steady support, wisdom, laughter, and dedication to family.",
    enabled: true,
    movableRule: 'fathers_day',
    ruleNote: '3rd Sunday of June',
  },
  {
    id: 'cal_summer_solstice',
    name: 'First Day of Summer',
    month: 6,
    day: 21,
    windowBefore: 1,
    windowAfter: 2,
    stickerId: 'sun',
    seasonLabel: 'Summer Season',
    greeting: 'Hello Summer!',
    about: 'The summer solstice brings the longest sunlit day of the year—celebrating bright skies, adventures, and warm evenings.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'June 21 every year',
  },
  {
    id: 'cal_friendship_day',
    name: 'Friendship Day',
    month: 8,
    day: 2,
    windowBefore: 2,
    windowAfter: 1,
    stickerId: 'gift',
    seasonLabel: 'August Celebration',
    greeting: 'Happy Friendship Day!',
    about: 'Friendship Day celebrates the loyalty, shared stories, and everyday laughter that turn companions into chosen family.',
    enabled: true,
    movableRule: 'friendship_day',
    ruleNote: '1st Sunday of August',
  },
  {
    id: 'cal_autumn_equinox',
    name: 'First Day of Autumn',
    month: 9,
    day: 22,
    windowBefore: 1,
    windowAfter: 2,
    stickerId: 'leaf',
    seasonLabel: 'Autumn Season',
    greeting: 'Happy First Day of Autumn!',
    about: 'The autumn equinox welcomes crisp air, golden evenings, cozy gatherings, and a season of reflection and harvest.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'September 22 every year',
  },
  {
    id: 'cal_halloween',
    name: 'Halloween',
    month: 10,
    day: 31,
    windowBefore: 5,
    windowAfter: 0,
    stickerId: 'pumpkin',
    seasonLabel: 'Spooky Season',
    greeting: 'Happy Halloween!',
    about: 'Halloween blends autumn folklore with playful costumes, glowing lanterns, sweet treats, and cheerful neighborhood traditions.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'October 31 every year',
  },
  {
    id: 'cal_all_saints',
    name: "All Saints' & All Souls' Day",
    month: 11,
    day: 1,
    windowBefore: 0,
    windowAfter: 2,
    stickerId: 'candle',
    seasonLabel: 'Day of Remembrance',
    greeting: "Peaceful All Saints' & All Souls' Day",
    about: 'A solemn and heartfelt tradition remembering beloved family members and honoring their lasting place in our memories.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'November 1–2 every year',
  },
  {
    id: 'cal_thanksgiving',
    name: 'Thanksgiving',
    month: 11,
    day: 26,
    windowBefore: 4,
    windowAfter: 1,
    stickerId: 'leaf',
    seasonLabel: 'Season of Gratitude',
    greeting: 'Happy Thanksgiving!',
    about: 'Thanksgiving is a warm pause to gather around the table, reflect on blessings, and express gratitude for loved ones.',
    enabled: true,
    movableRule: 'thanksgiving',
    ruleNote: '4th Thursday of November',
  },
  {
    id: 'cal_winter_solstice',
    name: 'First Day of Winter',
    month: 12,
    day: 21,
    windowBefore: 1,
    windowAfter: 1,
    stickerId: 'snowman',
    seasonLabel: 'Winter Season',
    greeting: 'Cozy Winter Solstice!',
    about: 'The winter solstice marks the quietest night of the year and the gentle return of longer, brighter days ahead.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'December 21 every year',
  },
  {
    id: 'cal_christmas',
    name: 'Christmas Season',
    month: 12,
    day: 25,
    windowBefore: 12,
    windowAfter: 1,
    stickerId: 'tree',
    seasonLabel: 'Christmas Season',
    greeting: 'Merry Christmas!',
    about: 'Christmas celebrates love, peace, generosity, and gathering with the people we cherish most.',
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'December 25 every year',
  },
  {
    id: 'cal_new_years_eve',
    name: "New Year's Eve",
    month: 12,
    day: 31,
    windowBefore: 4,
    windowAfter: 0,
    stickerId: 'sparkler',
    seasonLabel: 'Holiday Season',
    greeting: 'Happy New Year!',
    about: "As the year comes to a close, we look back on every treasured memory and step together into a bright new year.",
    enabled: true,
    movableRule: 'fixed',
    ruleNote: 'December 31 every year',
  },
];

export function cloneDefaultCalendarHolidays(): HolidayCalendarEntry[] {
  return DEFAULT_CALENDAR_HOLIDAYS.map((h) => ({ ...h }));
}

export function getDefaultStickerIndex(date: Date = new Date()): number {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 12 && day >= 28) || (month === 1 && day <= 7)) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'sparkler');
  }
  if (month === 12 && day >= 1 && day <= 27) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'tree');
  }
  if (month === 2 && day >= 10 && day <= 15) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'heart');
  }
  if (month >= 3 && month <= 5) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'flower');
  }
  if (month >= 6 && month <= 8) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'sun');
  }
  if (month >= 9 && month <= 11) {
    return HOLIDAY_STICKERS.findIndex((s) => s.id === 'leaf');
  }
  return HOLIDAY_STICKERS.findIndex((s) => s.id === 'wreath');
}

export function nextStickerIndex(current: number, total: number = HOLIDAY_STICKERS.length): number {
  if (total <= 0) return 0;
  return (Math.max(0, Math.floor(current)) + 1) % total;
}

export function getHolidayBannerLabel(date: Date = new Date()): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  if (month === 1 && day <= 7) return `New Year ${year}`;
  if (month === 12 && day >= 28) return `Holiday Season ${year}–${year + 1}`;
  return `Holiday Season ${year}`;
}

export function getStickerById(id: string | undefined | null): HolidayStickerSpec {
  return HOLIDAY_STICKERS.find((s) => s.id === id) || HOLIDAY_STICKERS[0];
}

function sanitizeCalendarEntry(raw: Partial<HolidayCalendarEntry> | null | undefined): HolidayCalendarEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.id.trim()) ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  const greeting = typeof raw.greeting === 'string' ? raw.greeting.trim().slice(0, 140) : '';
  const about = typeof raw.about === 'string' ? raw.about.trim().slice(0, 600) : '';
  if (!id || !name || !greeting || !about) return null;
  const month = Math.max(1, Math.min(12, Math.round(Number(raw.month) || 1)));
  const day = Math.max(1, Math.min(31, Math.round(Number(raw.day) || 1)));
  const windowBefore = Math.max(0, Math.min(30, Math.round(Number(raw.windowBefore ?? 2))));
  const windowAfter = Math.max(0, Math.min(14, Math.round(Number(raw.windowAfter ?? 1))));
  let stickerId: HolidayStickerId =
    raw.stickerId && VALID_STICKER_IDS.has(raw.stickerId) ? raw.stickerId : 'gift';

  const isCustom = Boolean(raw.isCustom);
  const stickerLocked = Boolean(raw.stickerLocked);
  const migration = LEGACY_MISMATCHED_DEFAULTS[id];
  if (!isCustom && !stickerLocked && migration && stickerId === migration.old) {
    stickerId = migration.next;
  }

  const movableRule: HolidayMovableRule =
    raw.movableRule && VALID_MOVABLE_RULES.has(raw.movableRule) ? raw.movableRule : 'fixed';
  return {
    id,
    name,
    month,
    day,
    windowBefore,
    windowAfter,
    stickerId,
    seasonLabel: typeof raw.seasonLabel === 'string' ? raw.seasonLabel.trim().slice(0, 80) : name,
    greeting,
    about,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    movableRule,
    ruleNote: typeof raw.ruleNote === 'string' ? raw.ruleNote.trim().slice(0, 80) : undefined,
    isCustom,
    stickerLocked,
  };
}

export function parseCalendarJson(json: string | undefined | null): HolidayCalendarEntry[] {
  if (!json || typeof json !== 'string') return cloneDefaultCalendarHolidays();
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed) || parsed.length === 0) return cloneDefaultCalendarHolidays();
    const valid = parsed
      .map((item) => sanitizeCalendarEntry(item))
      .filter((x): x is HolidayCalendarEntry => Boolean(x))
      .slice(0, 50);
    if (valid.length === 0) return cloneDefaultCalendarHolidays();
    // Ensure any newly introduced default holidays remain available if not explicitly present
    const existingIds = new Set(valid.map((v) => v.id));
    const missingDefaults = DEFAULT_CALENDAR_HOLIDAYS.filter((d) => !existingIds.has(d.id)).map((d) => ({ ...d }));
    return [...valid, ...missingDefaults].slice(0, 50);
  } catch {
    return cloneDefaultCalendarHolidays();
  }
}

export function getDefaultHolidayConfig(date: Date = new Date()): HolidayConfig {
  const defaultIdx = getDefaultStickerIndex(date);
  const spec = HOLIDAY_STICKERS[defaultIdx >= 0 ? defaultIdx : 0];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  const isNewYearWindow = (month === 12 && day >= 28) || (month === 1 && day <= 7);

  return {
    enabled: true,
    snowEnabled: true,
    autoByCalendar: true,
    stickerId: spec.id,
    seasonLabel: getHolidayBannerLabel(date),
    greeting: isNewYearWindow ? `Happy New Year ${month === 12 ? year + 1 : year}!` : spec.greeting,
    about: isNewYearWindow
      ? 'We celebrate the turning of the year with gratitude for every shared journey and hope for the chapters ahead.'
      : 'This holiday season celebrates warmth, gratitude, family, and the treasured moments we keep together.',
    calendarEntries: cloneDefaultCalendarHolidays(),
    updatedAtMs: 0,
  };
}

export function normalizeHolidayConfig(
  raw: (Partial<HolidayConfig> & { calendarJson?: string }) | null | undefined
): HolidayConfig {
  const base = getDefaultHolidayConfig();
  if (!raw || typeof raw !== 'object') return base;
  const stickerId: HolidayStickerId =
    raw.stickerId && VALID_STICKER_IDS.has(raw.stickerId) ? raw.stickerId : base.stickerId;
  let entries: HolidayCalendarEntry[];
  if (Array.isArray(raw.calendarEntries) && raw.calendarEntries.length > 0) {
    const cleaned = raw.calendarEntries
      .map((e) => sanitizeCalendarEntry(e))
      .filter((x): x is HolidayCalendarEntry => Boolean(x));
    entries = cleaned.length > 0 ? cleaned.slice(0, 50) : cloneDefaultCalendarHolidays();
  } else if (typeof raw.calendarJson === 'string' && raw.calendarJson.trim()) {
    entries = parseCalendarJson(raw.calendarJson);
  } else {
    entries = cloneDefaultCalendarHolidays();
  }
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    snowEnabled: typeof raw.snowEnabled === 'boolean' ? raw.snowEnabled : base.snowEnabled,
    autoByCalendar: typeof raw.autoByCalendar === 'boolean' ? raw.autoByCalendar : true,
    stickerId,
    seasonLabel:
      typeof raw.seasonLabel === 'string' && raw.seasonLabel.trim()
        ? raw.seasonLabel.trim().slice(0, 80)
        : base.seasonLabel,
    greeting:
      typeof raw.greeting === 'string' && raw.greeting.trim()
        ? raw.greeting.trim().slice(0, 140)
        : base.greeting,
    about:
      typeof raw.about === 'string' && raw.about.trim()
        ? raw.about.trim().slice(0, 600)
        : base.about,
    calendarEntries: entries,
    updatedAtMs: typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) ? raw.updatedAtMs : 0,
  };
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function diffDays(a: Date, b: Date): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / MS_PER_DAY);
}

function interpolateHolidayYear(text: string, holidayDate: Date, holidayId: string): string {
  const yr = holidayDate.getFullYear();
  if (holidayId === 'cal_new_years_eve' && !/\d{4}/.test(text)) {
    return text.replace(/Happy New Year!/i, `Happy New Year ${yr + 1}!`);
  }
  if (holidayId === 'cal_new_year_day' && !/\d{4}/.test(text)) {
    return text.replace(/Happy New Year!/i, `Happy New Year ${yr}!`);
  }
  return text;
}

export function resolveActiveHolidayGreeting(
  config: HolidayConfig,
  date: Date = new Date()
): ResolvedHolidayGreeting | null {
  if (!config.enabled) return null;

  if (!config.autoByCalendar) {
    return {
      holidayId: 'manual',
      holidayName: config.seasonLabel || 'Custom Greeting',
      stickerId: config.stickerId,
      seasonLabel: config.seasonLabel,
      greeting: config.greeting,
      about: config.about,
      isAuto: false,
    };
  }

  const today = startOfDay(date);
  const years = [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1];
  const entries = config.calendarEntries?.length ? config.calendarEntries : cloneDefaultCalendarHolidays();

  let best: {
    entry: HolidayCalendarEntry;
    holidayDate: Date;
    absDist: number;
    span: number;
  } | null = null;

  for (const entry of entries) {
    if (!entry.enabled) continue;
    for (const yr of years) {
      const hDate = resolveHolidayDateForYear(entry, yr);
      const d = diffDays(today, hDate);
      if (d >= -entry.windowBefore && d <= entry.windowAfter) {
        const absDist = Math.abs(d);
        const span = entry.windowBefore + entry.windowAfter;
        if (
          !best ||
          absDist < best.absDist ||
          (absDist === best.absDist && span < best.span)
        ) {
          best = { entry, holidayDate: hDate, absDist, span };
        }
      }
    }
  }

  if (!best) return null;

  const year = best.holidayDate.getFullYear();
  const displaySeasonLabel =
    best.entry.id === 'cal_new_years_eve'
      ? `${best.entry.seasonLabel || 'Holiday Season'} ${year}–${year + 1}`
      : best.entry.seasonLabel
      ? `${best.entry.seasonLabel} ${year}`
      : `${best.entry.name} ${year}`;

  return {
    holidayId: best.entry.id,
    holidayName: best.entry.name,
    stickerId: best.entry.stickerId,
    seasonLabel: displaySeasonLabel,
    greeting: interpolateHolidayYear(best.entry.greeting, best.holidayDate, best.entry.id),
    about: best.entry.about,
    isAuto: true,
  };
}

export interface HolidayScheduleItem {
  entry: HolidayCalendarEntry;
  nextDate: Date;
  daysUntil: number; // 0 = today
  isActiveNow: boolean;
  windowStart: Date;
  windowEnd: Date;
}

export function getCalendarSchedule(
  entries: HolidayCalendarEntry[],
  fromDate: Date = new Date()
): HolidayScheduleItem[] {
  const today = startOfDay(fromDate);
  const year = today.getFullYear();

  return entries
    .map((entry) => {
      const thisYear = resolveHolidayDateForYear(entry, year);
      const nextYear = resolveHolidayDateForYear(entry, year + 1);
      const dThis = diffDays(thisYear, today);
      const withinThis = dThis >= -entry.windowAfter && dThis <= entry.windowBefore;
      const useThis = withinThis || dThis >= 0;
      const target = useThis ? thisYear : nextYear;
      const daysUntil = diffDays(target, today);
      const windowStart = new Date(target.getTime() - entry.windowBefore * MS_PER_DAY);
      const windowEnd = new Date(target.getTime() + entry.windowAfter * MS_PER_DAY);
      const isActiveNow =
        entry.enabled && daysUntil <= entry.windowBefore && daysUntil >= -entry.windowAfter;
      return {
        entry,
        nextDate: target,
        daysUntil,
        isActiveNow,
        windowStart,
        windowEnd,
      };
    })
    .sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime());
}

export interface GlideParticle {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  kind: 'flake' | 'star' | 'dot';
  symbol: string;
}

function seededRand(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function generateGlideParticles(
  count: number,
  seed = 20261227,
  stickerId?: HolidayStickerId | null
): GlideParticle[] {
  const safeCount = Math.max(0, Math.min(60, Math.floor(count)));
  const rand = seededRand(seed);
  const kinds: GlideParticle['kind'][] = ['flake', 'star', 'dot', 'flake', 'dot'];
  const theme = getHolidayTheme(stickerId);
  const symbols = theme.glideSymbols;

  return Array.from({ length: safeCount }, (_, id) => ({
    id,
    leftPct: Number((rand() * 100).toFixed(2)),
    sizePx: Number((6 + rand() * 10).toFixed(1)),
    durationSec: Number((9 + rand() * 9).toFixed(2)),
    delaySec: Number((-rand() * 16).toFixed(2)),
    driftPx: Number((-36 + rand() * 72).toFixed(1)),
    opacity: Number((0.28 + rand() * 0.45).toFixed(2)),
    kind: kinds[id % kinds.length],
    symbol: symbols[id % symbols.length],
  }));
}

export interface BurstParticle {
  id: number;
  dxPx: number;
  dyPx: number;
  rotDeg: number;
  scale: number;
  color: string;
  symbol: string;
}

export function generateBurstParticles(
  count: number,
  seed = 77,
  stickerId?: HolidayStickerId | null
): BurstParticle[] {
  const safeCount = Math.max(0, Math.min(32, Math.floor(count)));
  const rand = seededRand(seed);
  const theme = getHolidayTheme(stickerId);

  return Array.from({ length: safeCount }, (_, id) => {
    const angle = (Math.PI * 2 * id) / Math.max(1, safeCount) + (rand() - 0.5) * 0.45;
    const dist = 48 + rand() * 68;
    return {
      id,
      dxPx: Math.round(Math.cos(angle) * dist),
      dyPx: Math.round(Math.sin(angle) * dist - 14),
      rotDeg: Math.round(-180 + rand() * 360),
      scale: Number((0.75 + rand() * 0.55).toFixed(2)),
      color: theme.burstColors[id % theme.burstColors.length],
      symbol: theme.burstSymbols[id % theme.burstSymbols.length],
    };
  });
}
