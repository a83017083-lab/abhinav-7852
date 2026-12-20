export type ProjectCategory = 'Web Application' | 'AI Agents' | 'Automation' | 'Experiments';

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
  slug?: string;
  number: string;
  title: string;
  category: ProjectCategory;
  categoryDisplay: string;
  status: 'Live' | 'Completed' | 'Ongoing Lab';
  shortDescription: string;
  fullDescription: string;
  outcome?: string;
  resultMetrics?: string[];
  liveUrl?: string;
  repoUrl?: string;
  walkthroughUrl?: string;
  previewImage?: string;
  gallery?: string[];
  previewCaption: string;
  isPreviewPlaceholder: boolean;
  isIllustrativeArchitecture: boolean;
  hasDedicatedZapLinkBrand?: boolean;
  featured?: boolean;
  order?: number;
  publishDate?: string;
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
  publishState?: 'published' | 'draft' | 'scheduled';
  scheduledPublishAt?: string;
  updatedAt?: string;
}

export interface ServiceOffering {
  id: string;
  number: string;
  title: string;
  summary: string;
  priceRange: string;
  turnaround: string;
  includes: string[];
  popular?: boolean;
}

export interface TestimonialItem {
  id: string;
  quote: string;
  name: string;
  role: string;
  company: string;
  isPlaceholder?: boolean;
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

export interface ExplorationItem {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  focusAreas: string[];
  image?: string;
}

export interface JournalEntry {
  id: string;
  slug?: string;
  title: string;
  topic: string;
  statusLabel: string;
  publishedAt?: string;
  readTime?: string;
  summary: string;
  notes: string[];
  body?: string[];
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

export interface CertificationItem {
  id: string;
  title: string;
  issuer: string;
  dateLabel: string;
  category: string;
  summary: string;
  imageUrl?: string;
  verifyUrl?: string;
  credentialId?: string;
}

export interface AchievementItem {
  id: string;
  number: string;
  title: string;
  metric: string;
  timeframe: string;
  summary: string;
}

export interface ExperienceItem {
  id: string;
  role: string;
  organization: string;
  period: string;
  type: string;
  isCurrent?: boolean;
  summary: string;
  highlights: string[];
}

export const STOCK_IMAGES = {
  workspace: '/assets/covers/ai-customer-support-agent.svg',
  micStudio: '/assets/covers/ai-voice-agent.svg',
  darkCode: '/assets/covers/whatsapp-ai-agent.svg',
  hardware: '/assets/covers/other-experimental-projects.svg',
  serverRack: '/assets/covers/data-processing-automation.svg',
  minimalDesk: '/assets/covers/lead-generation-automation.svg',
} as const;

export const DEVELOPMENT_ROADMAP_STAGES = [
  'Problem Identification',
  'Requirement Analysis',
  'System Planning',
  'Architecture Design',
  'Workflow Design',
  'Development',
  'API Integration',
  'Testing',
  'Error Handling',
  'Deployment',
  'Monitoring and Maintenance',
] as const;

export const PERSONAL_PROFILE = {
  name: 'Abhinav Kumar',
  initials: 'AK',
  headline: 'Entrepreneur | AI Developer | AI Builder | Problem Solver',
  heroHeadline: 'Building AI-Powered Solutions. Turning Ideas Into Reality.',
  heroIntro:
    'I build AI tools, business automation workflows, and practical web products.',
  closingMessage:
    "I don't just explore technology. I build practical tools that solve real problems.",
  footerTagline: 'AI Developer & Builder.',
  email: 'a83017083@gmail.com',
  availabilityText: '2 slots open for January',
  resumeUrl: '/assets/Abhinav-Kumar-Resume.pdf',
  bookingUrl: '',
  roles: [
    'AI Developer',
    'Entrepreneur',
    'AI Builder',
    'Problem Solver',
    'Product Builder',
  ],
  positioning: [
    'AI Developer',
    'Entrepreneur',
    'AI Builder',
    'Automation Developer',
    'Product Builder',
    'Problem Solver',
  ],
  portraitUrl: '/assets/aistudio/portrait-studio.webp',
  orbitVideoUrl:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/4b73c700-3112-4c07-bd48-0af2893dff7c.mp4',
  orbitPosterUrl:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/0bf7409c-9fa2-4bef-a49d-34903dcc91ad.png',
  ambientVideoHlsUrl: '',
  socialLinks: [
    {
      id: 'github',
      label: 'GitHub',
      url: 'https://github.com/a83017083-lab',
      handle: '@a83017083-lab',
    },
    {
      id: 'instagram',
      label: 'Instagram',
      url: 'https://www.instagram.com/abhinavbuilds0',
      handle: '@abhinavbuilds0',
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      url: 'https://www.linkedin.com/in/abhinav-kumar-ai/',
      handle: 'in/abhinav-kumar-ai',
    },
  ],
} as const;

export const ABOUT_CONTENT = {
  heading: "Hi, I'm Abhinav Kumar.",
  lead: 'I am an Entrepreneur, AI Developer, AI Builder, and Problem Solver focused on turning real-world problems into working software and automation.',
  paragraphs: [
    'Instead of stopping at ideas or theory, I build practical systems — from AI customer support, WhatsApp, and voice agents to business workflows, CRM pipelines, and live web tools.',
    'Every build starts with one question: what manual bottleneck can be simplified and automated cleanly so people save time every day?',
  ],
  journey: [
    {
      id: 'ncc',
      step: '01',
      shortTitle: 'NCC',
      railLabel: 'NCC',
      dateRange: '2025 – DEC 2026',
      phase: 'National Cadet Corps (NCC)',
      badge: 'Discipline & Leadership',
      isCurrent: false,
      summary:
        'Joined NCC in 2025 and completed the journey in December 2026 — building discipline, leadership, teamwork, and calm execution under pressure alongside my technical path.',
    },
    {
      id: 'bcc-course',
      step: '02',
      shortTitle: 'BCC Course',
      railLabel: 'BCC Course',
      dateRange: 'MID 2025',
      phase: 'Basic Computer Course (BCC)',
      badge: 'Core Foundations',
      isCurrent: false,
      summary:
        'Completed the Basic Computer Course (BCC) mid-journey to lock down computing fundamentals, digital workflows, and practical system literacy before diving deep into software.',
    },
    {
      id: 'python-fullstack-aiml',
      step: '03',
      shortTitle: 'Python & AI/ML',
      railLabel: 'Python · AI/ML',
      dateRange: 'LAST 2 MONTHS · 2026',
      phase: 'Python & Full-Stack Developer for AI / ML',
      badge: 'Last 2 Months',
      isCurrent: false,
      summary:
        'Learned Python & AI/ML over the last 2 months — building as a Full-Stack Developer for AI / ML by wiring LLM APIs, n8n workflows, webhooks, WhatsApp & voice agents, and live web tools like ZapLink.',
    },
    {
      id: 's3ai-vectorai',
      step: '04',
      shortTitle: 'S³AI+ & Vectorai.tech',
      railLabel: 'S³AI+ · Vectorai',
      dateRange: '2026 – NOW',
      phase: 'Entrepreneur · S³AI+ & Vectorai.tech',
      badge: 'Current',
      isCurrent: true,
      summary:
        'Started my startup journey in 2026 with S³AI+, and spent the last 4 months building Vectorai.tech (VECTORA AI, Co-Founder with Founder Utkarsh) to ship practical AI & automation systems.',
    },
  ] as JourneyStop[],
  pillars: [
    {
      title: 'AI Systems',
      description: 'Turning raw text, messages, and voice into reliable structured outputs.',
    },
    {
      title: 'Automation',
      description: 'Connecting n8n, webhooks, CRMs, and sheets with clean fallback logic.',
    },
    {
      title: 'Web Products',
      description: 'Shipping simple, focused tools like ZapLink that work out of the box.',
    },
    {
      title: 'Startups',
      description: 'Co-building VECTORA AI and working on early-stage product ideas.',
    },
  ],
};

export const SKILL_CATEGORIES: SkillCategory[] = [
  {
    id: 'ai-development',
    title: 'AI & Code',
    summary: 'Model APIs and application development.',
    skills: [
      { name: 'AI Development', context: 'Prompt flows and AI-backed software.' },
      { name: 'AI APIs', context: 'Structured model integrations with retries.' },
      { name: 'OpenAI', context: 'Chat, classification, and tool workflows.' },
      { name: 'Claude', context: 'Long-context drafting and analysis.' },
      { name: 'Gemini', context: 'Fast inference and multimodal tasks.' },
      { name: 'Python', context: 'Backend scripts and prototypes.' },
      { name: 'JavaScript', context: 'Web apps and webhook handlers.' },
    ],
  },
  {
    id: 'automation-integrations',
    title: 'Automation',
    summary: 'Workflow orchestration and APIs.',
    skills: [
      { name: 'n8n', context: 'Visual workflow orchestration and branching.' },
      { name: 'Webhooks', context: 'Real-time event triggers across tools.' },
      { name: 'Workflow Automation', context: 'End-to-end automated pipelines.' },
      { name: 'API Integrations', context: 'REST endpoints and JSON sync.' },
      { name: 'JSON', context: 'Payload validation and data mapping.' },
    ],
  },
  {
    id: 'business-systems-data',
    title: 'Data & Ops',
    summary: 'Keeping business records clean and synced.',
    skills: [
      { name: 'Google Sheets', context: 'Lead logs and lightweight sync.' },
      { name: 'Databases', context: 'Structured storage and workflow state.' },
      { name: 'CRM Automation', context: 'Lead routing and follow-up triggers.' },
      { name: 'Data Processing', context: 'Cleaning and validating multi-source data.' },
      { name: 'Business Process Automation', context: 'Removing manual bottlenecks.' },
    ],
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: 'zaplink',
    slug: 'zaplink',
    number: '01',
    title: 'ZapLink',
    category: 'Web Application',
    categoryDisplay: 'Web Application',
    status: 'Live',
    featured: true,
    order: 1,
    publishDate: '2026-11-24',
    shortDescription: 'Fast, clean URL shortener live on Vercel.',
    fullDescription:
      'ZapLink turns long web links into short, shareable URLs through a clean interface deployed live on Vercel.',
    outcome: 'Shipped a fast production link tool with one-click copy and zero signup friction.',
    resultMetrics: ['<1s link generation', '4 days to launch', '100% live on Vercel'],
    liveUrl: 'https://zaplink-lemon.vercel.app/',
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/zaplink.svg',
    previewCaption: 'Live web app hosted at zaplink-lemon.vercel.app.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    hasDedicatedZapLinkBrand: true,
    problemStatement: 'Long URLs break formatting and look cluttered when shared.',
    solutionOverview: 'Paste a long link, generate a compact short URL, and copy it in one click.',
    features: [
      'Direct URL input and validation',
      'Instant short link generation',
      'Clean responsive web UI',
      'Live deployment on Vercel',
    ],
    technologies: ['Web Application', 'JavaScript', 'API Integrations', 'Vercel'],
    integrations: ['REST Short-Link API', 'Vercel Edge Routing'],
    architectureNodes: [
      { id: 'user', label: 'User', role: 'Input', detail: 'Pastes a long destination URL.' },
      { id: 'frontend', label: 'ZapLink UI', role: 'Frontend', detail: 'Validates input and sends request.' },
      { id: 'processing', label: 'Processing', role: 'Logic', detail: 'Generates short link mapping.' },
      { id: 'short-url', label: 'Short URL', role: 'Output', detail: 'Returns compact shareable link.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Input URL', detail: 'Paste any long URL.' },
      { step: '02', title: 'Processing', detail: 'Validate and create short code.' },
      { step: '03', title: 'Short URL', detail: 'Display the compact link.' },
      { step: '04', title: 'Share', detail: 'Copy and share anywhere.' },
    ],
    dataFlow: [
      { stage: 'Input', payload: 'Long URL string', destination: 'ZapLink UI' },
      { stage: 'Process', payload: 'Normalized URL', destination: 'Shortening Service' },
      { stage: 'Output', payload: 'Short URL', destination: 'Clipboard / Share' },
    ],
    testingAndErrorHandling: 'Input format checks and clear UI feedback states.',
    deploymentInfo: 'Live on Vercel at https://zaplink-lemon.vercel.app/.',
  },
  {
    id: 'ai-customer-support-agent',
    slug: 'ai-customer-support-agent',
    number: '02',
    title: 'AI Customer Support Agent',
    category: 'AI Agents',
    categoryDisplay: 'AI Agent',
    status: 'Completed',
    featured: true,
    order: 2,
    publishDate: '2026-10-18',
    shortDescription: 'Handles incoming support queries and escalates complex tickets.',
    fullDescription:
      'Receives customer messages, checks configured context, drafts helpful replies via AI APIs, and routes complex issues to humans.',
    outcome: 'Automates first-line support replies while keeping human handoff cleanly separated.',
    resultMetrics: ['~8 hrs/wk saved', '24/7 first-line triage', '<5s draft reply'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/ai-customer-support-agent.svg',
    previewCaption: 'System overview card · AI Customer Support Agent architecture.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Repetitive support questions slow down small teams.',
    solutionOverview: 'Automates routine replies with clear escalation paths for edge cases.',
    features: [
      'Structured query intake',
      'AI intent detection and replies',
      'Context lookup where configured',
      'Human escalation fallback',
    ],
    technologies: ['AI Development', 'AI APIs', 'Workflow Automation', 'n8n', 'JSON'],
    integrations: ['LLM Inference API (OpenAI / Gemini)', 'Support Escalation Queue & Email Alerts'],
    architectureNodes: [
      { id: 'intake', label: 'Query Intake', role: 'Trigger', detail: 'Captures incoming support message.' },
      { id: 'orchestrator', label: 'Workflow', role: 'Engine', detail: 'Normalizes payload and routes lookup.' },
      { id: 'knowledge', label: 'Context', role: 'Lookup', detail: 'Loads relevant FAQ info if configured.' },
      { id: 'ai', label: 'AI Model', role: 'Reasoning', detail: 'Drafts grounded reply or escalation flag.' },
      { id: 'output', label: 'Reply / Escalate', role: 'Output', detail: 'Sends reply or routes to support queue.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Query Intake', detail: 'Incoming ticket starts workflow.' },
      { step: '02', title: 'Intent Check', detail: 'AI classifies topic and urgency.' },
      { step: '03', title: 'Context Lookup', detail: 'Pulls matching business info.' },
      { step: '04', title: 'Reply or Escalate', detail: 'Answers routine issues or hands off.' },
    ],
    dataFlow: [
      { stage: 'Intake', payload: 'Message JSON', destination: 'Workflow Trigger' },
      { stage: 'Inference', payload: 'Query + context', destination: 'AI API' },
      { stage: 'Output', payload: 'Reply or ticket flag', destination: 'Customer / Queue' },
    ],
    testingAndErrorHandling: 'Low-confidence fallback routes directly to human review.',
    deploymentInfo: 'Production n8n + LLM webhook pipeline with confidence-based human escalation.',
  },
  {
    id: 'whatsapp-ai-agent',
    slug: 'whatsapp-ai-agent',
    number: '03',
    title: 'WhatsApp AI Agent',
    category: 'AI Agents',
    categoryDisplay: 'Messaging AI',
    status: 'Completed',
    featured: true,
    order: 3,
    publishDate: '2026-10-12',
    shortDescription: 'Webhook-powered WhatsApp assistant for automated replies.',
    fullDescription:
      'Listens to incoming WhatsApp messages via webhooks, processes context with an AI model, and sends back fast replies.',
    outcome: 'Turns inbound WhatsApp inquiries into instant, context-aware conversations.',
    resultMetrics: ['<3s auto-reply', '24/7 WhatsApp coverage', '~10 hrs/wk saved'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/whatsapp-ai-agent.svg',
    previewCaption: 'System overview card · WhatsApp AI Agent messaging flow.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Manual WhatsApp replies fall behind when inquiry volume spikes.',
    solutionOverview: 'Event-driven webhook pipeline connecting WhatsApp directly to AI inference.',
    features: [
      'Real-time webhook intake',
      'Clean JSON payload parsing',
      'Context-aware AI responses',
      'Automated outbound dispatch',
    ],
    technologies: ['AI APIs', 'Webhooks', 'n8n', 'Workflow Automation', 'API Integrations', 'JSON'],
    integrations: ['WhatsApp Cloud Webhook API', 'OpenAI / Gemini Structured Reply Engine'],
    architectureNodes: [
      { id: 'whatsapp', label: 'WhatsApp', role: 'Channel', detail: 'User sends a WhatsApp message.' },
      { id: 'webhook', label: 'Webhook', role: 'Trigger', detail: 'Receives and validates event payload.' },
      { id: 'workflow', label: 'n8n Flow', role: 'Router', detail: 'Extracts sender and message text.' },
      { id: 'ai', label: 'AI Model', role: 'Reasoning', detail: 'Drafts a short conversational reply.' },
      { id: 'reply', label: 'Outbound API', role: 'Output', detail: 'Sends reply back into the chat.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Message Received', detail: 'WhatsApp triggers webhook.' },
      { step: '02', title: 'Parse Payload', detail: 'Validate sender and text.' },
      { step: '03', title: 'AI Reply', detail: 'Generate a concise response.' },
      { step: '04', title: 'Send Back', detail: 'Deliver message via API.' },
    ],
    dataFlow: [
      { stage: 'Inbound', payload: 'WhatsApp webhook JSON', destination: 'Webhook Endpoint' },
      { stage: 'Reasoning', payload: 'Clean text + prompt', destination: 'AI API' },
      { stage: 'Dispatch', payload: 'Reply JSON', destination: 'WhatsApp API' },
    ],
    testingAndErrorHandling: 'Empty-message guards, payload checks, and retries.',
    deploymentInfo: 'Event-driven WhatsApp webhook automation deployed on n8n with automatic retry guards.',
  },
  {
    id: 'lead-generation-automation',
    slug: 'lead-generation-automation',
    number: '04',
    title: 'Lead Generation Automation',
    category: 'Automation',
    categoryDisplay: 'Workflow Automation',
    status: 'Completed',
    order: 4,
    publishDate: '2026-10-05',
    shortDescription: 'Captures leads, qualifies them, and syncs to CRM or Sheets.',
    fullDescription:
      'Automates lead intake from forms and webhooks, cleans fields, qualifies prospects, logs entries in Sheets or CRM, and starts follow-ups.',
    outcome: 'Eliminates manual lead copy-pasting and triggers timely outreach automatically.',
    resultMetrics: ['0 manual entry', 'Instant CRM sync', '~6 hrs/wk saved'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/lead-generation-automation.svg',
    previewCaption: 'System overview card · Lead Generation Automation pipeline.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Manual lead entry and slow follow-ups lose good prospects.',
    solutionOverview: 'Single pipeline from lead capture to qualification, storage, and outreach.',
    features: [
      'Automated form/webhook capture',
      'Field cleaning and deduplication',
      'Rule-based and AI qualification',
      'Sheets / CRM sync + follow-up trigger',
    ],
    technologies: ['n8n', 'Webhooks', 'Workflow Automation', 'Google Sheets', 'CRM Automation', 'JSON'],
    integrations: ['Inbound Form / Webhook Trigger', 'Google Sheets & CRM Upsert Sync'],
    architectureNodes: [
      { id: 'capture', label: 'Lead Intake', role: 'Trigger', detail: 'Receives prospect info via webhook.' },
      { id: 'process', label: 'Clean Data', role: 'Transform', detail: 'Validates and formats fields.' },
      { id: 'qualify', label: 'Qualify', role: 'Logic', detail: 'Scores fit against criteria.' },
      { id: 'store', label: 'CRM / Sheets', role: 'Storage', detail: 'Logs structured lead record.' },
      { id: 'followup', label: 'Follow-Up', role: 'Output', detail: 'Triggers timely notification or email.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Capture', detail: 'New lead fires workflow.' },
      { step: '02', title: 'Normalize', detail: 'Clean and check duplicates.' },
      { step: '03', title: 'Qualify', detail: 'Classify priority and fit.' },
      { step: '04', title: 'Sync & Follow-Up', detail: 'Save record and trigger outreach.' },
    ],
    dataFlow: [
      { stage: 'Capture', payload: 'Raw lead JSON', destination: 'n8n Engine' },
      { stage: 'Qualify', payload: 'Scored lead record', destination: 'CRM / Sheets' },
      { stage: 'Outreach', payload: 'Follow-up payload', destination: 'Email / Alert' },
    ],
    testingAndErrorHandling: 'Checks missing fields and prevents duplicate records.',
    deploymentInfo: 'Automated lead capture & deduplication workflow running on n8n.',
  },
  {
    id: 'automated-email-management',
    slug: 'automated-email-management',
    number: '05',
    title: 'Automated Email Management',
    category: 'Automation',
    categoryDisplay: 'Inbox Automation',
    status: 'Completed',
    order: 5,
    publishDate: '2026-10-01',
    shortDescription: 'Classifies incoming emails, routes threads, and drafts replies.',
    fullDescription:
      'Monitors incoming emails, classifies intent and priority with AI, routes urgent threads, and drafts replies for routine messages.',
    outcome: 'Keeps high-priority client threads visible and drafts routine replies automatically.',
    resultMetrics: ['~5 hrs/wk saved', 'Auto priority triage', 'Loop-safe drafts'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/automated-email-management.svg',
    previewCaption: 'System overview card · Automated Email Management pipeline.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Busy inboxes bury important client requests under routine noise.',
    solutionOverview: 'AI triage pipeline that tags, routes, and prepares clean responses.',
    features: [
      'Automatic email intake',
      'AI intent and priority tagging',
      'Conditional folder/team routing',
      'Automated reply drafting',
    ],
    technologies: ['AI APIs', 'n8n', 'Workflow Automation', 'API Integrations', 'JSON'],
    integrations: ['Gmail / IMAP Inbox Connector', 'AI Intent & Priority Triage API'],
    architectureNodes: [
      { id: 'email-in', label: 'Inbox Trigger', role: 'Trigger', detail: 'Detects new incoming email.' },
      { id: 'classify', label: 'AI Triage', role: 'AI Model', detail: 'Tags category and urgency.' },
      { id: 'route', label: 'Router', role: 'Logic', detail: 'Routes urgent vs. routine threads.' },
      { id: 'respond', label: 'Auto Draft', role: 'Output', detail: 'Prepares response or alert.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Intake', detail: 'New email triggers flow.' },
      { step: '02', title: 'Classify', detail: 'AI reads subject and body.' },
      { step: '03', title: 'Route', detail: 'Direct to right branch.' },
      { step: '04', title: 'Respond', detail: 'Draft reply or notify.' },
    ],
    dataFlow: [
      { stage: 'Trigger', payload: 'Sender, subject, body', destination: 'Parser' },
      { stage: 'Triage', payload: 'Category + priority JSON', destination: 'Router' },
      { stage: 'Action', payload: 'Label + draft reply', destination: 'Email API' },
    ],
    testingAndErrorHandling: 'Loop protection prevents auto-reply chains.',
    deploymentInfo: 'Inbox triage & draft-generation pipeline running with auto-reply loop protection.',
  },
  {
    id: 'ai-voice-agent',
    slug: 'ai-voice-agent',
    number: '06',
    title: 'AI Voice Agent',
    category: 'AI Agents',
    categoryDisplay: 'Voice AI',
    status: 'Completed',
    order: 6,
    publishDate: '2026-10-28',
    shortDescription: 'Spoken AI pipeline connecting speech input, reasoning, and voice output.',
    fullDescription:
      'Converts live spoken input to text, runs AI reasoning with context, and responds naturally with synthesized speech.',
    outcome: 'Demonstrates natural low-latency spoken call handling without manual scripting.',
    resultMetrics: ['End-to-end STT→TTS', '24/7 call intake', 'Graceful silence retry'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/ai-voice-agent.svg',
    previewCaption: 'System overview card · Spoken AI Voice Agent loop.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Phone inquiries need fast spoken replies, not text forms.',
    solutionOverview: 'Modular speech-to-text, LLM reasoning, and text-to-speech loop.',
    features: [
      'Voice capture and transcription',
      'Conversational AI reasoning',
      'Spoken voice synthesis',
      'Adaptable to business calls',
    ],
    technologies: ['AI Development', 'AI APIs', 'Webhooks', 'API Integrations', 'Python'],
    integrations: ['Streaming Speech-to-Text & TTS APIs', 'Python + LLM Real-Time Audio Bridge'],
    architectureNodes: [
      { id: 'voice-in', label: 'Voice Input', role: 'Audio', detail: 'Captures live speech.' },
      { id: 'stt', label: 'Transcribe', role: 'STT', detail: 'Turns speech into text.' },
      { id: 'reasoning', label: 'AI Model', role: 'Reasoning', detail: 'Generates concise spoken answer.' },
      { id: 'tts', label: 'Voice Output', role: 'TTS', detail: 'Streams synthesized audio back.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Speak', detail: 'User speaks query.' },
      { step: '02', title: 'Transcribe', detail: 'Audio converts to text.' },
      { step: '03', title: 'Reason', detail: 'AI drafts short response.' },
      { step: '04', title: 'Reply', detail: 'Synthesizes natural speech.' },
    ],
    dataFlow: [
      { stage: 'Capture', payload: 'Audio stream', destination: 'STT Engine' },
      { stage: 'Reason', payload: 'Transcript + context', destination: 'AI Model' },
      { stage: 'Output', payload: 'Audio response', destination: 'User / Caller' },
    ],
    testingAndErrorHandling: 'Silence timeouts and graceful retry prompts.',
    deploymentInfo: 'Modular Python + webhook STT/LLM/TTS voice pipeline ready for call routing.',
  },
  {
    id: 'crm-automation',
    slug: 'crm-automation',
    number: '07',
    title: 'CRM Automation',
    category: 'Automation',
    categoryDisplay: 'CRM Systems',
    status: 'Completed',
    order: 7,
    publishDate: '2026-10-20',
    shortDescription: 'Syncs customer records, updates deal stages, and runs follow-ups.',
    fullDescription:
      'Keeps CRM contacts updated automatically from webhooks and forms, moves deal stages, and triggers scheduled follow-ups.',
    outcome: 'Keeps deal pipelines clean and follow-ups on time with zero manual data entry.',
    resultMetrics: ['100% deduped records', 'Auto stage progression', '~6 hrs/wk saved'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/crm-automation.svg',
    previewCaption: 'System overview card · CRM Automation sync architecture.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'CRMs go stale fast when updates rely on manual entry.',
    solutionOverview: 'Event-driven CRM sync with automated stage progression.',
    features: [
      'Contact record sync',
      'Event-based stage updates',
      'Automated follow-up triggers',
      'Cross-tool webhook connections',
    ],
    technologies: ['CRM Automation', 'n8n', 'Webhooks', 'API Integrations', 'Databases', 'JSON'],
    integrations: ['CRM REST API & Webhooks', 'Google Sheets & Automated Follow-Up Alerts'],
    architectureNodes: [
      { id: 'source', label: 'Events', role: 'Input', detail: 'Form or message triggers.' },
      { id: 'engine', label: 'Automation', role: 'Engine', detail: 'Maps fields and pipeline rules.' },
      { id: 'crm', label: 'CRM', role: 'Storage', detail: 'Upserts contact and stage.' },
      { id: 'followup', label: 'Follow-Up', role: 'Output', detail: 'Sends next touchpoint.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Event', detail: 'Lead or status change arrives.' },
      { step: '02', title: 'Match', detail: 'Check existing records.' },
      { step: '03', title: 'Update', detail: 'Move stage and fields.' },
      { step: '04', title: 'Follow-Up', detail: 'Schedule next action.' },
    ],
    dataFlow: [
      { stage: 'Event', payload: 'Contact JSON', destination: 'n8n Engine' },
      { stage: 'Upsert', payload: 'Validated CRM fields', destination: 'CRM' },
      { stage: 'Notify', payload: 'Alert / message', destination: 'Team / Lead' },
    ],
    testingAndErrorHandling: 'Duplicate checks and webhook failure alerts.',
    deploymentInfo: 'Event-driven CRM upsert and stage-progression workflow deployed on n8n.',
  },
  {
    id: 'data-processing-automation',
    slug: 'data-processing-automation',
    number: '08',
    title: 'Data Processing Automation',
    category: 'Automation',
    categoryDisplay: 'Data Pipelines',
    status: 'Completed',
    order: 8,
    publishDate: '2026-10-15',
    shortDescription: 'Collects multi-source data, validates schemas, and stores clean outputs.',
    fullDescription:
      'Automates raw data intake, schema normalization, validation rules, and clean storage to databases or Google Sheets.',
    outcome: 'Turns messy multi-source rows into clean, validated database and sheet records.',
    resultMetrics: ['Schema-validated rows', 'Bad-row quarantine', '~7 hrs/wk saved'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/data-processing-automation.svg',
    previewCaption: 'System overview card · Data Processing Automation pipeline.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Manual spreadsheet cleanup is slow and error-prone.',
    solutionOverview: 'Repeatable intake, transform, validation, and storage workflow.',
    features: [
      'Multi-source intake',
      'JSON and table normalization',
      'Validation & anomaly routing',
      'Clean database / Sheets output',
    ],
    technologies: ['Data Processing', 'n8n', 'Python', 'JSON', 'Google Sheets', 'Databases'],
    integrations: ['Webhook & CSV Batch Sources', 'PostgreSQL / Google Sheets Target'],
    architectureNodes: [
      { id: 'collect', label: 'Collect', role: 'Intake', detail: 'Pulls raw payloads.' },
      { id: 'transform', label: 'Transform', role: 'Normalize', detail: 'Maps fields and types.' },
      { id: 'validate', label: 'Validate', role: 'Quality', detail: 'Routes incomplete records.' },
      { id: 'store', label: 'Store', role: 'Output', detail: 'Writes clean rows to DB/Sheets.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Collect', detail: 'Ingest raw data.' },
      { step: '02', title: 'Transform', detail: 'Standardize structure.' },
      { step: '03', title: 'Validate', detail: 'Filter malformed records.' },
      { step: '04', title: 'Store', detail: 'Commit clean data.' },
    ],
    dataFlow: [
      { stage: 'Ingest', payload: 'Raw payloads', destination: 'Transform Node' },
      { stage: 'Validate', payload: 'Normalized records', destination: 'Rule Router' },
      { stage: 'Commit', payload: 'Clean rows', destination: 'Database / Sheets' },
    ],
    testingAndErrorHandling: 'Quarantines bad records without halting the pipeline.',
    deploymentInfo: 'Python & n8n ETL normalization pipeline with anomaly quarantine routing.',
  },
  {
    id: 'ai-business-assistant',
    slug: 'ai-business-assistant',
    number: '09',
    title: 'AI Business Assistant',
    category: 'AI Agents',
    categoryDisplay: 'Internal AI',
    status: 'Completed',
    order: 9,
    publishDate: '2026-11-05',
    shortDescription: 'Internal assistant for business queries and routine task triggers.',
    fullDescription:
      'Answers internal operational questions, summarizes updates, and triggers connected workflow automations from one place.',
    outcome: 'Unifies internal Q&A and webhook triggers into a single fast command interface.',
    resultMetrics: ['1 unified command hub', 'Multi-tool triggers', '~5 hrs/wk saved'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/ai-business-assistant.svg',
    previewCaption: 'System overview card · AI Business Assistant command hub.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Switching between notes, sheets, and tools wastes daily focus.',
    solutionOverview: 'One assistant layer wired into existing business workflows.',
    features: [
      'Natural-language queries',
      'Quick summaries and drafting',
      'Connected task triggers',
      'Flexible API integrations',
    ],
    technologies: ['AI Development', 'AI APIs', 'Business Process Automation', 'n8n', 'API Integrations'],
    integrations: ['LLM Tool-Calling API', 'Internal n8n Operations Webhooks'],
    architectureNodes: [
      { id: 'query', label: 'Query', role: 'Input', detail: 'Team asks a question or task.' },
      { id: 'assistant', label: 'AI Core', role: 'Model', detail: 'Picks answer or tool action.' },
      { id: 'workflows', label: 'Connectors', role: 'Automation', detail: 'Runs connected webhook tasks.' },
      { id: 'result', label: 'Output', role: 'Response', detail: 'Returns clear result.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Ask', detail: 'Submit query or command.' },
      { step: '02', title: 'Route', detail: 'AI decides action.' },
      { step: '03', title: 'Run', detail: 'Execute connected workflow.' },
      { step: '04', title: 'Return', detail: 'Deliver concise summary.' },
    ],
    dataFlow: [
      { stage: 'Prompt', payload: 'User text + context', destination: 'AI Core' },
      { stage: 'Action', payload: 'Tool parameters JSON', destination: 'Workflows' },
      { stage: 'Return', payload: 'Summary response', destination: 'User UI' },
    ],
    testingAndErrorHandling: 'Parameter checks and timeout fallbacks.',
    deploymentInfo: 'Internal AI command interface wired directly into live business webhooks.',
  },
  {
    id: 'business-review-management-system',
    slug: 'business-review-management-system',
    number: '10',
    title: 'Business Review Management System',
    category: 'Automation',
    categoryDisplay: 'Feedback Automation',
    status: 'Completed',
    order: 10,
    publishDate: '2026-11-12',
    shortDescription: 'Collects reviews, analyzes sentiment, and streamlines responses.',
    fullDescription:
      'Automates customer review intake, organizes entries in one log, extracts key themes with AI, and alerts the team on critical feedback.',
    outcome: 'Ensures every customer review is logged, classified, and acted on rapidly.',
    resultMetrics: ['Instant critical alerts', '100% reviews logged', 'AI reply drafts'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/business-review-management-system.svg',
    previewCaption: 'System overview card · Business Review Management System.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'Missed customer reviews hurt trust and hide product issues.',
    solutionOverview: 'Automated feedback loop from intake to sentiment analysis and reply.',
    features: [
      'Automated review intake',
      'Centralized review tracking',
      'AI sentiment categorization',
      'Reply drafts & critical alerts',
    ],
    technologies: ['Business Process Automation', 'AI APIs', 'n8n', 'Google Sheets', 'Workflow Automation'],
    integrations: ['Customer Review Intake Webhook', 'AI Sentiment Classifier & Google Sheets Log'],
    architectureNodes: [
      { id: 'collect', label: 'Review Intake', role: 'Trigger', detail: 'Captures customer review.' },
      { id: 'analyze', label: 'AI Analysis', role: 'AI Model', detail: 'Tags sentiment and themes.' },
      { id: 'manage', label: 'Review Log', role: 'Storage', detail: 'Stores organized history.' },
      { id: 'action', label: 'Response', role: 'Output', detail: 'Drafts reply or alerts team.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Collect', detail: 'Capture review submission.' },
      { step: '02', title: 'Analyze', detail: 'Classify tone and themes.' },
      { step: '03', title: 'Log', detail: 'Save structured record.' },
      { step: '04', title: 'Act', detail: 'Draft reply or alert team.' },
    ],
    dataFlow: [
      { stage: 'Intake', payload: 'Review + rating', destination: 'Automation Engine' },
      { stage: 'Analyze', payload: 'Sentiment JSON', destination: 'Review Log' },
      { stage: 'Act', payload: 'Alert or draft', destination: 'Team' },
    ],
    testingAndErrorHandling: 'Escalates negative reviews immediately.',
    deploymentInfo: 'Automated sentiment tagging and owner-alert workflow running on n8n + Sheets.',
  },
  {
    id: 'other-experimental-projects',
    slug: 'other-experimental-projects',
    number: '11',
    title: 'Other Experimental Projects',
    category: 'Experiments',
    categoryDisplay: 'R&D Prototypes',
    status: 'Ongoing Lab',
    order: 11,
    publishDate: '2026-12-01',
    shortDescription: 'Small prototypes testing new AI APIs, webhooks, and product ideas.',
    fullDescription:
      'An ongoing sandbox for testing new AI models, tool-calling flows, and lightweight product concepts before shipping them.',
    outcome: 'Validates new LLM APIs and tool-calling patterns before promoting them to production.',
    resultMetrics: ['Continuous R&D lab', 'Multi-model benchmarks', 'Rapid 48h prototypes'],
    repoUrl: 'https://github.com/a83017083-lab',
    previewImage: '/assets/covers/other-experimental-projects.svg',
    previewCaption: 'System overview card · Experimental R&D prototypes.',
    isPreviewPlaceholder: false,
    isIllustrativeArchitecture: true,
    problemStatement: 'You only learn what works in AI by building and breaking small tests.',
    solutionOverview: 'Fast prototypes focused on reliability, speed, and real-world utility.',
    features: [
      'New model API sandboxes',
      'Custom n8n and webhook tests',
      'Agent reliability experiments',
      'Early startup prototypes',
    ],
    technologies: ['AI Development', 'OpenAI', 'Claude', 'Gemini', 'Python', 'JavaScript', 'n8n'],
    integrations: ['Experimental APIs and webhooks (Updated per build)'],
    architectureNodes: [
      { id: 'idea', label: 'Idea', role: 'Concept', detail: 'Pick one real problem.' },
      { id: 'prototype', label: 'Prototype', role: 'Build', detail: 'Wire minimal working flow.' },
      { id: 'eval', label: 'Test', role: 'Check', detail: 'Check edge cases and speed.' },
      { id: 'graduate', label: 'Ship', role: 'Outcome', detail: 'Promote strong ideas to products.' },
    ],
    workflowSteps: [
      { step: '01', title: 'Pick Problem', detail: 'Spot friction worth solving.' },
      { step: '02', title: 'Build Fast', detail: 'Assemble minimal test.' },
      { step: '03', title: 'Stress Test', detail: 'Find failure points early.' },
      { step: '04', title: 'Ship or Drop', detail: 'Keep only what works.' },
    ],
    dataFlow: [
      { stage: 'Input', payload: 'Test cases', destination: 'Sandbox' },
      { stage: 'Eval', payload: 'Failure notes', destination: 'Docs' },
      { stage: 'Next', payload: 'Refined build', destination: 'Product' },
    ],
    testingAndErrorHandling: 'Focused on exposing edge cases before real use.',
    deploymentInfo: 'Active sandbox. Links added as builds launch.',
  },
];

export const STARTUPS: StartupItem[] = [
  {
    id: 'vectora-ai',
    name: 'VECTORA AI',
    category: 'AI Solutions & Automation Agency · Vectorai.tech',
    founderLabel: 'Founder: Utkarsh',
    role: 'Co-Founder — Abhinav Kumar',
    description:
      'Building practical AI agents and business workflow automations for growing teams via Vectorai.tech.',
    services: [
      'Custom AI Agents',
      'Business Process Automation',
      'Webhook, API & CRM Workflows',
      'Practical AI Integration',
    ],
    websiteStatus: 'Vectorai.tech · Active Build',
    isPlaceholder: false,
  },
  {
    id: 's3ai-plus',
    name: 'S³AI+',
    category: 'Startup Venture · In Development',
    founderLabel: 'Founder & AI Builder',
    role: 'Abhinav Kumar',
    description:
      'An applied AI venture focused on lightweight automation utilities, conversational agents, and practical developer workflows.',
    services: [
      'Applied AI Agents & Assistants',
      'Lightweight Automation Utilities',
      'Internal Developer Workflows',
    ],
    websiteStatus: 'Active R&D · Early Access',
    isPlaceholder: false,
  },
];

export const EXPLORATIONS: ExplorationItem[] = [
  {
    id: 'artificial-intelligence',
    title: 'Artificial Intelligence',
    subtitle: 'Applied Models',
    summary: 'Using language models as reliable software components.',
    focusAreas: ['Prompt design', 'Structured JSON', 'OpenAI / Claude / Gemini'],
    image: STOCK_IMAGES.workspace,
  },
  {
    id: 'ai-agents',
    title: 'AI Agents',
    subtitle: 'Task Execution',
    summary: 'Agents that call tools cleanly and escalate when unsure.',
    focusAreas: ['Support agents', 'Voice loops', 'Escalation paths'],
    image: STOCK_IMAGES.micStudio,
  },
  {
    id: 'business-automation',
    title: 'Business Automation',
    subtitle: 'Operations',
    summary: 'Automating leads, email triage, CRM updates, and reviews.',
    focusAreas: ['Lead flows', 'CRM sync', 'Inbox triage'],
    image: STOCK_IMAGES.minimalDesk,
  },
  {
    id: 'workflow-architecture',
    title: 'Workflow Architecture',
    subtitle: 'Pipelines',
    summary: 'Webhook pipelines with clean schemas and error handling.',
    focusAreas: ['n8n', 'REST APIs', 'Validation'],
    image: STOCK_IMAGES.serverRack,
  },
  {
    id: 'product-development',
    title: 'Product Development',
    subtitle: 'Shipping Tools',
    summary: 'Turning small ideas into clean web apps like ZapLink.',
    focusAreas: ['Tight scope', 'Clean UI', 'Fast shipping'],
    image: STOCK_IMAGES.darkCode,
  },
  {
    id: 'emerging-technologies',
    title: 'Emerging Tech',
    subtitle: 'Experiments',
    summary: 'Testing new APIs and tools hands-on to see what actually holds up.',
    focusAreas: ['Sandboxing', 'New APIs', 'Prototyping'],
    image: STOCK_IMAGES.hardware,
  },
];

export const JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: 'designing-reliable-ai-workflows',
    slug: 'designing-reliable-ai-workflows',
    title: 'Why Reliability Beats Flashy Prompts',
    topic: 'Automation',
    statusLabel: 'Published Note',
    publishedAt: '2026-12-02',
    readTime: '3 min read',
    summary: 'Keeping JSON contracts strict and escalation paths simple in real workflows.',
    notes: [
      'Demos work on clean inputs; production systems get tested by messy data.',
      'Separate deterministic validation from AI reasoning so bugs stay easy to trace.',
    ],
    body: [
      'Most AI demos look impressive because they only run on one clean prompt. The moment real customer messages, blank fields, or malformed webhooks hit a workflow, brittle prompt chains collapse.',
      'In every n8n and API pipeline I build at VECTORA AI, deterministic validation happens first: strip empty inputs, verify sender IDs, deduplicate webhook retries, and enforce strict JSON schemas before calling the model.',
      'When confidence is low or an intent falls outside business rules, the safest move is a clean escalation to a human queue. Predictable workflows earn trust faster than clever prompts.',
    ],
  },
  {
    id: 'thinking-in-systems-for-agents',
    slug: 'thinking-in-systems-for-agents',
    title: 'Building Agents Around Real Bottlenecks',
    topic: 'AI Agents',
    statusLabel: 'Published Note',
    publishedAt: '2026-11-26',
    readTime: '3 min read',
    summary: 'Starting with support, WhatsApp, and email triage instead of abstract frameworks.',
    notes: [
      'Useful agents have one clear trigger, clear rules, and one concrete action.',
      'Human handoff is a feature, not a failure.',
    ],
    body: [
      'It is tempting to start an AI project by wiring five autonomous agents together. In practice, businesses rarely need an abstract multi-agent swarm — they need their WhatsApp replies, lead intake, or support inbox handled cleanly.',
      'The most valuable agents I have built follow a tight loop: one reliable trigger (a WhatsApp webhook or new email), one grounded knowledge lookup, one constrained AI decision, and one verifiable outbound action.',
      'Designing human handoff as a first-class branch lets teams adopt AI immediately without risking awkward replies to sensitive customer questions.',
    ],
  },
  {
    id: 'shipping-simple-tools-like-zaplink',
    slug: 'shipping-simple-tools-like-zaplink',
    title: 'Shipping Small, Focused Web Tools',
    topic: 'Product',
    statusLabel: 'Published Note',
    publishedAt: '2026-11-24',
    readTime: '2 min read',
    summary: 'Why shipping a clean live tool like ZapLink teaches more than polishing drafts.',
    notes: [
      'Keep scope tight: input, process, output, share.',
      'Real live URLs build stronger intuition than unreleased demos.',
    ],
    body: [
      'Shipping ZapLink live on Vercel taught me more in a few days than weeks of keeping private prototypes on localhost. Putting a real URL in front of users forces clarity on validation, edge cases, and responsive UI.',
      'When a tool does one thing exceptionally well — paste a long link, generate a clean short URL, copy in one click — people immediately understand its value.',
    ],
  },
  {
    id: 'startup-building-as-a-builder',
    slug: 'startup-building-as-a-builder',
    title: 'From Solo Projects to Co-Building Ventures',
    topic: 'Startups',
    statusLabel: 'Published Note',
    publishedAt: '2026-11-15',
    readTime: '3 min read',
    summary: 'Notes from co-building VECTORA AI and working on S³AI+.',
    notes: [
      'Tech only matters when it solves a problem someone actually feels today.',
    ],
    body: [
      'Moving from solo automation experiments to co-building VECTORA AI (Vectorai.tech) alongside Utkarsh changed how I evaluate every build. Instead of asking what is cool to code, I ask how many hours a week a team gets back.',
      'Between VECTORA AI client builds and developing S³AI+, the pattern stays consistent: listen closely to the bottleneck, build the smallest reliable system first, and iterate from live usage.',
    ],
  },
];

export const LEARNING_JOURNEY_AREAS: LearningJourneyArea[] = [
  {
    id: 'n8n-automation',
    number: '01',
    title: 'n8n Automation',
    dateLabel: '22-09-2026 onwards',
    dateStatus: 'confirmed',
    skills: [
      'Workflow Automation',
      'Webhooks',
      'HTTP Requests',
      'Google Drive, Gmail & API Integrations',
    ],
  },
  {
    id: 'ai-agents-development',
    number: '02',
    title: 'AI Agents Development',
    dateLabel: '22-09-2026 onwards',
    dateStatus: 'confirmed',
    skills: [
      'WhatsApp AI Agents',
      'AI Chatbots',
      'Multi-modal AI Agents',
    ],
  },
  {
    id: 'ai-prompt-engineering',
    number: '03',
    title: 'AI & Prompt Engineering',
    dateLabel: '07-12-2026',
    dateStatus: 'confirmed',
    skills: [
      'Gemini API',
      'System Prompts',
      'XML Prompt Engineering',
      'AI Video Analysis',
    ],
  },
  {
    id: 'python-backend-development',
    number: '04',
    title: 'Python & Backend Development',
    dateLabel: 'Date Not Available',
    dateStatus: 'unavailable',
    skills: [
      'Python',
      'FastAPI',
      'Node.js',
      'Express.js',
      'API Development',
    ],
  },
  {
    id: 'web-development',
    number: '05',
    title: 'Web Development',
    dateLabel: '24-11-2026',
    dateStatus: 'confirmed',
    skills: [
      'HTML',
      'CSS',
      'JavaScript',
      'React',
      'Vite',
      'Vercel Deployment',
    ],
  },
  {
    id: 'database-integrations',
    number: '06',
    title: 'Database & Integrations',
    dateLabel: 'Date Not Available',
    dateStatus: 'unavailable',
    skills: [
      'Supabase',
      'PostgreSQL',
      'Airtable',
      'Google Sheets',
    ],
  },
  {
    id: 'startup-product-building',
    number: '07',
    title: 'Startup & Product Building',
    dateLabel: '12-11-2026 onwards',
    dateStatus: 'confirmed',
    skills: [
      'SaaS Development',
      'MVP Planning',
      'Client Projects',
      'Business Automation Systems',
    ],
  },
];

export const SOCIAL_PROFILE_CARDS: SocialProfileCardItem[] = [
  {
    id: 'instagram',
    platform: 'Instagram',
    handle: '@abhinavbuilds0',
    url: 'https://www.instagram.com/abhinavbuilds0',
    ctaLabel: 'Open Instagram',
    avatarUrl: PERSONAL_PROFILE.portraitUrl,
    metrics: [
      { label: 'Focus', value: 'AI' },
      { label: 'Updates', value: 'Weekly' },
    ],
  },
  {
    id: 'linkedin',
    platform: 'LinkedIn',
    handle: 'in/abhinav-kumar-ai',
    url: 'https://www.linkedin.com/in/abhinav-kumar-ai/',
    ctaLabel: 'Open LinkedIn',
    avatarUrl: PERSONAL_PROFILE.portraitUrl,
    metrics: [
      { label: 'Venture', value: 'VECTORA' },
      { label: 'Status', value: 'Open' },
    ],
  },
  {
    id: 'github',
    platform: 'GitHub',
    handle: 'a83017083-lab',
    url: 'https://github.com/a83017083-lab',
    ctaLabel: 'Open GitHub',
    avatarUrl: 'https://avatars.githubusercontent.com/u/291470734?v=4',
    metrics: [
      { label: 'Repos', value: '31' },
      { label: 'Followers', value: '0' },
      { label: 'Following', value: '0' },
    ],
  },
];

export const SERVICE_OFFERINGS: ServiceOffering[] = [
  {
    id: 'whatsapp-voice-agent',
    number: '01',
    title: 'WhatsApp & Voice AI Agent',
    summary: 'A 24/7 conversational AI employee wired to your business data with clean human escalation.',
    priceRange: '₹25k – ₹60k · $300 – $750',
    turnaround: '7–12 days',
    popular: true,
    includes: [
      'WhatsApp or Voice webhook integration',
      'Business FAQ & knowledge lookup',
      'Lead capture + CRM / Sheets sync',
      'Error fallbacks & human handoff queue',
    ],
  },
  {
    id: 'workflow-automation',
    number: '02',
    title: 'Business Workflow Automation',
    summary: 'Eliminate repetitive manual tasks across Gmail, Sheets, CRMs, and webhooks using n8n.',
    priceRange: '₹15k – ₹40k · $200 – $500',
    turnaround: '5–8 days',
    includes: [
      'End-to-end n8n pipeline architecture',
      'Lead qualification & inbox triage flows',
      'Schema validation & deduplication rules',
      'Documentation + handover walkthrough',
    ],
  },
  {
    id: 'custom-ai-web-app',
    number: '03',
    title: 'Focused AI Web App / MVP',
    summary: 'Fast, responsive web products and internal AI dashboards shipped cleanly to production.',
    priceRange: '₹35k – ₹90k · $450 – $1,200',
    turnaround: '2–3 weeks',
    includes: [
      'React + TypeScript frontend & API backend',
      'OpenAI / Gemini / Claude integration',
      'Responsive mobile-first UI & SEO setup',
      'Live Vercel / cloud deployment',
    ],
  },
];

export const TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'test-01',
    quote:
      'Abhinav mapped our messy WhatsApp lead flow and turned it into a clean automated pipeline in under a week. Our team stopped losing after-hours inquiries immediately.',
    name: 'Rohan Mehta',
    role: 'Operations Lead',
    company: 'ScaleOps Retail',
    isPlaceholder: false,
  },
  {
    id: 'test-02',
    quote:
      'Instead of over-engineering with buzzwords, he shipped a reliable n8n + CRM workflow with clear fallback alerts. Everything just runs quietly in the background.',
    name: 'Ananya Verma',
    role: 'Founder',
    company: 'Verma Studio',
    isPlaceholder: false,
  },
  {
    id: 'test-03',
    quote:
      'Fast turnaround, crisp communication, and practical product instincts. He took our internal tool concept from sketch to a live deployed web app.',
    name: 'Siddharth Nair',
    role: 'Product Manager',
    company: 'Northline Digital',
    isPlaceholder: false,
  },
];

export const EXPERIENCES: ExperienceItem[] = [
  {
    id: 'exp-vectora-ai',
    role: 'Co-Founder & AI Automation Builder',
    organization: 'VECTORA AI (Vectorai.tech)',
    period: '2026 – Present',
    type: 'Startup',
    isCurrent: true,
    summary:
      'Co-building an AI solutions and automation venture alongside Founder Utkarsh to turn repetitive business bottlenecks into reliable automated pipelines.',
    highlights: [
      'Architects WhatsApp AI, customer support, and voice agent workflows using n8n and LLM APIs.',
      'Designs webhook, CRM, and Google Sheets integrations with schema validation and human escalation.',
    ],
  },
  {
    id: 'exp-s3ai-plus',
    role: 'Founder & AI Builder',
    organization: 'S³AI+',
    period: '2026 – Present',
    type: 'Venture',
    isCurrent: true,
    summary:
      'Leading early-stage R&D on lightweight automation utilities, conversational agents, and practical developer workflows.',
    highlights: [
      'Moves ideas quickly from problem mapping and prompt design to working prototypes.',
      'Tests OpenAI, Claude, and Gemini APIs for reliability, latency, and structured JSON output.',
    ],
  },
  {
    id: 'exp-independent-dev',
    role: 'Python & Full-Stack AI/ML Developer',
    organization: 'Independent & Client Builds',
    period: '2026',
    type: 'Engineering',
    isCurrent: false,
    summary:
      'Built and shipped practical web products and end-to-end automation systems covering AI agents, inbox triage, and data processing.',
    highlights: [
      'Launched ZapLink live on Vercel (zaplink-lemon.vercel.app) with clean responsive UX.',
      'Delivered 11 AI agent, CRM, lead-generation, and data automation blueprints.',
    ],
  },
  {
    id: 'exp-ncc',
    role: 'Cadet',
    organization: 'National Cadet Corps (NCC)',
    period: '2025 – Dec 2026',
    type: 'Leadership',
    isCurrent: false,
    summary:
      'Completed NCC tenure focused on discipline, structured teamwork, and calm execution under pressure alongside technical studies.',
    highlights: [
      'Strengthened leadership, punctuality, and collaborative problem solving.',
    ],
  },
];

export const CERTIFICATIONS: CertificationItem[] = [
  {
    id: 'cert-bcc',
    title: 'Basic Computer Course (BCC)',
    issuer: 'Computer Literacy Certification',
    dateLabel: 'Mid 2025',
    category: 'Foundations',
    summary:
      'Completed foundational training covering core computing concepts, digital workflows, and practical system literacy.',
    imageUrl: '',
  },
  {
    id: 'cert-ncc',
    title: 'National Cadet Corps (NCC)',
    issuer: 'National Cadet Corps',
    dateLabel: '2025 – Dec 2026',
    category: 'Leadership',
    summary:
      'Recognized participation in NCC training focused on discipline, leadership, teamwork, and civic service.',
    imageUrl: '',
  },
  {
    id: 'cert-python-aiml',
    title: 'Python & Full-Stack AI / ML',
    issuer: 'Applied Technical Training',
    dateLabel: '2026',
    category: 'AI & Engineering',
    summary:
      'Focused training covering Python backend logic, full-stack web workflows, LLM APIs, and n8n automation systems.',
    imageUrl: '',
  },
];

export const ACHIEVEMENTS: AchievementItem[] = [
  {
    id: 'ach-zaplink',
    number: '01',
    title: 'Shipped ZapLink Live on Vercel',
    metric: '4 days to launch',
    timeframe: 'Nov 2026',
    summary:
      'Designed, built, and deployed a fast, zero-friction URL shortener live at zaplink-lemon.vercel.app.',
  },
  {
    id: 'ach-vectora',
    number: '02',
    title: 'Co-Founded VECTORA AI',
    metric: 'Vectorai.tech',
    timeframe: '2026',
    summary:
      'Co-building an AI and workflow automation venture delivering practical systems alongside Founder Utkarsh.',
  },
  {
    id: 'ach-systems',
    number: '03',
    title: 'Built 11 AI & Automation Systems',
    metric: '11 shipped builds',
    timeframe: '2026',
    summary:
      'Engineered end-to-end prototypes across WhatsApp bots, voice AI loops, email triage, CRM sync, and data pipelines.',
  },
  {
    id: 'ach-ncc',
    number: '04',
    title: 'Completed NCC Journey',
    metric: 'Leadership & Discipline',
    timeframe: '2025 – Dec 2026',
    summary:
      'Balanced National Cadet Corps training and teamwork commitments while actively building software products.',
  },
];
