import type { ProjectItem } from '../data/portfolio';
import { resolveMediaUrl } from './publicApi';

export interface ProjectPreviewState {
  mode: 'image' | 'placeholder';
  src: string;
  caption: string;
  alt: string;
}

/**
 * Selects featured projects deterministically for the Featured Projects showcase.
 * Prioritizes items marked `featured: true` ordered by `order` / `number`,
 * falling back to leading projects if fewer than `maxCount` are featured.
 */
export function getFeaturedProjects(projects: ProjectItem[], maxCount = 3): ProjectItem[] {
  if (!Array.isArray(projects) || projects.length === 0 || maxCount <= 0) {
    return [];
  }

  const ordered = [...projects].sort((a, b) => {
    const orderA = typeof a.order === 'number' ? a.order : Number.parseInt(a.number, 10) || 999;
    const orderB = typeof b.order === 'number' ? b.order : Number.parseInt(b.number, 10) || 999;
    return orderA - orderB;
  });

  const featured = ordered.filter((p) => p.featured);
  if (featured.length >= maxCount) {
    return featured.slice(0, maxCount);
  }

  const seen = new Set(featured.map((p) => p.id));
  const padded = [...featured];
  for (const item of ordered) {
    if (padded.length >= maxCount) break;
    if (!seen.has(item.id)) {
      padded.push(item);
      seen.add(item.id);
    }
  }
  return padded;
}

/**
 * Validates public external HTTP(S) links before rendering CTA buttons.
 */
export function normalizeSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves whether a project preview stage displays a real image or styled architectural placeholder.
 */
export function resolveProjectPreviewState(
  project: ProjectItem,
  imageLoadFailed = false
): ProjectPreviewState {
  const candidate = (project.previewImage || `/assets/covers/${project.id}.svg`).trim();
  const src = resolveMediaUrl(candidate);
  const usePlaceholder = imageLoadFailed || Boolean(project.isPreviewPlaceholder) || !src;

  return {
    mode: usePlaceholder ? 'placeholder' : 'image',
    src,
    caption:
      project.previewCaption ||
      `${project.title} — ${project.categoryDisplay} preview`,
    alt: `${project.title} (${project.categoryDisplay}) preview graphic`,
  };
}
