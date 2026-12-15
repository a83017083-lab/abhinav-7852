import {
  ABOUT_CONTENT,
  JOURNAL_ENTRIES,
  LEARNING_JOURNEY_AREAS,
  PERSONAL_PROFILE,
  PROJECTS,
  SKILL_CATEGORIES,
  SOCIAL_PROFILE_CARDS,
  STARTUPS,
  type JournalEntry,
  type JourneyStop,
  type LearningJourneyArea,
  type ProjectItem,
  type SkillCategory,
  type SocialProfileCardItem,
  type StartupItem,
} from './portfolio';

export type PublishState = 'published' | 'draft' | 'scheduled';

export interface ChapterPublishConfig {
  publishState: PublishState;
  scheduledPublishAt?: string;
  updatedAt?: string;
}

export interface SocialLink {
  id: string;
  label: string;
  handle: string;
  url: string;
}

export interface BuilderRuleItem {
  num: string;
  title: string;
  body: string;
}

export interface FactCardItem {
  label: string;
  title: string;
  subtitle: string;
}

export interface CapabilityItem {
  id: string;
  iconName: 'MessageSquare' | 'Mic' | 'Bot' | 'Mail' | 'Workflow' | 'Globe';
  title: string;
  body: string;
}

export interface ProcessStepItem {
  num: string;
  title: string;
  body: string;
}

export interface SectionVisibilityConfig {
  showHeroStats: boolean;
  showMarquee: boolean;
  showChapters: boolean;
  showSocialCards: boolean;
  showTrainJourney: boolean;
  showToolkit: boolean;
  showZapLinkFrame: boolean;
  showSystemBlueprints: boolean;
  showFieldNotes: boolean;
  announcementEnabled: boolean;
  announcementText: string;
}

export interface SeoConfig {
  homeTitle: string;
  aboutTitle: string;
  workTitle: string;
  nowTitle: string;
  contactTitle: string;
  metaDescription: string;
}

export interface FooterConfig {
  availabilityText: string;
  farewellHeading: string;
  farewellAccent: string;
  copyrightText: string;
  skylineBannerText: string;
}

export interface SiteContent {
  profile: {
    name: string;
    brandMark: string;
    headline: string;
    heroTitle: string;
    heroAccent: string;
    heroIntro: string;
    heroRoles: string[];
    statusBadgePrefix: string;
    statusBadgeText: string;
    statusBadgeTag: string;
    portraitUrl: string;
    email: string;
    socialLinks: SocialLink[];
  };
  marquee: {
    topItems: string[];
    bottomItems: string[];
  };
  chapters: {
    about: ChapterPublishConfig;
    work: ChapterPublishConfig;
    now: ChapterPublishConfig;
  };
  about: {
    chapterTitle: string;
    chapterAccent: string;
    chapterSubtitle: string;
    lead: string;
    paragraphs: string[];
    factCards: FactCardItem[];
    journey: JourneyStop[];
    builderRules: BuilderRuleItem[];
  };
  learningAreas: LearningJourneyArea[];
  projects: ProjectItem[];
  startups: StartupItem[];
  capabilities: CapabilityItem[];
  processSteps: ProcessStepItem[];
  skillCategories: SkillCategory[];
  journalEntries: JournalEntry[];
  socialCards: SocialProfileCardItem[];
  sectionVisibility: SectionVisibilityConfig;
  seo: SeoConfig;
  footer: FooterConfig;
  updatedAt?: string;
}

export type AdminInquiryStatus = 'new' | 'reviewed' | 'replied' | 'archived';

export interface AdminInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: AdminInquiryStatus;
  notes: string;
  aiTrack?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  changedFields?: string[];
}

export interface MediaAsset {
  id: string;
  filename: string;
  thumbFilename: string;
  url: string;
  thumbUrl: string;
  alt: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectVersionEntry {
  versionId: string;
  projectId: string;
  savedAt: string;
  actor: string;
  changedFields: string[];
  snapshot: ProjectItem;
}

export type SignInOutcome = 'success' | 'failed_credentials' | 'failed_2fa' | 'locked_out';

export interface SignInLogEntry {
  id: string;
  timestamp: string;
  username: string;
  ip: string;
  userAgent: string;
  outcome: SignInOutcome;
  method: string;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  profile: {
    name: PERSONAL_PROFILE.name,
    brandMark: 'Abhinav',
    headline: PERSONAL_PROFILE.headline,
    heroTitle: "Hi, I'm Abhinav Kumar.",
    heroAccent: 'I build AI that runs real work.',
    heroIntro:
      'Entrepreneur, AI Developer, and Co-Founder of VECTORA AI. I build AI agents, business automation workflows, and live web tools that turn real-world bottlenecks into working software.',
    heroRoles: ['Entrepreneur', 'AI Developer', 'AI Builder', 'Problem Solver'],
    statusBadgePrefix: 'Now',
    statusBadgeText: 'building VECTORA AI',
    statusBadgeTag: 'Active',
    portraitUrl: PERSONAL_PROFILE.portraitUrl,
    email: PERSONAL_PROFILE.email,
    socialLinks: PERSONAL_PROFILE.socialLinks.map((s) => ({ ...s })),
  },
  marquee: {
    topItems: ['AI agents', 'Automations', 'Web apps', 'Systems'],
    bottomItems: ['WhatsApp bots', 'Voice agents', 'n8n workflows', 'ZapLink', 'CRM pipelines'],
  },
  chapters: {
    about: { publishState: 'published' },
    work: { publishState: 'published' },
    now: { publishState: 'published' },
  },
  about: {
    chapterTitle: 'Entrepreneur first.',
    chapterAccent: 'Builder always.',
    chapterSubtitle:
      'I build AI-powered solutions, develop intelligent automation systems, and turn real-world problems into practical innovations.',
    lead: ABOUT_CONTENT.lead,
    paragraphs: [...ABOUT_CONTENT.paragraphs],
    factCards: [
      {
        label: 'Venture',
        title: 'Co-Founder, VECTORA AI',
        subtitle: 'With Founder Utkarsh · Vectorai.tech',
      },
      {
        label: 'Live Web Product',
        title: 'ZapLink · Deployed on Vercel',
        subtitle: 'zaplink-lemon.vercel.app',
      },
    ],
    journey: ABOUT_CONTENT.journey.map((j) => ({ ...j })),
    builderRules: [
      {
        num: '01',
        title: 'Solve real bottlenecks.',
        body: 'Every build starts with a manual bottleneck that slows people down — if a system does not save time or simplify work, I do not build it.',
      },
      {
        num: '02',
        title: 'Build end to end.',
        body: 'I plan the architecture, wire the AI APIs, configure webhooks and n8n flows, and ship the working product directly.',
      },
      {
        num: '03',
        title: 'Keep systems simple.',
        body: 'The best automation is the one your team barely has to think about. Fewer fragile steps, cleaner error handling, clearer results.',
      },
    ],
  },
  learningAreas: LEARNING_JOURNEY_AREAS.map((area) => ({
    ...area,
    skills: [...area.skills],
  })),
  projects: PROJECTS.map((p) => ({
    ...p,
    publishState: 'published',
    technologies: [...p.technologies],
    features: [...p.features],
  })),
  startups: STARTUPS.map((s) => ({
    ...s,
    services: [...s.services],
  })),
  capabilities: [
    {
      id: 'cap-whatsapp',
      iconName: 'MessageSquare',
      title: 'WhatsApp AI Agents',
      body: 'Webhook-powered assistants that reply cleanly, capture leads, and handle recurring questions.',
    },
    {
      id: 'cap-voice',
      iconName: 'Mic',
      title: 'AI Voice Agents',
      body: 'Spoken AI pipelines combining speech input, model reasoning, and structured voice responses.',
    },
    {
      id: 'cap-support',
      iconName: 'Bot',
      title: 'Customer Support AI',
      body: 'Automated support triage that answers routine inquiries and routes edge cases to humans.',
    },
    {
      id: 'cap-email',
      iconName: 'Mail',
      title: 'Email & Review AI',
      body: 'Inbox classification, draft replies, and automated sentiment-aware review workflows.',
    },
    {
      id: 'cap-automation',
      iconName: 'Workflow',
      title: 'Business Automation',
      body: 'n8n, webhooks, Google Sheets, databases, and CRM pipelines connected end to end.',
    },
    {
      id: 'cap-web',
      iconName: 'Globe',
      title: 'Live Web Products',
      body: 'Fast, focused web applications built and shipped cleanly — like ZapLink on Vercel.',
    },
  ],
  processSteps: [
    {
      num: '01',
      title: 'Map',
      body: 'Identify the repetitive manual steps and define the exact inputs, outputs, and edge cases.',
    },
    {
      num: '02',
      title: 'Build',
      body: 'Wire AI APIs, webhooks, n8n workflows, and web interfaces around the tools you already use.',
    },
    {
      num: '03',
      title: 'Launch',
      body: 'Test error handling thoroughly and deploy cleanly so real users can put it to work right away.',
    },
    {
      num: '04',
      title: 'Refine',
      body: 'Monitor live runs, tighten prompts and logic, and keep the workflow reliable over time.',
    },
  ],
  skillCategories: SKILL_CATEGORIES.map((cat) => ({
    ...cat,
    skills: cat.skills.map((sk) => ({ ...sk })),
  })),
  journalEntries: JOURNAL_ENTRIES.map((j) => ({
    ...j,
    notes: [...j.notes],
  })),
  socialCards: SOCIAL_PROFILE_CARDS.map((card) => ({
    ...card,
    metrics: card.metrics.map((m) => ({ ...m })),
  })),
  sectionVisibility: {
    showHeroStats: true,
    showMarquee: true,
    showChapters: true,
    showSocialCards: true,
    showTrainJourney: true,
    showToolkit: true,
    showZapLinkFrame: true,
    showSystemBlueprints: true,
    showFieldNotes: true,
    announcementEnabled: false,
    announcementText: '',
  },
  seo: {
    homeTitle: 'Abhinav Kumar — Entrepreneur, AI Developer & Builder',
    aboutTitle: 'About · Abhinav Kumar',
    workTitle: 'Work · Abhinav Kumar',
    nowTitle: 'Now · Abhinav Kumar',
    contactTitle: 'Contact · Abhinav Kumar',
    metaDescription:
      'Portfolio of Abhinav Kumar — Entrepreneur, AI Developer, AI Builder & Co-Founder of VECTORA AI.',
  },
  footer: {
    availabilityText: 'Taking on new AI & automation builds',
    farewellHeading: 'See you',
    farewellAccent: 'around.',
    copyrightText: 'Abhinav Kumar · Built with precision',
    skylineBannerText: "OPEN FOR NEW BUILDS ✦ LET'S TALK",
  },
};

export function cloneDefaultSiteContent(): SiteContent {
  return JSON.parse(JSON.stringify(DEFAULT_SITE_CONTENT)) as SiteContent;
}
