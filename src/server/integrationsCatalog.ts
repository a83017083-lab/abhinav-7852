export type IntegrationCategory =
  | 'google_workspace'
  | 'notes_productivity'
  | 'communication'
  | 'developer_tools'
  | 'meetings_scheduling'
  | 'business_payments'
  | 'ai_providers'
  | 'cloud_storage';

export type IntegrationAuthType = 'oauth2' | 'api_key' | 'server_env' | 'webhook' | 'unsupported';

export interface IntegrationCatalogEntry {
  id: string;
  name: string;
  slug: string;
  category: IntegrationCategory;
  secondaryCategories?: IntegrationCategory[];
  description: string;
  authType: IntegrationAuthType;
  capabilities: string[];
  defaultScopes: string[];
  docsUrl: string;
  supportsMultiAccount: boolean;
  isOfficiallySupported: boolean;
  availabilityNote: string;
  envKeys?: {
    clientId?: string;
    clientSecret?: string;
    apiKey?: string;
  };
  credentialFields?: Array<{
    key: string;
    label: string;
    type: 'text' | 'password';
    placeholder: string;
    required: boolean;
  }>;
}

export const INTEGRATION_CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  google_workspace: 'Google Workspace',
  communication: 'Communication Apps',
  notes_productivity: 'Notes & Productivity',
  developer_tools: 'Developer Tools',
  meetings_scheduling: 'Meetings & Scheduling',
  business_payments: 'Business & Payments',
  ai_providers: 'AI Providers',
  cloud_storage: 'Storage & Files',
};

// Strictly deduplicated catalog (Google Drive appears ONCE with cloud_storage secondary category)
export const INTEGRATIONS_CATALOG: IntegrationCatalogEntry[] = [
  // Google Workspace
  {
    id: 'gmail',
    name: 'Gmail',
    slug: 'gmail',
    category: 'google_workspace',
    description: 'Send personalized emails, read authorized threads, search mail, create drafts, and manage labels.',
    authType: 'oauth2',
    capabilities: ['Send Email', 'Read Authorized Emails', 'Search Emails', 'Create Draft', 'Manage Labels'],
    defaultScopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.compose',
    ],
    docsUrl: 'https://developers.google.com/gmail/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Ready for direct Continue with Google login. Accesses authorized mail only with permission.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'google_drive',
    name: 'Google Drive',
    slug: 'google-drive',
    category: 'google_workspace',
    secondaryCategories: ['cloud_storage'],
    description: 'Upload and download files, search documents, create folders, and manage shared workspace files.',
    authType: 'oauth2',
    capabilities: ['Upload Files', 'Download Files', 'Search Files', 'Create Folders', 'Manage Documents'],
    defaultScopes: ['https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/drive.metadata.readonly'],
    docsUrl: 'https://developers.google.com/drive/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Single unified entry shared across Google Workspace and Cloud Storage. Connect via Continue with Google.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar',
    slug: 'google-calendar',
    category: 'google_workspace',
    secondaryCategories: ['meetings_scheduling'],
    description: 'Read calendars, create follow-up reminders, update events, and schedule client discovery calls.',
    authType: 'oauth2',
    capabilities: ['Read Events', 'Create Events', 'Update Events', 'Schedule Meetings'],
    defaultScopes: ['https://www.googleapis.com/auth/calendar.events'],
    docsUrl: 'https://developers.google.com/calendar/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Ready for direct Continue with Google login to read and manage calendar events with permission.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'google_contacts',
    name: 'Google Contacts',
    slug: 'google-contacts',
    category: 'google_workspace',
    description: 'Sync authorized contacts between Google People API and your CRM contact directory.',
    authType: 'oauth2',
    capabilities: ['Read Contacts', 'Search Contacts', 'Create Contact'],
    defaultScopes: ['https://www.googleapis.com/auth/contacts.readonly'],
    docsUrl: 'https://developers.google.com/people',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Ready for direct Continue with Google login to read authorized contacts with permission.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'google_sheets',
    name: 'Google Sheets',
    slug: 'google-sheets',
    category: 'google_workspace',
    description: 'Read rows, append captured leads, and update spreadsheet trackers in real time.',
    authType: 'oauth2',
    capabilities: ['Read Rows', 'Add Rows', 'Update Rows'],
    defaultScopes: ['https://www.googleapis.com/auth/spreadsheets'],
    docsUrl: 'https://developers.google.com/sheets/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Ready for direct Continue with Google login to read and update Sheets with permission.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'google_docs',
    name: 'Google Docs',
    slug: 'google-docs',
    category: 'google_workspace',
    description: 'Generate proposals, meeting briefs, and client onboarding documents programmatically.',
    authType: 'oauth2',
    capabilities: ['Create Documents', 'Read Documents', 'Update Content'],
    defaultScopes: ['https://www.googleapis.com/auth/documents'],
    docsUrl: 'https://developers.google.com/docs/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Ready for direct Continue with Google login to read and manage Docs with permission.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },

  // Notes & Productivity
  {
    id: 'notion',
    name: 'Notion',
    slug: 'notion',
    category: 'notes_productivity',
    description: 'Create client wiki pages, read authorized databases, and update project tracking entries.',
    authType: 'oauth2',
    capabilities: ['Create Pages', 'Read Authorized Pages', 'Update Pages', 'Manage Database Entries'],
    defaultScopes: ['read_content', 'insert_content', 'update_content'],
    docsUrl: 'https://developers.notion.com',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Notion OAuth 2.0 or an Internal Integration Secret token.',
    envKeys: { clientId: 'NOTION_CLIENT_ID', clientSecret: 'NOTION_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Internal Integration Secret', type: 'password', placeholder: 'ntn_...', required: true },
      { key: 'defaultDatabaseId', label: 'Default Database ID (optional)', type: 'text', placeholder: '32-char UUID', required: false },
    ],
  },
  {
    id: 'google_keep',
    name: 'Google Keep',
    slug: 'google-keep',
    category: 'notes_productivity',
    description: 'Official Google Keep API is restricted to Enterprise Workspace domain-wide delegation accounts only.',
    authType: 'unsupported',
    capabilities: ['Enterprise Workspace Only'],
    defaultScopes: [],
    docsUrl: 'https://developers.google.com/keep/api',
    supportsMultiAccount: false,
    isOfficiallySupported: false,
    availabilityNote:
      'Personal Gmail accounts are not officially supported by the Google Keep API. Requires a Google Workspace Enterprise admin account with service-account delegation.',
  },
  {
    id: 'todoist',
    name: 'Todoist',
    slug: 'todoist',
    category: 'notes_productivity',
    description: 'Mirror CRM follow-up tasks and project milestones into personal or team Todoist boards.',
    authType: 'api_key',
    capabilities: ['List Tasks', 'Create Task', 'Complete Task', 'List Projects'],
    defaultScopes: ['data:read_write'],
    docsUrl: 'https://developer.todoist.com/rest/v2',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Connect with a Todoist personal API token (encrypted at rest).',
    credentialFields: [
      { key: 'apiKey', label: 'Todoist API Token', type: 'password', placeholder: 'API token from Settings → Integrations', required: true },
    ],
  },
  {
    id: 'airtable',
    name: 'Airtable',
    slug: 'airtable',
    category: 'notes_productivity',
    description: 'Sync CRM leads, client directories, and project databases with Airtable bases.',
    authType: 'oauth2',
    capabilities: ['List Bases', 'Read Records', 'Create Record', 'Update Record'],
    defaultScopes: ['data.records:read', 'data.records:write', 'schema.bases:read'],
    docsUrl: 'https://airtable.com/create/tokens',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Airtable OAuth 2.0 or a Personal Access Token (pat...).',
    envKeys: { clientId: 'AIRTABLE_CLIENT_ID', clientSecret: 'AIRTABLE_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Personal Access Token', type: 'password', placeholder: 'pat...', required: true },
    ],
  },
  {
    id: 'trello',
    name: 'Trello',
    slug: 'trello',
    category: 'notes_productivity',
    description: 'Create client delivery cards, inspect boards, and track sprint columns in Trello.',
    authType: 'api_key',
    capabilities: ['List Boards', 'List Cards', 'Create Card', 'Move Card'],
    defaultScopes: ['read', 'write'],
    docsUrl: 'https://developer.atlassian.com/cloud/trello/guides/rest-api/api-introduction/',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Enter your Trello API Key and Token (encrypted at rest).',
    credentialFields: [
      { key: 'keyId', label: 'Trello API Key', type: 'text', placeholder: '32-char API key', required: true },
      { key: 'apiKey', label: 'Trello Token', type: 'password', placeholder: 'ATTA...', required: true },
    ],
  },
  {
    id: 'asana',
    name: 'Asana',
    slug: 'asana',
    category: 'notes_productivity',
    description: 'Mirror client tasks, milestones, and follow-ups inside Asana workspaces and projects.',
    authType: 'oauth2',
    capabilities: ['List Workspaces', 'List Projects', 'Create Task', 'Update Task'],
    defaultScopes: ['default'],
    docsUrl: 'https://app.asana.com/0/my-apps',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Asana OAuth 2.0 or a Personal Access Token.',
    envKeys: { clientId: 'ASANA_CLIENT_ID', clientSecret: 'ASANA_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Personal Access Token', type: 'password', placeholder: '2/...', required: true },
    ],
  },
  {
    id: 'clickup',
    name: 'ClickUp',
    slug: 'clickup',
    category: 'notes_productivity',
    description: 'Connect ClickUp workspaces, lists, and delivery tasks with CRM projects.',
    authType: 'api_key',
    capabilities: ['List Workspaces', 'List Tasks', 'Create Task', 'Update Status'],
    defaultScopes: ['tasks:read_write'],
    docsUrl: 'https://clickup.com/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Enter a ClickUp Personal API Token from Settings → Apps.',
    credentialFields: [
      { key: 'apiKey', label: 'ClickUp API Token', type: 'password', placeholder: 'pk_...', required: true },
    ],
  },

  // Communication Apps
  {
    id: 'whatsapp_business',
    name: 'WhatsApp Business API',
    slug: 'whatsapp-business',
    category: 'communication',
    description: 'Send approved template messages, receive inbound webhook events, and track delivery status.',
    authType: 'api_key',
    capabilities: ['Send Approved Messages', 'Receive Webhook Events', 'Track Message Status'],
    defaultScopes: ['whatsapp_business_messaging'],
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Requires Meta WhatsApp Cloud API System User access token and Phone Number ID.',
    credentialFields: [
      { key: 'accessToken', label: 'Permanent Access Token', type: 'password', placeholder: 'EAAG...', required: true },
      { key: 'phoneNumberId', label: 'Phone Number ID', type: 'text', placeholder: '100000000000000', required: true },
      { key: 'businessAccountId', label: 'WABA ID (optional)', type: 'text', placeholder: 'Business Account ID', required: false },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    slug: 'slack',
    category: 'communication',
    description: 'Post hot lead alerts, execution failures, and daily pipeline digests to Slack channels.',
    authType: 'oauth2',
    capabilities: ['Send Channel Message', 'List Channels', 'Receive Events'],
    defaultScopes: ['chat:write', 'channels:read'],
    docsUrl: 'https://api.slack.com/docs',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Slack OAuth 2.0 or a Bot User OAuth Token (xoxb-...).',
    envKeys: { clientId: 'SLACK_CLIENT_ID', clientSecret: 'SLACK_CLIENT_SECRET' },
    credentialFields: [
      { key: 'botToken', label: 'Bot User OAuth Token', type: 'password', placeholder: 'xoxb-...', required: true },
      { key: 'defaultChannel', label: 'Default Channel ID (optional)', type: 'text', placeholder: 'C0123456789', required: false },
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram',
    slug: 'telegram',
    category: 'communication',
    description: 'Deliver instant lead alerts, approval prompts, and workflow digests via a Telegram Bot.',
    authType: 'api_key',
    capabilities: ['Send Bot Message', 'Verify Bot Info', 'Receive Webhook Updates'],
    defaultScopes: ['bot'],
    docsUrl: 'https://core.telegram.org/bots/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Create a bot via @BotFather and enter its token + target chat ID.',
    credentialFields: [
      { key: 'botToken', label: 'Bot Token', type: 'password', placeholder: '123456:ABC-DEF...', required: true },
      { key: 'defaultChatId', label: 'Default Chat ID', type: 'text', placeholder: 'Numeric chat ID', required: false },
    ],
  },
  {
    id: 'discord',
    name: 'Discord',
    slug: 'discord',
    category: 'communication',
    description: 'Send structured notifications and CRM updates to Discord channels via OAuth or webhooks.',
    authType: 'oauth2',
    capabilities: ['Send Webhook Message', 'Send Bot Alert', 'List Guild Channels'],
    defaultScopes: ['identify', 'webhook.incoming'],
    docsUrl: 'https://discord.com/developers/docs',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Discord OAuth 2.0 or a channel webhook URL.',
    envKeys: { clientId: 'DISCORD_CLIENT_ID', clientSecret: 'DISCORD_CLIENT_SECRET' },
    credentialFields: [
      { key: 'webhookUrl', label: 'Channel Webhook URL', type: 'password', placeholder: 'https://discord.com/api/webhooks/...', required: true },
    ],
  },

  // Developer Tools
  {
    id: 'github',
    name: 'GitHub',
    slug: 'github',
    category: 'developer_tools',
    description: 'List repositories, read files, create issues, and track client engineering deliverables.',
    authType: 'oauth2',
    capabilities: ['List Repositories', 'Read Files', 'Create Issues', 'Access Authorized Repository Data'],
    defaultScopes: ['read:user', 'repo'],
    docsUrl: 'https://docs.github.com/en/rest',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports GitHub OAuth 2.0 or a fine-grained Personal Access Token.',
    envKeys: { clientId: 'GITHUB_CLIENT_ID', clientSecret: 'GITHUB_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Personal Access Token', type: 'password', placeholder: 'ghp_... or github_pat_...', required: true },
    ],
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    slug: 'gitlab',
    category: 'developer_tools',
    description: 'Connect GitLab repositories, issues, and CI/CD status to CRM delivery projects.',
    authType: 'oauth2',
    capabilities: ['List Projects', 'Create Issues', 'Read Repository Files'],
    defaultScopes: ['read_api', 'api'],
    docsUrl: 'https://docs.gitlab.com/ee/api/rest/',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports GitLab OAuth 2.0 or a Personal Access Token.',
    envKeys: { clientId: 'GITLAB_CLIENT_ID', clientSecret: 'GITLAB_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'GitLab Access Token', type: 'password', placeholder: 'glpat-...', required: true },
      { key: 'baseUrl', label: 'GitLab Base URL', type: 'text', placeholder: 'https://gitlab.com', required: false },
    ],
  },
  {
    id: 'linear',
    name: 'Linear',
    slug: 'linear',
    category: 'developer_tools',
    description: 'Track engineering issues, cycles, and client bug reports directly inside Linear.',
    authType: 'oauth2',
    capabilities: ['List Issues', 'Create Issue', 'List Teams', 'Update Status'],
    defaultScopes: ['read', 'write'],
    docsUrl: 'https://linear.app/settings/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Linear OAuth 2.0 or a Personal API Key (lin_api_...).',
    envKeys: { clientId: 'LINEAR_CLIENT_ID', clientSecret: 'LINEAR_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Linear API Key', type: 'password', placeholder: 'lin_api_...', required: true },
    ],
  },
  {
    id: 'figma',
    name: 'Figma',
    slug: 'figma',
    category: 'developer_tools',
    description: 'Access authorized Figma design files, comments, and team project metadata.',
    authType: 'oauth2',
    capabilities: ['Verify Account', 'List Projects', 'Read File Comments'],
    defaultScopes: ['file_read'],
    docsUrl: 'https://www.figma.com/developers/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Figma OAuth 2.0 or a Personal Access Token (figd_...).',
    envKeys: { clientId: 'FIGMA_CLIENT_ID', clientSecret: 'FIGMA_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Personal Access Token', type: 'password', placeholder: 'figd_...', required: true },
    ],
  },

  // Meetings & Scheduling
  {
    id: 'google_meet',
    name: 'Google Meet',
    slug: 'google-meet',
    category: 'meetings_scheduling',
    description: 'Generate Google Meet links automatically when scheduling client discovery calls via Calendar.',
    authType: 'oauth2',
    capabilities: ['Create Meeting Link', 'Attach to Calendar Event'],
    defaultScopes: ['https://www.googleapis.com/auth/calendar.events'],
    docsUrl: 'https://developers.google.com/meet',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Uses Google Calendar API conferenceData with Google Workspace OAuth.',
    envKeys: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },
  },
  {
    id: 'zoom',
    name: 'Zoom',
    slug: 'zoom',
    category: 'meetings_scheduling',
    description: 'Create Zoom discovery meetings, list upcoming calls, and attach links to CRM deals.',
    authType: 'oauth2',
    capabilities: ['Create Meeting', 'List Meetings', 'Get Meeting Details'],
    defaultScopes: ['meeting:write', 'meeting:read'],
    docsUrl: 'https://developers.zoom.us/docs/api/',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Configure ZOOM_CLIENT_ID & ZOOM_CLIENT_SECRET or a Server-to-Server OAuth token.',
    envKeys: { clientId: 'ZOOM_CLIENT_ID', clientSecret: 'ZOOM_CLIENT_SECRET' },
    credentialFields: [
      { key: 'accessToken', label: 'OAuth Access Token', type: 'password', placeholder: 'Server-to-Server token', required: true },
    ],
  },
  {
    id: 'calendly',
    name: 'Calendly',
    slug: 'calendly',
    category: 'meetings_scheduling',
    description: 'Sync scheduled discovery calls and auto-create CRM leads from Calendly booking webhooks.',
    authType: 'oauth2',
    capabilities: ['List Event Types', 'List Scheduled Events', 'Receive Booking Webhooks'],
    defaultScopes: ['default'],
    docsUrl: 'https://developer.calendly.com',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Calendly OAuth 2.0 or a Personal Access Token.',
    envKeys: { clientId: 'CALENDLY_CLIENT_ID', clientSecret: 'CALENDLY_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Personal Access Token', type: 'password', placeholder: 'eyJ...', required: true },
    ],
  },

  // Business & Payments
  {
    id: 'stripe',
    name: 'Stripe',
    slug: 'stripe',
    category: 'business_payments',
    description: 'Verify payment intents, reconcile invoice status, and track subscription retainers.',
    authType: 'api_key',
    capabilities: ['Verify Payments', 'List Invoices', 'Create Payment Link', 'Receive Payment Webhooks'],
    defaultScopes: ['payments:read'],
    docsUrl: 'https://stripe.com/docs/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Enter a restricted Stripe Secret Key (encrypted at rest). Invoices never auto-mark paid without verification.',
    credentialFields: [
      { key: 'apiKey', label: 'Stripe Secret / Restricted Key', type: 'password', placeholder: 'rk_live_... or sk_test_...', required: true },
      { key: 'webhookSecret', label: 'Webhook Signing Secret (optional)', type: 'password', placeholder: 'whsec_...', required: false },
    ],
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    slug: 'razorpay',
    category: 'business_payments',
    description: 'Create payment links and verify INR client settlements for CRM invoices and retainers.',
    authType: 'api_key',
    capabilities: ['Verify Payments', 'Create Payment Link', 'List Settlements'],
    defaultScopes: ['payments'],
    docsUrl: 'https://razorpay.com/docs/api/',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Requires Razorpay Key ID and Key Secret (encrypted at rest).',
    credentialFields: [
      { key: 'keyId', label: 'Razorpay Key ID', type: 'text', placeholder: 'rzp_live_... or rzp_test_...', required: true },
      { key: 'apiKey', label: 'Razorpay Key Secret', type: 'password', placeholder: 'Key Secret', required: true },
    ],
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    slug: 'hubspot',
    category: 'business_payments',
    description: 'Sync contacts, deals, and company records between HubSpot CRM and your private CRM.',
    authType: 'oauth2',
    capabilities: ['List Contacts', 'Create Contact', 'List Deals', 'Sync Companies'],
    defaultScopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write'],
    docsUrl: 'https://developers.hubspot.com/docs/api/private-apps',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports HubSpot OAuth 2.0 or a Private App Access Token (pat-...).',
    envKeys: { clientId: 'HUBSPOT_CLIENT_ID', clientSecret: 'HUBSPOT_CLIENT_SECRET' },
    credentialFields: [
      { key: 'apiKey', label: 'Private App Token', type: 'password', placeholder: 'pat-na1-...', required: true },
    ],
  },

  // AI Providers
  {
    id: 'google_gemini',
    name: 'Google Gemini',
    slug: 'google-gemini',
    category: 'ai_providers',
    description: 'Primary server-managed LLM powering AI Lead Qualification, AI Agents, and Vectora AI OS.',
    authType: 'server_env',
    capabilities: ['Lead Qualification', 'AI Agents', 'Structured Extraction', 'Proposal Drafting'],
    defaultScopes: ['server_managed'],
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    supportsMultiAccount: false,
    isOfficiallySupported: true,
    availabilityNote: 'Managed automatically via server-side environment secret GEMINI_API_KEY. No browser API key entry required.',
    envKeys: { apiKey: 'GEMINI_API_KEY' },
  },
  {
    id: 'openai',
    name: 'OpenAI',
    slug: 'openai',
    category: 'ai_providers',
    description: 'Optional secondary AI provider for workflow AI nodes and agent model routing.',
    authType: 'api_key',
    capabilities: ['Text Generation', 'Structured JSON', 'Workflow AI Nodes'],
    defaultScopes: ['inference'],
    docsUrl: 'https://platform.openai.com/docs/api-reference',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Optional provider. Connect an OpenAI API key (stored encrypted at rest) to test and route prompts.',
    envKeys: { apiKey: 'OPENAI_API_KEY' },
    credentialFields: [
      { key: 'apiKey', label: 'OpenAI API Key', type: 'password', placeholder: 'sk-...', required: true },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    slug: 'anthropic',
    category: 'ai_providers',
    description: 'Optional Claude provider for long-context drafting, summarization, and workflow AI nodes.',
    authType: 'api_key',
    capabilities: ['Text Generation', 'Long Context Analysis', 'Workflow AI Nodes'],
    defaultScopes: ['inference'],
    docsUrl: 'https://docs.anthropic.com/en/api',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Optional provider. Connect an Anthropic API key (stored encrypted at rest).',
    envKeys: { apiKey: 'ANTHROPIC_API_KEY' },
    credentialFields: [
      { key: 'apiKey', label: 'Anthropic API Key', type: 'password', placeholder: 'sk-ant-...', required: true },
    ],
  },

  // Cloud Storage (Google Drive is intentionally NOT duplicated — matched via secondaryCategories!)
  {
    id: 'dropbox',
    name: 'Dropbox',
    slug: 'dropbox',
    category: 'cloud_storage',
    description: 'Archive client deliverables, contracts, and media backups in Dropbox folders.',
    authType: 'oauth2',
    capabilities: ['Upload Files', 'List Folders', 'Download Files'],
    defaultScopes: ['files.content.write', 'files.metadata.read'],
    docsUrl: 'https://www.dropbox.com/developers/documentation',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Supports Dropbox OAuth 2.0 or a scoped access token.',
    envKeys: { clientId: 'DROPBOX_CLIENT_ID', clientSecret: 'DROPBOX_CLIENT_SECRET' },
    credentialFields: [
      { key: 'accessToken', label: 'Access Token', type: 'password', placeholder: 'sl....', required: true },
    ],
  },
  {
    id: 'onedrive',
    name: 'Microsoft OneDrive',
    slug: 'onedrive',
    category: 'cloud_storage',
    description: 'Access client proposals and files stored in Microsoft OneDrive / SharePoint.',
    authType: 'oauth2',
    capabilities: ['Upload Files', 'Search Files', 'List Folders'],
    defaultScopes: ['Files.ReadWrite', 'offline_access'],
    docsUrl: 'https://learn.microsoft.com/en-us/graph/api/resources/onedrive',
    supportsMultiAccount: true,
    isOfficiallySupported: true,
    availabilityNote: 'Requires Microsoft Entra OAuth app credentials (ONEDRIVE_CLIENT_ID / ONEDRIVE_CLIENT_SECRET).',
    envKeys: { clientId: 'ONEDRIVE_CLIENT_ID', clientSecret: 'ONEDRIVE_CLIENT_SECRET' },
    credentialFields: [
      { key: 'accessToken', label: 'Microsoft Graph Access Token', type: 'password', placeholder: 'eyJ...', required: true },
    ],
  },
];

// ==========================================
// 5 FINAL AUTOMATION CATEGORIES ONLY
// ==========================================
export const AUTOMATION_CATEGORIES = [
  { id: 'lead_generation', label: 'Lead Generation & Client Acquisition', description: 'Capture, normalize, qualify, score, and route inbound leads.' },
  { id: 'client_management', label: 'Client Management', description: 'Onboarding workflows, follow-ups, milestone reminders, and retention.' },
  { id: 'portfolio_content', label: 'Portfolio Content', description: 'Drafts, project showcase syncing, testimonial curation, and CMS updates.' },
  { id: 'communication', label: 'Communication', description: 'Email drafts, WhatsApp/Slack/Telegram alerts, and notification routing.' },
  { id: 'ai_portfolio', label: 'AI-Powered Portfolio', description: 'AI inquiry evaluation, smart summarization, knowledge indexing, and agent triggers.' },
] as const;

export type AutomationCategoryId = (typeof AUTOMATION_CATEGORIES)[number]['id'];

// ==========================================
// MCP TOOL CATALOG (CRM + Connected Apps)
// ==========================================
export interface McpToolSeed {
  name: string;
  displayName: string;
  category: 'crm' | 'automation' | 'integration';
  integrationId: string | null;
  description: string;
  inputSchema: Record<string, unknown>;
  isWriteAction: boolean;
  requiresApproval: boolean;
}

export const MCP_TOOLS_CATALOG: McpToolSeed[] = [
  // Leads
  { name: 'get_leads', displayName: 'Get Leads', category: 'crm', integrationId: null, description: 'List active CRM leads with optional status/priority filter.', inputSchema: { type: 'object', properties: { status: { type: 'string' }, priority: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'get_lead_by_id', displayName: 'Get Lead by ID', category: 'crm', integrationId: null, description: 'Fetch full details and AI qualification for a single lead UUID.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'create_lead', displayName: 'Create Lead', category: 'crm', integrationId: null, description: 'Create a new lead record in PostgreSQL CRM.', inputSchema: { type: 'object', required: ['fullName', 'email'], properties: { fullName: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, companyName: { type: 'string' }, requiredService: { type: 'string' }, budgetRange: { type: 'string' }, projectDescription: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'update_lead', displayName: 'Update Lead', category: 'crm', integrationId: null, description: 'Update status, priority, notes, or tags on an existing lead.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, status: { type: 'string' }, priority: { type: 'string' }, notes: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'search_leads', displayName: 'Search Leads', category: 'crm', integrationId: null, description: 'Search CRM leads by name, email, company, or required service.', inputSchema: { type: 'object', required: ['query'], properties: { query: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },

  // Clients
  { name: 'get_clients', displayName: 'Get Clients', category: 'crm', integrationId: null, description: 'List CRM clients.', inputSchema: { type: 'object', properties: { status: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'get_client_details', displayName: 'Get Client Details', category: 'crm', integrationId: null, description: 'Retrieve a client record and linked project count.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'create_client', displayName: 'Create Client', category: 'crm', integrationId: null, description: 'Create a new client company record.', inputSchema: { type: 'object', required: ['companyName', 'email'], properties: { companyName: { type: 'string' }, contactName: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, status: { type: 'string' } } }, isWriteAction: true, requiresApproval: true },
  { name: 'update_client', displayName: 'Update Client', category: 'crm', integrationId: null, description: 'Update client metadata or status.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, status: { type: 'string' }, notes: { type: 'string' } } }, isWriteAction: true, requiresApproval: true },

  // Tasks
  { name: 'get_tasks', displayName: 'Get Tasks', category: 'crm', integrationId: null, description: 'List tasks filtered by status or priority.', inputSchema: { type: 'object', properties: { status: { type: 'string' }, priority: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'create_task', displayName: 'Create Task', category: 'crm', integrationId: null, description: 'Create a CRM follow-up or delivery task.', inputSchema: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, description: { type: 'string' }, priority: { type: 'string' }, dueDate: { type: 'string' }, leadId: { type: 'string' }, projectId: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'update_task', displayName: 'Update Task', category: 'crm', integrationId: null, description: 'Update task title, status, priority, or description.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, status: { type: 'string' }, priority: { type: 'string' }, title: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'complete_task', displayName: 'Complete Task', category: 'crm', integrationId: null, description: 'Mark a CRM task as completed.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },

  // Projects
  { name: 'get_projects', displayName: 'Get Projects', category: 'crm', integrationId: null, description: 'List CRM delivery projects.', inputSchema: { type: 'object', properties: { status: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'get_project_details', displayName: 'Get Project Details', category: 'crm', integrationId: null, description: 'Retrieve details for a single CRM project.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'update_project_status', displayName: 'Update Project Status', category: 'crm', integrationId: null, description: 'Change the status or progress percentage of a project.', inputSchema: { type: 'object', required: ['id', 'status'], properties: { id: { type: 'string' }, status: { type: 'string' }, progress: { type: 'number' } } }, isWriteAction: true, requiresApproval: true },

  // Automations
  { name: 'list_automations', displayName: 'List Automations', category: 'automation', integrationId: null, description: 'List native automation workflows and their status.', inputSchema: { type: 'object', properties: { category: { type: 'string' }, status: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'get_automation_details', displayName: 'Get Automation Details', category: 'automation', integrationId: null, description: 'Get nodes and connection graph for a workflow.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'run_automation', displayName: 'Run Automation', category: 'automation', integrationId: null, description: 'Queue or execute a native automation workflow.', inputSchema: { type: 'object', required: ['workflowId'], properties: { workflowId: { type: 'string' }, payload: { type: 'object' } } }, isWriteAction: true, requiresApproval: true },
  { name: 'get_execution_status', displayName: 'Get Execution Status', category: 'automation', integrationId: null, description: 'Inspect status and node step results for an execution.', inputSchema: { type: 'object', required: ['executionId'], properties: { executionId: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },

  // Connected Integration Tools (require real connected account before running live)
  { name: 'gmail_search_emails', displayName: 'Gmail: Search Emails', category: 'integration', integrationId: 'gmail', description: 'Search authorized Gmail messages using an authorized Gmail connection.', inputSchema: { type: 'object', required: ['query'], properties: { query: { type: 'string' }, accountId: { type: 'string' }, maxResults: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'gmail_send_email', displayName: 'Gmail: Send Email', category: 'integration', integrationId: 'gmail', description: 'Send an email via an authorized Gmail account (approval recommended).', inputSchema: { type: 'object', required: ['to', 'subject', 'body'], properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' }, accountId: { type: 'string' } } }, isWriteAction: true, requiresApproval: true },
  { name: 'google_drive_search_files', displayName: 'Google Drive: Search Files', category: 'integration', integrationId: 'google_drive', description: 'Search authorized Google Drive files.', inputSchema: { type: 'object', required: ['query'], properties: { query: { type: 'string' }, accountId: { type: 'string' } } }, isWriteAction: false, requiresApproval: false },
  { name: 'google_calendar_create_event', displayName: 'Google Calendar: Create Event', category: 'integration', integrationId: 'google_calendar', description: 'Schedule a follow-up event in Google Calendar.', inputSchema: { type: 'object', required: ['summary', 'startTime', 'endTime'], properties: { summary: { type: 'string' }, startTime: { type: 'string' }, endTime: { type: 'string' }, attendeeEmail: { type: 'string' }, accountId: { type: 'string' } } }, isWriteAction: true, requiresApproval: true },
  { name: 'google_sheets_add_row', displayName: 'Google Sheets: Add Row', category: 'integration', integrationId: 'google_sheets', description: 'Append a row to an authorized Google Spreadsheet.', inputSchema: { type: 'object', required: ['spreadsheetId', 'values'], properties: { spreadsheetId: { type: 'string' }, range: { type: 'string' }, values: { type: 'array', items: { type: 'string' } }, accountId: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'notion_create_page', displayName: 'Notion: Create Page', category: 'integration', integrationId: 'notion', description: 'Create a client/lead page in a connected Notion database.', inputSchema: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, databaseId: { type: 'string' }, content: { type: 'string' }, accountId: { type: 'string' } } }, isWriteAction: true, requiresApproval: false },
  { name: 'github_list_repositories', displayName: 'GitHub: List Repositories', category: 'integration', integrationId: 'github', description: 'List repositories accessible to a connected GitHub account.', inputSchema: { type: 'object', properties: { accountId: { type: 'string' }, limit: { type: 'number' } } }, isWriteAction: false, requiresApproval: false },
];

// ==========================================
// 5 DEFAULT AI AGENTS
// ==========================================
export const DEFAULT_AI_AGENTS = [
  {
    slug: 'lead-qualification-agent',
    name: 'Lead Qualification Agent',
    description: 'Scores inbound portfolio inquiries, classifies Hot/Warm/Cold temperature, and recommends next actions.',
    purpose: 'Analyze incoming leads using project brief, budget, service interest, and company context.',
    model: 'gemini-helium',
    systemInstructions:
      'You are the Lead Qualification Agent for Abhinav Kumar / Vectora AI. Evaluate each lead strictly from the provided fields. Output concise qualification reasoning, lead temperature (hot, warm, cold), numeric score (0-100), and recommended next action. Never invent facts or prices.',
    allowedTools: ['get_lead_by_id', 'search_leads', 'update_lead', 'create_task'],
    knowledgeSources: ['crm_snapshot', 'knowledge_base', 'services'],
    requireApprovalHighImpact: false,
  },
  {
    slug: 'client-support-agent',
    name: 'Client Support Agent',
    description: 'Drafts accurate, polite client responses referencing active projects and knowledge base entries.',
    purpose: 'Support ongoing client questions, milestone inquiries, and issue triage without sending unapproved emails.',
    model: 'gemini-helium',
    systemInstructions:
      'You are the Client Support Agent for Vectora AI. Provide crisp, reassuring, fact-grounded draft replies based on project records and knowledge base docs. Always require human approval before external sending.',
    allowedTools: ['get_clients', 'get_client_details', 'get_projects', 'get_tasks', 'gmail_send_email'],
    knowledgeSources: ['knowledge_base', 'projects', 'clients'],
    requireApprovalHighImpact: true,
  },
  {
    slug: 'portfolio-inquiry-agent',
    name: 'Portfolio Inquiry Agent',
    description: 'Summarizes inbound project requests from the public portfolio and detects required technical stack.',
    purpose: 'Convert messy contact-form briefs into structured engineering scopes and discovery questions.',
    model: 'gemini-helium',
    systemInstructions:
      'You are the Portfolio Inquiry Agent. Summarize the visitor request, identify missing requirements (timeline, budget, existing tools), and propose 3 sharp discovery call questions.',
    allowedTools: ['get_leads', 'search_leads', 'create_lead', 'create_task'],
    knowledgeSources: ['services', 'portfolio', 'knowledge_base'],
    requireApprovalHighImpact: false,
  },
  {
    slug: 'follow-up-assistant',
    name: 'Follow-up Assistant',
    description: 'Prepares tailored follow-up tasks and reminder drafts for warm and hot leads awaiting replies.',
    purpose: 'Prevent leads from going cold by prioritizing overdue follow-ups and drafting concise check-ins.',
    model: 'gemini-helium',
    systemInstructions:
      'You are the Follow-up Assistant. Prioritize leads with recent activity and high impact score. Draft brief, value-first follow-up messages and schedule reminders.',
    allowedTools: ['get_leads', 'get_tasks', 'create_task', 'update_task', 'google_calendar_create_event'],
    knowledgeSources: ['leads', 'tasks', 'communications'],
    requireApprovalHighImpact: true,
  },
  {
    slug: 'business-operations-assistant',
    name: 'Business Operations Assistant',
    description: 'Synthesizes pipeline, delivery, task load, and automation health into executive briefings.',
    purpose: 'Give the Owner clear operational summaries, risk flags, and prioritized daily actions.',
    model: 'gemini-helium',
    systemInstructions:
      'You are the Business Operations Assistant for Abhinav Kumar. Deliver concise executive briefs grounded strictly in CRM database metrics. Flag stale leads, overdue tasks, and failed executions clearly.',
    allowedTools: ['get_leads', 'get_clients', 'get_projects', 'get_tasks', 'list_automations', 'get_execution_status'],
    knowledgeSources: ['crm_snapshot', 'automations', 'knowledge_base'],
    requireApprovalHighImpact: true,
  },
];

// ==========================================
// FIRST FULLY WORKING NATIVE AUTOMATION BLUEPRINT
// ==========================================
export interface WorkflowNodeSeed {
  nodeKey: string;
  nodeType: string;
  category: 'trigger' | 'data' | 'ai' | 'database' | 'communication' | 'integration' | 'control';
  label: string;
  positionX: number;
  positionY: number;
  config: Record<string, unknown>;
}

export interface WorkflowConnectionSeed {
  sourceNodeKey: string;
  targetNodeKey: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface WorkflowTemplateSeed {
  slug: string;
  name: string;
  description: string;
  category: AutomationCategoryId;
  status: 'active' | 'draft';
  isTemplate: boolean;
  isAiPowered: boolean;
  triggerEvent: string;
  tags: string[];
  nodes: WorkflowNodeSeed[];
  connections: WorkflowConnectionSeed[];
}

export const PORTFOLIO_LEAD_CAPTURE_WORKFLOW: WorkflowTemplateSeed = {
  slug: 'portfolio-lead-capture-ai-crm',
  name: 'Portfolio Lead Capture & AI CRM Automation',
  description:
    'End-to-end native pipeline: captures public portfolio inquiry events, validates and normalizes fields, deduplicates active leads, qualifies via Google Gemini, switches by Hot/Warm/Cold temperature, updates the PostgreSQL lead record, creates a non-duplicate follow-up task, and sends an Admin Notification.',
  category: 'lead_generation',
  status: 'active',
  isTemplate: false,
  isAiPowered: true,
  triggerEvent: 'lead.created',
  tags: ['lead-capture', 'ai-qualification', 'primary'],
  nodes: [
    {
      nodeKey: 'trigger_lead',
      nodeType: 'event_trigger',
      category: 'trigger',
      label: 'Portfolio Contact Trigger',
      positionX: 80,
      positionY: 200,
      config: { eventName: 'lead.created', source: 'portfolio_contact' },
    },
    {
      nodeKey: 'normalize_fields',
      nodeType: 'edit_fields',
      category: 'data',
      label: 'Normalize Lead Fields',
      positionX: 340,
      positionY: 200,
      config: {
        mappings: {
          leadId: '{{trigger.leadId}}',
          fullName: '{{trigger.fullName}}',
          email: '{{trigger.email}}',
          phone: '{{trigger.phone}}',
          companyName: '{{trigger.companyName}}',
          requiredService: '{{trigger.requiredService}}',
          budgetRange: '{{trigger.budgetRange}}',
          projectDescription: '{{trigger.projectDescription}}',
        },
      },
    },
    {
      nodeKey: 'validate_required',
      nodeType: 'validate_fields',
      category: 'data',
      label: 'Validate Required Fields',
      positionX: 600,
      positionY: 200,
      config: { required: ['fullName', 'email'] },
    },
    {
      nodeKey: 'check_duplicate',
      nodeType: 'db_dedupe_lead',
      category: 'database',
      label: 'Check Active Duplicate',
      positionX: 860,
      positionY: 200,
      config: { matchField: 'email' },
    },
    {
      nodeKey: 'ai_qualify',
      nodeType: 'ai_lead_qualification',
      category: 'ai',
      label: 'Gemini AI Qualification',
      positionX: 1120,
      positionY: 200,
      config: { model: 'gemini-helium', outputFormat: 'structured_json' },
    },
    {
      nodeKey: 'switch_temperature',
      nodeType: 'switch',
      category: 'control',
      label: 'Switch (Hot / Warm / Cold)',
      positionX: 1380,
      positionY: 200,
      config: {
        field: 'temperature',
        cases: {
          hot: { priority: 'urgent', dueHours: 4 },
          warm: { priority: 'high', dueHours: 24 },
          cold: { priority: 'low', dueHours: 72 },
        },
      },
    },
    {
      nodeKey: 'update_lead',
      nodeType: 'db_update_lead',
      category: 'database',
      label: 'Update CRM Lead Record',
      positionX: 1640,
      positionY: 120,
      config: { saveAiQualification: true, appendNote: true },
    },
    {
      nodeKey: 'create_task',
      nodeType: 'db_create_followup_task',
      category: 'database',
      label: 'Create Follow-up Task',
      positionX: 1640,
      positionY: 280,
      config: { preventDuplicate: true, titleTemplate: 'Follow up with {{fullName}} ({{temperature}} lead)' },
    },
    {
      nodeKey: 'notify_admin',
      nodeType: 'notify_admin',
      category: 'communication',
      label: 'Create Admin Notification',
      positionX: 1900,
      positionY: 200,
      config: { kind: 'lead', titleTemplate: 'Qualified {{temperature}} lead: {{fullName}}' },
    },
  ],
  connections: [
    { sourceNodeKey: 'trigger_lead', targetNodeKey: 'normalize_fields' },
    { sourceNodeKey: 'normalize_fields', targetNodeKey: 'validate_required' },
    { sourceNodeKey: 'validate_required', targetNodeKey: 'check_duplicate', sourceHandle: 'true', label: 'Valid' },
    { sourceNodeKey: 'check_duplicate', targetNodeKey: 'ai_qualify', sourceHandle: 'continue', label: 'Checked' },
    { sourceNodeKey: 'ai_qualify', targetNodeKey: 'switch_temperature' },
    { sourceNodeKey: 'switch_temperature', targetNodeKey: 'update_lead' },
    { sourceNodeKey: 'switch_temperature', targetNodeKey: 'create_task' },
    { sourceNodeKey: 'update_lead', targetNodeKey: 'notify_admin' },
    { sourceNodeKey: 'create_task', targetNodeKey: 'notify_admin' },
  ],
};

// Reusable starter templates spanning ONLY the 5 final categories
export const AUTOMATION_TEMPLATES: WorkflowTemplateSeed[] = [
  PORTFOLIO_LEAD_CAPTURE_WORKFLOW,
  {
    slug: 'tpl-client-onboarding-checklist',
    name: 'Client Onboarding Kickoff',
    description: 'Creates onboarding tasks and internal notification when a client record is created or activated.',
    category: 'client_management',
    status: 'draft',
    isTemplate: true,
    isAiPowered: false,
    triggerEvent: 'client.created',
    tags: ['onboarding', 'template'],
    nodes: [
      { nodeKey: 't1', nodeType: 'event_trigger', category: 'trigger', label: 'Client Created Trigger', positionX: 100, positionY: 180, config: { eventName: 'client.created' } },
      { nodeKey: 't2', nodeType: 'db_create_followup_task', category: 'database', label: 'Create Kickoff Task', positionX: 380, positionY: 180, config: { preventDuplicate: true, titleTemplate: 'Schedule kickoff call with {{companyName}}' } },
      { nodeKey: 't3', nodeType: 'notify_admin', category: 'communication', label: 'Notify Owner', positionX: 660, positionY: 180, config: { kind: 'client', titleTemplate: 'Onboarding started: {{companyName}}' } },
    ],
    connections: [
      { sourceNodeKey: 't1', targetNodeKey: 't2' },
      { sourceNodeKey: 't2', targetNodeKey: 't3' },
    ],
  },
  {
    slug: 'tpl-portfolio-content-draft',
    name: 'Portfolio Case Study Draft Generator',
    description: 'Generates a structured draft case study summary when a project is marked completed.',
    category: 'portfolio_content',
    status: 'draft',
    isTemplate: true,
    isAiPowered: true,
    triggerEvent: 'project.completed',
    tags: ['cms', 'ai', 'template'],
    nodes: [
      { nodeKey: 't1', nodeType: 'event_trigger', category: 'trigger', label: 'Project Completed', positionX: 100, positionY: 180, config: { eventName: 'project.completed' } },
      { nodeKey: 't2', nodeType: 'ai_text_prompt', category: 'ai', label: 'Draft Case Study', positionX: 380, positionY: 180, config: { model: 'gemini-helium', prompt: 'Summarize project {{name}} into Problem, Solution, and Measurable Outcome sections.' } },
      { nodeKey: 't3', nodeType: 'notify_admin', category: 'communication', label: 'Flag Draft Ready', positionX: 660, positionY: 180, config: { kind: 'system', titleTemplate: 'Case study draft ready: {{name}}' } },
    ],
    connections: [
      { sourceNodeKey: 't1', targetNodeKey: 't2' },
      { sourceNodeKey: 't2', targetNodeKey: 't3' },
    ],
  },
  {
    slug: 'tpl-hot-lead-alert-routing',
    name: 'Hot Lead Multi-Channel Alert',
    description: 'Routes high-priority lead notifications to connected communication channels (Slack/Telegram/Email draft).',
    category: 'communication',
    status: 'draft',
    isTemplate: true,
    isAiPowered: false,
    triggerEvent: 'lead.qualified',
    tags: ['alerts', 'template'],
    nodes: [
      { nodeKey: 't1', nodeType: 'event_trigger', category: 'trigger', label: 'Lead Qualified Event', positionX: 100, positionY: 180, config: { eventName: 'lead.qualified' } },
      { nodeKey: 't2', nodeType: 'if_condition', category: 'control', label: 'Is Hot Lead?', positionX: 360, positionY: 180, config: { field: 'temperature', operator: 'equals', value: 'hot' } },
      { nodeKey: 't3', nodeType: 'create_comm_draft', category: 'communication', label: 'Create Outreach Draft', positionX: 620, positionY: 180, config: { channel: 'email', subjectTemplate: 'Re: {{requiredService}} — Quick discovery call' } },
      { nodeKey: 't4', nodeType: 'notify_admin', category: 'communication', label: 'Alert Owner', positionX: 880, positionY: 180, config: { kind: 'lead', titleTemplate: 'HOT Lead alert: {{fullName}}' } },
    ],
    connections: [
      { sourceNodeKey: 't1', targetNodeKey: 't2' },
      { sourceNodeKey: 't2', targetNodeKey: 't3', sourceHandle: 'true', label: 'Yes' },
      { sourceNodeKey: 't3', targetNodeKey: 't4' },
    ],
  },
  {
    slug: 'tpl-ai-inquiry-triage',
    name: 'AI Portfolio Inquiry Triage',
    description: 'Runs AI scope analysis on complex portfolio briefs and prepares discovery call questions.',
    category: 'ai_portfolio',
    status: 'draft',
    isTemplate: true,
    isAiPowered: true,
    triggerEvent: 'inquiry.evaluated',
    tags: ['ai-triage', 'template'],
    nodes: [
      { nodeKey: 't1', nodeType: 'event_trigger', category: 'trigger', label: 'Inquiry Evaluated', positionX: 100, positionY: 180, config: { eventName: 'inquiry.evaluated' } },
      { nodeKey: 't2', nodeType: 'ai_text_prompt', category: 'ai', label: 'Generate Discovery Questions', positionX: 380, positionY: 180, config: { model: 'gemini-helium', prompt: 'List 3 technical discovery questions for: {{projectDescription}}' } },
      { nodeKey: 't3', nodeType: 'notify_admin', category: 'communication', label: 'Save Brief Ready Notice', positionX: 660, positionY: 180, config: { kind: 'lead', titleTemplate: 'AI discovery brief ready: {{fullName}}' } },
    ],
    connections: [
      { sourceNodeKey: 't1', targetNodeKey: 't2' },
      { sourceNodeKey: 't2', targetNodeKey: 't3' },
    ],
  },
];

// Node Palette for Visual Workflow Builder
export const WORKFLOW_NODE_PALETTE = [
  // Triggers
  { nodeType: 'event_trigger', category: 'trigger', label: 'CRM Event Trigger', description: 'Starts on persistent CRM events (lead.created, client.created, etc.)' },
  { nodeType: 'manual_trigger', category: 'trigger', label: 'Manual / Test Trigger', description: 'Run interactively from the Workflow Builder' },
  { nodeType: 'webhook_trigger', category: 'trigger', label: 'Incoming Webhook', description: 'Starts from a signed /api/webhooks/in/:token POST' },
  { nodeType: 'schedule_trigger', category: 'trigger', label: 'Schedule Trigger', description: 'Runs on a recurring interval via DB scheduler' },
  // Data Processing
  { nodeType: 'edit_fields', category: 'data', label: 'Edit / Map Fields', description: 'Normalize or map input keys with {{template}} expressions' },
  { nodeType: 'validate_fields', category: 'data', label: 'Validate Fields', description: 'Ensure required fields are present before continuing' },
  { nodeType: 'set_variables', category: 'data', label: 'Set Variables', description: 'Assign static or dynamic workflow variables' },
  { nodeType: 'filter', category: 'data', label: 'Filter', description: 'Stop branch if condition does not match' },
  { nodeType: 'json_parser', category: 'data', label: 'JSON Parser', description: 'Parse a JSON string into structured fields' },
  { nodeType: 'js_code', category: 'data', label: 'JavaScript Sandbox', description: 'Execute isolated JS code with memory & timeout caps' },
  { nodeType: 'merge', category: 'data', label: 'Merge', description: 'Combine multiple branch payloads' },
  // AI Nodes
  { nodeType: 'ai_lead_qualification', category: 'ai', label: 'AI Lead Qualification', description: 'Qualify lead using server-managed Google Gemini + structured fallback' },
  { nodeType: 'ai_text_prompt', category: 'ai', label: 'AI Prompt Node', description: 'Run a grounded prompt via Gemini / OpenAI / Anthropic' },
  // Database Nodes
  { nodeType: 'db_dedupe_lead', category: 'database', label: 'Check Duplicate Lead', description: 'Query PostgreSQL leads table by email' },
  { nodeType: 'db_update_lead', category: 'database', label: 'Update CRM Lead', description: 'Persist AI score, temperature, priority, tags, and append note' },
  { nodeType: 'db_create_followup_task', category: 'database', label: 'Create Follow-up Task', description: 'Create non-duplicate task in PostgreSQL tasks table' },
  { nodeType: 'db_action', category: 'database', label: 'CRM Database Action', description: 'Parameterized CRUD: task, note, company, follow-up, deal stage, find leads' },
  // Communication Nodes
  { nodeType: 'notify_admin', category: 'communication', label: 'Admin Notification', description: 'Create notification in CRM inbox' },
  { nodeType: 'create_comm_draft', category: 'communication', label: 'Create Message Draft', description: 'Save personalized email/WhatsApp draft in Communication Center' },
  // Integration Nodes
  { nodeType: 'http_request', category: 'integration', label: 'HTTP / REST Request', description: 'SSRF-safe outbound HTTP request with custom headers, body & retry' },
  { nodeType: 'gmail_action', category: 'integration', label: 'Gmail Action', description: 'Search or send Gmail via connected OAuth account' },
  { nodeType: 'calendar_action', category: 'integration', label: 'Google Calendar Event', description: 'Create Calendar events via connected OAuth account' },
  { nodeType: 'github_action', category: 'integration', label: 'GitHub Action', description: 'List repositories via connected GitHub account' },
  { nodeType: 'notion_action', category: 'integration', label: 'Notion Page Action', description: 'Create Notion database page via connected integration' },
  { nodeType: 'connected_app_action', category: 'integration', label: 'Connected App Action', description: 'Run an action via a selected connected account' },
  { nodeType: 'mcp_tool', category: 'integration', label: 'MCP Tool Call', description: 'Invoke an external registered MCP server tool' },
  // Control Flow
  { nodeType: 'if_condition', category: 'control', label: 'IF Condition', description: 'Real true/false branch routing based on field comparison' },
  { nodeType: 'switch', category: 'control', label: 'Switch (Hot/Warm/Cold)', description: 'Route execution branches by discrete value' },
  { nodeType: 'loop', category: 'control', label: 'Loop / For Each', description: 'Iterate over array items (capped at 100 iterations)' },
  { nodeType: 'delay', category: 'control', label: 'Delay / Wait', description: 'Short bounded pause (capped safely)' },
  { nodeType: 'error_handler', category: 'control', label: 'Error Handler', description: 'Capture upstream error context via error branch' },
  { nodeType: 'stop', category: 'control', label: 'Stop Branch', description: 'Gracefully terminate the current path' },
] as const;
