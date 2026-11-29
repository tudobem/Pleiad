import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  resolveActivePacks,
  withPacksActive,
} from './settings.ts';

describe('normalizeSettings', () => {
  it('fills defaults', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ newPerDay: 5 }).newPerDay).toBe(5);
  });

  it('clamps out-of-range values', () => {
    const s = normalizeSettings({
      newPerDay: 99,
      reviewCap: -3,
      desiredRetention: 0.99,
      tierMix: { foundational: 0, advanced: 0, expert: 0 },
    });
    expect(s.newPerDay).toBe(50);
    expect(s.reviewCap).toBe(0);
    expect(s.desiredRetention).toBe(0.95);
    expect(s.tierMix).toEqual(DEFAULT_SETTINGS.tierMix);
  });
});

describe('active packs', () => {
  const packs = ['a', 'b', 'c'];

  it('keeps only a string list, deduplicated', () => {
    expect(normalizeSettings({})).not.toHaveProperty('activePacks');
    const bad = { activePacks: 'a' } as unknown as Parameters<typeof normalizeSettings>[0];
    expect(normalizeSettings(bad)).not.toHaveProperty('activePacks');
    const mixed = { activePacks: ['a', 3, 'a', 'b'] } as unknown as Parameters<
      typeof normalizeSettings
    >[0];
    expect(normalizeSettings(mixed).activePacks).toEqual(['a', 'b']);
  });

  it('treats unset as all packs and ignores unknown ones', () => {
    expect(resolveActivePacks(DEFAULT_SETTINGS, packs)).toEqual(packs);
    expect(resolveActivePacks({ ...DEFAULT_SETTINGS, activePacks: ['c', 'gone'] }, packs)).toEqual([
      'c',
    ]);
    expect(resolveActivePacks({ ...DEFAULT_SETTINGS, activePacks: [] }, packs)).toEqual([]);
  });

  it('turns packs on and off, storing the full list', () => {
    const off = withPacksActive(DEFAULT_SETTINGS, packs, ['b'], false);
    expect(off.activePacks).toEqual(['a', 'c']);
    expect(withPacksActive(off, packs, ['b'], true).activePacks).toEqual(packs);
    expect(
      withPacksActive({ ...DEFAULT_SETTINGS, activePacks: [] }, packs, ['c'], true).activePacks,
    ).toEqual(['c']);
  });
});

describe('goal and rewards settings', () => {
  it('defaults to a goal of 20 with rewards on, and clamps the goal', () => {
    expect(normalizeSettings({})).toMatchObject({
      dailyGoal: 20,
      rewards: true,
      confidencePrompts: true,
    });
    expect(normalizeSettings({ confidencePrompts: false }).confidencePrompts).toBe(false);
    expect(normalizeSettings({ dailyGoal: 1 }).dailyGoal).toBe(5);
    expect(normalizeSettings({ dailyGoal: 999 }).dailyGoal).toBe(200);
    expect(normalizeSettings({ dailyGoal: 35, rewards: false })).toMatchObject({
      dailyGoal: 35,
      rewards: false,
    });
  });
});

describe('placements setting', () => {
  it('keeps valid tiers only', () => {
    const s = normalizeSettings({
      placements: { a: 'advanced', b: 'nonsense', c: 'expert' } as unknown as Record<
        string,
        'advanced'
      >,
    });
    expect(s.placements).toEqual({ a: 'advanced', c: 'expert' });
    expect(normalizeSettings(undefined).placements).toEqual({});
  });
});

describe('theme (M16)', () => {
  it('defaults to dark and keeps only known themes', () => {
    expect(normalizeSettings(undefined).theme).toBe('dark');
    expect(normalizeSettings({ theme: 'light' }).theme).toBe('light');
    expect(normalizeSettings({ theme: 'system' }).theme).toBe('system');
    expect(normalizeSettings({ theme: 'sepia' as never }).theme).toBe('dark');
  });
});

describe('read-aloud (M17)', () => {
  it('defaults to the button on, auto-read off, normal rate and the device voice', () => {
    const s = normalizeSettings(undefined);
    expect(s.speechButton).toBe(true);
    expect(s.speechAuto).toBe(false);
    expect(s.speechRate).toBe('normal');
    expect('speechVoice' in s).toBe(false);
  });

  it('keeps valid values and drops invalid ones', () => {
    const s = normalizeSettings({
      speechButton: false,
      speechAuto: true,
      speechRate: 'faster',
      speechVoice: 'com.apple.voice.Samantha',
    });
    expect(s).toMatchObject({
      speechButton: false,
      speechAuto: true,
      speechRate: 'faster',
      speechVoice: 'com.apple.voice.Samantha',
    });
    const bad = normalizeSettings({
      speechButton: 'yes' as never,
      speechRate: 'fast' as never,
      speechVoice: '' as never,
    });
    expect(bad.speechButton).toBe(true);
    expect(bad.speechRate).toBe('normal');
    expect('speechVoice' in bad).toBe(false);
  });
});
