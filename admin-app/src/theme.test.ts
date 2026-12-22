import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_CONFIG,
  EDITORIAL_FALLBACK_BG,
  EDITORIAL_VIDEO_URL,
  THEME_PRESETS,
  createConfigFromPreset,
  normalizeThemeConfig,
} from './theme';

test('Editorial Cinematic preset matches requested specification', () => {
  const editorial = THEME_PRESETS.find((p) => p.id === 'editorial');
  assert.ok(editorial, 'editorial preset must exist');
  if (!editorial) throw new Error('editorial preset missing');
  assert.equal(editorial.isDark, false);
  assert.equal(editorial.colors.primary, '#000000');
  assert.equal(editorial.colors.text, '#0F172A');
  assert.equal(editorial.defaultFont, 'inter');
  assert.equal(editorial.defaultVideoBackdrop, true);
  assert.equal(EDITORIAL_VIDEO_URL, 'https://designerstephen.github.io/public-assets/videos/serene-art-hero.mp4');
  assert.equal(EDITORIAL_FALLBACK_BG, 'hsl(201, 100%, 13%)');
});

test('DEFAULT_THEME_CONFIG activates Editorial Cinematic theme', () => {
  assert.equal(DEFAULT_THEME_CONFIG.preset, 'editorial');
  assert.equal(DEFAULT_THEME_CONFIG.font, 'inter');
  assert.equal(DEFAULT_THEME_CONFIG.videoBackdrop, true);
});

test('createConfigFromPreset switches cleanly across all 9 themes', () => {
  assert.equal(THEME_PRESETS.length, 9);
  const dark = createConfigFromPreset('dark', DEFAULT_THEME_CONFIG);
  assert.equal(dark.preset, 'dark');
  assert.equal(dark.isDark, true);
  assert.equal(dark.videoBackdrop, false);

  const backToEditorial = createConfigFromPreset('editorial', dark);
  assert.equal(backToEditorial.preset, 'editorial');
  assert.equal(backToEditorial.font, 'inter');
  assert.equal(backToEditorial.videoBackdrop, true);
  assert.equal(backToEditorial.radius, 'soft');
});

test('normalizeThemeConfig preserves explicit videoBackdrop toggle and falls back safely', () => {
  const disabled = normalizeThemeConfig({ preset: 'editorial', videoBackdrop: false });
  assert.equal(disabled.preset, 'editorial');
  assert.equal(disabled.videoBackdrop, false);

  const defaulted = normalizeThemeConfig({ preset: 'editorial' });
  assert.equal(defaulted.videoBackdrop, true);

  const unknown = normalizeThemeConfig({ preset: 'nonexistent' as any });
  assert.equal(unknown.preset, 'editorial');
});
