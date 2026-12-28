import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALENDAR_HOLIDAYS,
  HOLIDAY_STICKERS,
  computeEasterDate,
  computeNthWeekdayOfMonth,
  generateBurstParticles,
  generateGlideParticles,
  getDefaultHolidayConfig,
  getDefaultStickerIndex,
  getHolidayBannerLabel,
  getHolidayTheme,
  nextStickerIndex,
  normalizeHolidayConfig,
  parseCalendarJson,
  resolveActiveHolidayGreeting,
} from './holiday.ts';

describe('holiday calendar and animations logic', () => {
  it('includes seasonal holidays across all 12 months with compatible stickers', () => {
    const months = new Set(DEFAULT_CALENDAR_HOLIDAYS.map((h) => h.month));
    assert.ok(DEFAULT_CALENDAR_HOLIDAYS.length >= 16);
    for (const m of [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12]) {
      assert.ok(months.has(m), `Missing holiday coverage for month ${m}`);
    }
    const byId = new Map(DEFAULT_CALENDAR_HOLIDAYS.map((h) => [h.id, h.stickerId]));
    assert.equal(byId.get('cal_lunar_new_year'), 'lantern');
    assert.equal(byId.get('cal_womens_day'), 'flower');
    assert.equal(byId.get('cal_spring_equinox'), 'flower');
    assert.equal(byId.get('cal_easter'), 'egg');
    assert.equal(byId.get('cal_earth_day'), 'earth');
    assert.equal(byId.get('cal_autumn_equinox'), 'leaf');
    assert.equal(byId.get('cal_all_saints'), 'candle');
    assert.equal(byId.get('cal_thanksgiving'), 'leaf');
    assert.equal(byId.get('cal_halloween'), 'pumpkin');
    assert.equal(byId.get('cal_winter_solstice'), 'snowman');
    assert.equal(byId.get('cal_christmas'), 'tree');
    assert.equal(byId.get('cal_new_years_eve'), 'sparkler');
  });

  it('matches gliding and burst particles to each season instead of always using snowflakes', () => {
    const winterSymbols = getHolidayTheme('snowman').glideSymbols;
    assert.ok(winterSymbols.includes('❄'));
    assert.ok(getHolidayTheme('tree').glideSymbols.includes('❄'));

    for (const id of ['sparkler', 'lantern', 'heart', 'flower', 'egg', 'earth', 'sun', 'leaf', 'pumpkin', 'candle', 'gift'] as const) {
      const particles = generateGlideParticles(12, 42, id);
      assert.ok(particles.every((p) => p.symbol !== '❄'), `Expected no snowflakes for ${id}`);
      const bursts = generateBurstParticles(10, 42, id);
      assert.ok(bursts.every((b) => b.symbol !== '❄'), `Expected no snowflake bursts for ${id}`);
    }
    assert.ok(generateGlideParticles(12, 42, 'heart').some((p) => p.symbol === '♥'));
    assert.ok(generateGlideParticles(12, 42, 'flower').some((p) => p.symbol === '❀'));
  });

  it('migrates legacy mismatched built-in stickers while honoring locked admin choices', () => {
    const legacyJson = JSON.stringify([
      {
        id: 'cal_earth_day',
        name: 'Earth Day',
        month: 4,
        day: 22,
        windowBefore: 1,
        windowAfter: 1,
        stickerId: 'tree',
        seasonLabel: 'Earth Season',
        greeting: 'Happy Earth Day!',
        about: 'Caring for the planet.',
        enabled: true,
      },
      {
        id: 'cal_easter',
        name: 'Easter Sunday',
        month: 4,
        day: 5,
        windowBefore: 3,
        windowAfter: 1,
        stickerId: 'wreath',
        seasonLabel: 'Easter Season',
        greeting: 'Happy Easter!',
        about: 'Locked by admin.',
        enabled: true,
        stickerLocked: true,
      },
    ]);
    const parsed = parseCalendarJson(legacyJson);
    assert.equal(parsed.find((h) => h.id === 'cal_earth_day')?.stickerId, 'earth');
    assert.equal(parsed.find((h) => h.id === 'cal_easter')?.stickerId, 'wreath');
  });

  it('computes movable holiday dates accurately', () => {
    assert.deepEqual(computeEasterDate(2026), { month: 4, day: 5 });
    assert.deepEqual(computeEasterDate(2027), { month: 3, day: 28 });
    assert.deepEqual(computeNthWeekdayOfMonth(2026, 5, 0, 2), { month: 5, day: 10 }); // Mother's Day
    assert.deepEqual(computeNthWeekdayOfMonth(2026, 6, 0, 3), { month: 6, day: 21 }); // Father's Day
    assert.deepEqual(computeNthWeekdayOfMonth(2026, 11, 4, 4), { month: 11, day: 26 }); // Thanksgiving
  });

  it('automatically resolves the active holiday for any calendar date', () => {
    const cfg = getDefaultHolidayConfig(new Date(2026, 11, 27));

    const valentines = resolveActiveHolidayGreeting(cfg, new Date(2026, 1, 14));
    assert.equal(valentines?.holidayId, 'cal_valentines');
    assert.equal(valentines?.stickerId, 'heart');

    const halloween = resolveActiveHolidayGreeting(cfg, new Date(2026, 9, 31));
    assert.equal(halloween?.holidayId, 'cal_halloween');
    assert.equal(halloween?.stickerId, 'pumpkin');

    const christmas = resolveActiveHolidayGreeting(cfg, new Date(2026, 11, 25));
    assert.equal(christmas?.holidayId, 'cal_christmas');
    assert.equal(christmas?.stickerId, 'tree');

    const nye = resolveActiveHolidayGreeting(cfg, new Date(2026, 11, 28));
    assert.equal(nye?.holidayId, 'cal_new_years_eve');
    assert.equal(nye?.stickerId, 'sparkler');
    assert.ok(nye?.greeting.includes('2027'));

    const offSeason = resolveActiveHolidayGreeting(cfg, new Date(2026, 6, 15));
    assert.equal(offSeason, null);
  });

  it('supports disabling individual holidays, custom holidays, and manual override', () => {
    const cfg = getDefaultHolidayConfig(new Date(2026, 1, 14));
    const disabledVal = {
      ...cfg,
      calendarEntries: cfg.calendarEntries.map((h) =>
        h.id === 'cal_valentines' ? { ...h, enabled: false } : h
      ),
    };
    // In 2026, Lunar New Year (Feb 17) overlaps Feb 14, so it gracefully falls back; in 2027 it returns null.
    assert.equal(resolveActiveHolidayGreeting(disabledVal, new Date(2026, 1, 14))?.holidayId, 'cal_lunar_new_year');
    assert.equal(resolveActiveHolidayGreeting(disabledVal, new Date(2027, 1, 14)), null);

    const withCustom = {
      ...cfg,
      calendarEntries: [
        ...cfg.calendarEntries,
        {
          id: 'hol_anniv',
          name: 'Our Anniversary',
          month: 7,
          day: 15,
          windowBefore: 2,
          windowAfter: 1,
          stickerId: 'heart' as const,
          seasonLabel: 'Anniversary',
          greeting: 'Happy Anniversary Jam & Junnel!',
          about: 'Celebrating another wonderful year together.',
          enabled: true,
          isCustom: true,
        },
      ],
    };
    const resolvedCustom = resolveActiveHolidayGreeting(withCustom, new Date(2026, 6, 15));
    assert.equal(resolvedCustom?.holidayId, 'hol_anniv');
    assert.equal(resolvedCustom?.greeting, 'Happy Anniversary Jam & Junnel!');

    const manual = {
      ...cfg,
      autoByCalendar: false,
      stickerId: 'snowman' as const,
      seasonLabel: 'Winter Special',
      greeting: 'Custom Hello',
      about: 'Admin override note.',
    };
    const resolvedManual = resolveActiveHolidayGreeting(manual, new Date(2026, 6, 15));
    assert.equal(resolvedManual?.isAuto, false);
    assert.equal(resolvedManual?.greeting, 'Custom Hello');
    assert.equal(resolvedManual?.stickerId, 'snowman');

    const turnedOff = { ...cfg, enabled: false };
    assert.equal(resolveActiveHolidayGreeting(turnedOff, new Date(2026, 11, 25)), null);
  });

  it('safely parses calendarJson and preserves defaults on bad JSON', () => {
    assert.ok(parseCalendarJson('invalid').length >= 16);
    const customJson = JSON.stringify([
      {
        id: 'hol_test',
        name: 'Test Day',
        month: 7,
        day: 4,
        windowBefore: 1,
        windowAfter: 1,
        stickerId: 'sun',
        seasonLabel: 'Summer',
        greeting: 'Happy Test Day',
        about: 'Testing calendar sync.',
        enabled: true,
        isCustom: true,
      },
    ]);
    const parsed = parseCalendarJson(customJson);
    assert.ok(parsed.some((p) => p.id === 'hol_test'));
    assert.ok(parsed.some((p) => p.id === 'cal_christmas'));
  });

  it('keeps legacy helper utilities deterministic and bounded', () => {
    assert.equal(HOLIDAY_STICKERS[getDefaultStickerIndex(new Date(2026, 11, 27))].id, 'tree');
    assert.equal(getHolidayBannerLabel(new Date(2026, 11, 29)), 'Holiday Season 2026–2027');
    assert.equal(nextStickerIndex(4, 5), 0);
    const norm = normalizeHolidayConfig({ greeting: '  Joy  ', about: '  Peace  ' });
    assert.equal(norm.greeting, 'Joy');
    assert.equal(norm.autoByCalendar, true);
    assert.equal(generateGlideParticles(999, 1).length, 60);
    assert.equal(generateBurstParticles(100, 1).length, 32);
  });
});
