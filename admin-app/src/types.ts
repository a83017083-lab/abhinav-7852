export type ProjectCategory = 'Web Application' | 'AI Agents' | 'Automation' | 'Experiments';
export type PublishState = 'published' | 'draft' | 'scheduled';

export interface DiagramNode {
  id: string;
  label: string;
  role: string;
  detail: string;
}

export interface WorkflowStep {
  step: string;
  title: string;
  detail: string;
}

export interface DataFlowItem {
  stage: string;
  payload: string;
  destination: string;
}

export interface ProjectItem {
  id: string;
  number: string;
  title: string;
  category: ProjectCategory;
  categoryDisplay: string;
  status: 'Live' | 'Completed' | 'Ongoing Lab';
  shortDescription: string;
  fullDescription: string;
  liveUrl?: string;
  previewImage?: string;
  previewCaption: string;
  isPreviewPlaceholder: boolean;
  isIllustrativeArchitecture: boolean;
  hasDedicatedZapLinkBrand?: boolean;
  problemStatement: string;
  solutionOverview: string;
  features: string[];
  technologies: string[];
  integrations: string[];
  architectureNodes: DiagramNode[];
  workflowSteps: WorkflowStep[];
  dataFlow: DataFlowItem[];
  testingAndErrorHandling: string;
  deploymentInfo: string;
  publishState?: PublishState;
  scheduledPublishAt?: string;
  updatedAt?: string;
}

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

export interface JourneyStop {
  id: string;
  step: string;
  shortTitle: string;
  railLabel: string;
  dateRange: string;
  phase: string;
  badge: string;
  isCurrent: boolean;
  summary: string;
}

export type LearningDateStatus = 'confirmed' | 'unavailable';

export interface LearningJourneyArea {
  id: string;
  number: string;
  title: string;
  dateLabel: string;
  dateStatus: LearningDateStatus;
  skills: string[];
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

export interface StartupItem {
  id: string;
  name: string;
  category: string;
  founderLabel: string;
  role: string;
  description: string;
  services: string[];
  websiteStatus: string;
  isPlaceholder?: boolean;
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

export interface SkillCategory {
  id: string;
  title: string;
  summary: string;
  skills: {
    name: string;
    context: string;
  }[];
}

export interface JournalEntry {
  id: string;
  title: string;
  topic: string;
  statusLabel: string;
  summary: string;
  notes: string[];
}

export interface SocialProfileMetric {
  label: string;
  value: string;
}

export interface SocialProfileCardItem {
  id: 'instagram' | 'linkedin' | 'github';
  platform: string;
  handle: string;
  url: string;
  ctaLabel: string;
  avatarUrl: string;
  metrics: SocialProfileMetric[];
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

export interface AdminSecurityInfo {
  username: string;
  authMode: 'vault' | 'env';
  twoFactorEnabled: boolean;
  remainingRecoveryCodes: number;
  sessionExpiresAt: number;
  updatedAt: string | null;
}

export interface AdminDashboardPayload {
  content: SiteContent;
  inquiries: AdminInquiry[];
  auditLogs: AuditLogEntry[];
  signInLogs: SignInLogEntry[];
  media: MediaAsset[];
  security: AdminSecurityInfo;
}

export interface BackendHealthStatus {
  reachable: boolean;
  timestamp?: string;
  publishedProjectsCount?: number;
  latencyMs?: number;
}

export type AdminTabId =
  | 'overview'
  | 'inquiries'
  | 'profile'
  | 'projects'
  | 'media'
  | 'journey'
  | 'ventures'
  | 'skills'
  | 'sections'
  | 'security';
