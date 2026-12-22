import type {
  LearningDateStatus,
  LearningJourneyArea,
  ProjectCategory,
  ProjectItem,
} from '../data/portfolio';
import { PERSONAL_PROFILE, PROJECTS, STARTUPS } from '../data/portfolio';

export type ProjectFilterOption = 'All' | ProjectCategory;
export type LearningDateFilter = 'all' | LearningDateStatus;

export function filterLearningAreas(
  areas: LearningJourneyArea[],
  filter: LearningDateFilter
): LearningJourneyArea[] {
  if (filter === 'all') return areas;
  return areas.filter((area) => area.dateStatus === filter);
}

export function getLearningJourneyStats(areas: LearningJourneyArea[]): {
  total: number;
  confirmed: number;
  unavailable: number;
} {
  let confirmed = 0;
  let unavailable = 0;
  for (const area of areas) {
    if (area.dateStatus === 'confirmed') confirmed += 1;
    else unavailable += 1;
  }
  return { total: areas.length, confirmed, unavailable };
}

export interface ContactFormValues {
  name: string;
  email: string;
  phone: string;
  company: string;
  subject: string;
  budget: string;
  message: string;
}

export interface ContactValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ContactFormValues, string>>;
}

export function filterProjects(
  projects: ProjectItem[],
  category: ProjectFilterOption,
  activeSkill: string | null = null
): ProjectItem[] {
  return projects.filter((project) => {
    const matchesCategory = category === 'All' || project.category === category;
    if (!matchesCategory) return false;
    if (!activeSkill) return true;
    const normalized = activeSkill.toLowerCase();
    return (
      project.technologies.some((t) => t.toLowerCase().includes(normalized)) ||
      project.features.some((f) => f.toLowerCase().includes(normalized)) ||
      project.fullDescription.toLowerCase().includes(normalized)
    );
  });
}

export function getRelatedProjectsBySkill(
  projects: ProjectItem[],
  skillName: string
): ProjectItem[] {
  const normalized = skillName.toLowerCase();
  return projects.filter(
    (project) =>
      project.technologies.some((tech) => tech.toLowerCase() === normalized || tech.toLowerCase().includes(normalized)) ||
      project.integrations.some((intg) => intg.toLowerCase().includes(normalized))
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^[+\d()\s.-]{7,24}$/;

export function validateContactForm(values: ContactFormValues): ContactValidationResult {
  const errors: Partial<Record<keyof ContactFormValues, string>> = {};
  const trimmedName = values.name.trim();
  const trimmedEmail = values.email.trim();
  const trimmedPhone = values.phone.trim();
  const trimmedCompany = values.company.trim();
  const trimmedSubject = values.subject.trim();
  const trimmedBudget = values.budget.trim();
  const trimmedMessage = values.message.trim();

  if (trimmedName.length < 2) {
    errors.name = 'Please enter client name (at least 2 characters).';
  }

  if (!trimmedEmail) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (trimmedPhone) {
    const digitCount = trimmedPhone.replace(/\D/g, '').length;
    if (!PHONE_PATTERN.test(trimmedPhone) || digitCount < 7 || digitCount > 15) {
      errors.phone = 'Please enter a valid phone number (7–15 digits).';
    }
  }

  if (trimmedCompany.length > 120) {
    errors.company = 'Company name must be under 120 characters.';
  }

  if (trimmedSubject.length < 3) {
    errors.subject = 'Please enter your service requirement (at least 3 characters).';
  }

  if (trimmedBudget.length > 80) {
    errors.budget = 'Budget must be under 80 characters.';
  }

  if (trimmedMessage.length < 12) {
    errors.message = 'Please share a bit more detail about your project or inquiry (at least 12 characters).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildMailtoHref(
  recipient: string,
  subject: string,
  body: string
): string {
  const params = new URLSearchParams();
  if (subject.trim()) params.set('subject', subject.trim());
  if (body.trim()) params.set('body', body.trim());
  const query = params.toString().replace(/\+/g, '%20');
  return query ? `mailto:${recipient}?${query}` : `mailto:${recipient}`;
}

export interface IntegrityCheckResult {
  passed: boolean;
  issues: string[];
}

export function validatePortfolioIntegrity(): IntegrityCheckResult {
  const issues: string[] = [];

  if (PROJECTS.length !== 11) {
    issues.push(`Expected 11 projects, found ${PROJECTS.length}.`);
  }

  const zapLink = PROJECTS.find((p) => p.id === 'zaplink');
  if (!zapLink || zapLink.liveUrl !== 'https://zaplink-lemon.vercel.app/') {
    issues.push('ZapLink must include its verified live URL https://zaplink-lemon.vercel.app/.');
  }

  const nonZapWithLiveUrl = PROJECTS.filter((p) => p.id !== 'zaplink' && Boolean(p.liveUrl));
  if (nonZapWithLiveUrl.length > 0) {
    issues.push('Non-ZapLink projects must not invent unverified live URLs.');
  }

  const vectora = STARTUPS.find((s) => s.id === 'vectora-ai');
  if (!vectora || !vectora.founderLabel.includes('Utkarsh') || !vectora.role.includes('Co-Founder')) {
    issues.push('VECTORA AI must list Utkarsh as Founder and Abhinav Kumar as Co-Founder.');
  }

  const hasYoutubeOrEmptySocial = PERSONAL_PROFILE.socialLinks.some(
    (s) => s.id.toLowerCase() === 'youtube' || !s.url.trim()
  );
  if (hasYoutubeOrEmptySocial) {
    issues.push('Social links must omit YouTube and empty placeholder links.');
  }

  const serialized = JSON.stringify({ PERSONAL_PROFILE, PROJECTS, STARTUPS }).toLowerCase();
  for (const forbidden of ['chicago', 'michael smith', 'brand designer', 'graphic designer']) {
    if (serialized.includes(forbidden)) {
      issues.push(`Forbidden string detected in portfolio data: "${forbidden}".`);
    }
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}



