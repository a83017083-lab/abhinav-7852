import { adminApiFetch } from './api';

export const EDITORIAL_VIDEO_URL =
  'https://designerstephen.github.io/public-assets/videos/serene-art-hero.mp4';

export const EDITORIAL_FALLBACK_BG = 'hsl(201, 100%, 13%)';

export type ThemePresetId =
  | 'editorial'
  | 'light'
  | 'dark'
  | 'midnight'
  | 'ocean'
  | 'purple'
  | 'emerald'
  | 'minimal'
  | 'premium';

export type FontOption = 'jakarta' | 'inter' | 'dm' | 'system';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type RadiusOption = 'sharp' | 'rounded' | 'soft';
export type ShadowOption = 'none' | 'subtle' | 'medium' | 'elevated';
export type DensityOption = 'compact' | 'comfortable';

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  sidebar: string;
  card: string;
  text: string;
  border: string;
}

export interface ThemeConfig {
  preset: ThemePresetId;
  isDark: boolean;
  colors: ThemeColors;
  chartPalette: [string, string, string, string, string, string];
  font: FontOption;
  fontSize: FontSizeOption;
  radius: RadiusOption;
  shadow: ShadowOption;
  density: DensityOption;
  videoBackdrop?: boolean;
}

export interface ThemePresetMeta {
  id: ThemePresetId;
  name: string;
  description: string;
  isDark: boolean;
  colors: ThemeColors;
  chartPalette: [string, string, string, string, string, string];
  defaultFont?: FontOption;
  defaultVideoBackdrop?: boolean;
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'editorial',
    name: 'Editorial Cinematic',
    description: 'Instrument Serif, deep navy & serene video',
    isDark: false,
    defaultFont: 'inter',
    defaultVideoBackdrop: true,
    colors: {
      primary: '#000000',
      secondary: '#3D4E66',
      accent: '#0F172A',
      background: '#F4F7FA',
      sidebar: '#FFFFFF',
      card: '#FFFFFF',
      text: '#0F172A',
      border: '#DCE3EC',
    },
    chartPalette: ['#0F172A', '#3D4E66', '#002B42', '#334155', '#64748B', '#0284C7'],
  },
  {
    id: 'light',
    name: 'Light',
    description: 'Clean white and cool grey',
    isDark: false,
    colors: {
      primary: '#2563EB',
      secondary: '#475569',
      accent: '#7C3AED',
      background: '#F4F6F9',
      sidebar: '#FFFFFF',
      card: '#FFFFFF',
      text: '#0F172A',
      border: '#E2E8F0',
    },
    chartPalette: ['#2563EB', '#7C3AED', '#0EA5E9', '#059669', '#D97706', '#DC2626'],
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Deep navy and charcoal',
    isDark: true,
    colors: {
      primary: '#60A5FA',
      secondary: '#94A3B8',
      accent: '#A78BFA',
      background: '#0B1120',
      sidebar: '#0F172A',
      card: '#131C2E',
      text: '#F8FAFC',
      border: '#253147',
    },
    chartPalette: ['#60A5FA', '#A78BFA', '#34D399', '#38BDF8', '#FBBF24', '#FB7185'],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Obsidian blue with subtle glow',
    isDark: true,
    colors: {
      primary: '#818CF8',
      secondary: '#94A3B8',
      accent: '#38BDF8',
      background: '#070B19',
      sidebar: '#0A1024',
      card: '#101833',
      text: '#EEF2FF',
      border: '#1E2A4D',
    },
    chartPalette: ['#818CF8', '#38BDF8', '#22D3EE', '#C084FC', '#F472B6', '#FCD34D'],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Deep marine blue and cyan',
    isDark: true,
    colors: {
      primary: '#06B6D4',
      secondary: '#67E8F9',
      accent: '#3B82F6',
      background: '#061520',
      sidebar: '#091E2D',
      card: '#0D2638',
      text: '#ECFEFF',
      border: '#183C54',
    },
    chartPalette: ['#06B6D4', '#3B82F6', '#2DD4BF', '#38BDF8', '#A3E635', '#FBBF24'],
  },
  {
    id: 'purple',
    name: 'Purple',
    description: 'Rich violet and indigo',
    isDark: true,
    colors: {
      primary: '#A855F7',
      secondary: '#C4B5FD',
      accent: '#6366F1',
      background: '#110A21',
      sidebar: '#170E2E',
      card: '#1F143B',
      text: '#F5F3FF',
      border: '#352560',
    },
    chartPalette: ['#A855F7', '#6366F1', '#EC4899', '#38BDF8', '#2DD4BF', '#FBBF24'],
  },
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'Botanical green and slate',
    isDark: true,
    colors: {
      primary: '#10B981',
      secondary: '#6EE7B7',
      accent: '#14B8A6',
      background: '#061410',
      sidebar: '#0A1E18',
      card: '#0F2921',
      text: '#ECFDF5',
      border: '#1D4035',
    },
    chartPalette: ['#10B981', '#14B8A6', '#34D399', '#38BDF8', '#FBBF24', '#F87171'],
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Neutral monochrome focus',
    isDark: false,
    colors: {
      primary: '#18181B',
      secondary: '#52525B',
      accent: '#71717A',
      background: '#FAFAFA',
      sidebar: '#FFFFFF',
      card: '#FFFFFF',
      text: '#18181B',
      border: '#E4E4E7',
    },
    chartPalette: ['#18181B', '#52525B', '#71717A', '#0D9488', '#D97706', '#DC2626'],
  },
  {
    id: 'premium',
    name: 'Premium',
    description: 'Off-white, deep navy & gold',
    isDark: false,
    colors: {
      primary: '#14213D',
      secondary: '#334155',
      accent: '#C59B27',
      background: '#F7F4EE',
      sidebar: '#0F1A30',
      card: '#FFFFFF',
      text: '#14213D',
      border: '#E5DFD2',
    },
    chartPalette: ['#14213D', '#C59B27', '#2B4C7E', '#1F6F5F', '#B45309', '#9B2C2C'],
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  preset: 'editorial',
  isDark: false,
  colors: { ...THEME_PRESETS[0].colors },
  chartPalette: [...THEME_PRESETS[0].chartPalette] as ThemeConfig['chartPalette'],
  font: 'inter',
  fontSize: 'md',
  radius: 'soft',
  shadow: 'subtle',
  density: 'comfortable',
  videoBackdrop: true,
};

const STORAGE_KEY = 'abhinav_admin_theme_config_v3';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(15, 23, 42, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
}

const FONT_STACKS: Record<FontOption, string> = {
  jakarta: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  inter: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  dm: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

const RADIUS_VALUES: Record<RadiusOption, string> = {
  sharp: '6px',
  rounded: '12px',
  soft: '18px',
};

const SHADOW_VALUES: Record<ShadowOption, { light: string; dark: string }> = {
  none: { light: 'none', dark: 'none' },
  subtle: { light: '0 1px 2px rgba(15, 23, 42, 0.05)', dark: '0 1px 2px rgba(0, 0, 0, 0.25)' },
  medium: { light: '0 4px 12px rgba(15, 23, 42, 0.07)', dark: '0 6px 18px rgba(0, 0, 0, 0.35)' },
  elevated: { light: '0 12px 28px rgba(15, 23, 42, 0.11)', dark: '0 14px 34px rgba(0, 0, 0, 0.48)' },
};

const FONT_SIZE_PX: Record<FontSizeOption, string> = {
  sm: '15px',
  md: '16.5px',
  lg: '18px',
};

export function createConfigFromPreset(presetId: ThemePresetId, prev?: Partial<ThemeConfig>): ThemeConfig {
  const meta = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0];
  return {
    preset: meta.id,
    isDark: meta.isDark,
    colors: { ...meta.colors },
    chartPalette: [...meta.chartPalette] as ThemeConfig['chartPalette'],
    font: meta.defaultFont ?? prev?.font ?? 'jakarta',
    fontSize: prev?.fontSize ?? 'md',
    radius: meta.id === 'editorial' ? 'soft' : (prev?.radius ?? 'rounded'),
    shadow: prev?.shadow ?? (meta.isDark ? 'none' : 'subtle'),
    density: prev?.density ?? 'comfortable',
    videoBackdrop: meta.defaultVideoBackdrop ?? false,
  };
}

export function applyThemeToDocument(config: ThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const darkSurface = isHexDark(config.colors.background);
  const darkSidebar = isHexDark(config.colors.sidebar);
  const isEditorial = config.preset === 'editorial';

  root.classList.toggle('dark', darkSurface);
  root.dataset.theme = config.preset;
  root.dataset.density = config.density;
  root.dataset.videoBackdrop = config.videoBackdrop ? 'on' : 'off';

  root.style.setProperty('--bg-page', config.colors.background);
  root.style.setProperty('--bg-surface', config.colors.card);
  root.style.setProperty(
    '--bg-surface-2',
    darkSurface ? hexToRgba(config.colors.text, 0.06) : hexToRgba(config.colors.text, 0.045)
  );
  root.style.setProperty('--bg-sidebar', config.colors.sidebar);
  root.style.setProperty('--sidebar-ink', darkSidebar ? '#E2E8F0' : config.colors.text);
  root.style.setProperty('--sidebar-muted', darkSidebar ? '#94A3B8' : (isEditorial ? 'hsl(215, 25%, 32%)' : '#64748B'));
  root.style.setProperty(
    '--sidebar-border',
    darkSidebar ? 'rgba(148, 163, 184, 0.16)' : config.colors.border
  );
  root.style.setProperty(
    '--sidebar-hover',
    darkSidebar ? 'rgba(255, 255, 255, 0.08)' : hexToRgba(config.colors.primary, 0.05)
  );

  root.style.setProperty('--ink-primary', config.colors.text);
  root.style.setProperty(
    '--ink-secondary',
    darkSurface ? '#CBD5E1' : (isEditorial ? 'hsl(215, 25%, 32%)' : config.colors.secondary)
  );
  root.style.setProperty(
    '--ink-muted',
    darkSurface ? '#94A3B8' : (isEditorial ? 'hsl(215, 25%, 32%)' : '#64748B')
  );

  root.style.setProperty('--accent', config.colors.primary);
  root.style.setProperty('--accent-soft', hexToRgba(config.colors.primary, darkSurface ? 0.18 : 0.08));
  root.style.setProperty('--accent-purple', config.colors.accent);
  root.style.setProperty('--accent-purple-soft', hexToRgba(config.colors.accent, darkSurface ? 0.18 : 0.08));
  root.style.setProperty('--accent-gold', config.colors.accent);
  root.style.setProperty('--accent-gold-bg', hexToRgba(config.colors.accent, darkSurface ? 0.18 : 0.08));

  root.style.setProperty('--border-subtle', config.colors.border);
  root.style.setProperty(
    '--border-strong',
    darkSurface ? hexToRgba(config.colors.text, 0.28) : hexToRgba(config.colors.text, 0.22)
  );

  const shadowSet = SHADOW_VALUES[config.shadow] ?? SHADOW_VALUES.subtle;
  root.style.setProperty('--shadow-card', darkSurface ? shadowSet.dark : shadowSet.light);
  root.style.setProperty('--radius-card', RADIUS_VALUES[config.radius] ?? '12px');
  root.style.setProperty('--font-sans', FONT_STACKS[config.font] ?? FONT_STACKS.jakarta);
  root.style.setProperty('--crm-font-size', FONT_SIZE_PX[config.fontSize] ?? '16px');
  root.style.fontSize = FONT_SIZE_PX[config.fontSize] ?? '16px';

  config.chartPalette.forEach((c, i) => {
    root.style.setProperty(`--chart-${i + 1}`, c);
  });

  root.style.setProperty('--density-pad', config.density === 'compact' ? '0.65rem' : '1.15rem');
  root.style.setProperty('--density-row-pad', config.density === 'compact' ? '0.45rem 0.65rem' : '0.7rem 0.85rem');
}

export function loadLocalThemeConfig(): ThemeConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_THEME_CONFIG;
    }
    const parsed = JSON.parse(raw) as Partial<ThemeConfig>;
    return normalizeThemeConfig(parsed);
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export function normalizeThemeConfig(raw: Partial<ThemeConfig> | undefined): ThemeConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME_CONFIG;
  const presetMeta = THEME_PRESETS.find((p) => p.id === raw.preset) ?? THEME_PRESETS[0];
  const colors: ThemeColors = {
    primary: typeof raw.colors?.primary === 'string' ? raw.colors.primary : presetMeta.colors.primary,
    secondary: typeof raw.colors?.secondary === 'string' ? raw.colors.secondary : presetMeta.colors.secondary,
    accent: typeof raw.colors?.accent === 'string' ? raw.colors.accent : presetMeta.colors.accent,
    background: typeof raw.colors?.background === 'string' ? raw.colors.background : presetMeta.colors.background,
    sidebar: typeof raw.colors?.sidebar === 'string' ? raw.colors.sidebar : presetMeta.colors.sidebar,
    card: typeof raw.colors?.card === 'string' ? raw.colors.card : presetMeta.colors.card,
    text: typeof raw.colors?.text === 'string' ? raw.colors.text : presetMeta.colors.text,
    border: typeof raw.colors?.border === 'string' ? raw.colors.border : presetMeta.colors.border,
  };
  const palette =
    Array.isArray(raw.chartPalette) && raw.chartPalette.length === 6
      ? (raw.chartPalette.map((c, idx) =>
          typeof c === 'string' ? c : presetMeta.chartPalette[idx]
        ) as ThemeConfig['chartPalette'])
      : ([...presetMeta.chartPalette] as ThemeConfig['chartPalette']);
  return {
    preset: presetMeta.id,
    isDark: isHexDark(colors.background),
    colors,
    chartPalette: palette,
    font: (['jakarta', 'inter', 'dm', 'system'] as FontOption[]).includes(raw.font as FontOption)
      ? (raw.font as FontOption)
      : (presetMeta.defaultFont ?? 'jakarta'),
    fontSize: (['sm', 'md', 'lg'] as FontSizeOption[]).includes(raw.fontSize as FontSizeOption)
      ? (raw.fontSize as FontSizeOption)
      : 'md',
    radius: (['sharp', 'rounded', 'soft'] as RadiusOption[]).includes(raw.radius as RadiusOption)
      ? (raw.radius as RadiusOption)
      : 'rounded',
    shadow: (['none', 'subtle', 'medium', 'elevated'] as ShadowOption[]).includes(raw.shadow as ShadowOption)
      ? (raw.shadow as ShadowOption)
      : presetMeta.isDark
      ? 'none'
      : 'subtle',
    density: raw.density === 'compact' ? 'compact' : 'comfortable',
    videoBackdrop:
      typeof raw.videoBackdrop === 'boolean'
        ? raw.videoBackdrop
        : Boolean(presetMeta.defaultVideoBackdrop),
  };
}

export function saveLocalThemeConfig(config: ThemeConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    window.localStorage.setItem('abhinav_admin_theme_v1', config.isDark ? 'dark' : 'light');
  } catch {
    // ignore storage errors
  }
}

export interface ServerOwnerPreferences {
  theme?: Partial<ThemeConfig>;
  dashboardLayout?: Record<string, unknown>;
  savedFilters?: Record<string, unknown[]>;
  notificationPrefs?: Record<string, unknown>;
}

export async function fetchServerPreferences(): Promise<ServerOwnerPreferences> {
  try {
    const res = await adminApiFetch<{ preferences: ServerOwnerPreferences }>('/api/v1/preferences');
    return res.preferences || {};
  } catch {
    return {};
  }
}

export async function persistServerPreferences(patch: ServerOwnerPreferences): Promise<void> {
  try {
    await adminApiFetch('/api/v1/preferences', {
      method: 'PUT',
      body: { preferences: patch },
    });
  } catch {
    // non-fatal; localStorage keeps instant state
  }
}
