export type EstimatorCurrency = 'INR' | 'USD';

export type EstimatorTrackId =
  | 'whatsapp_voice_agent'
  | 'workflow_automation'
  | 'custom_ai_web_app';

export interface EstimatorTrack {
  id: EstimatorTrackId;
  title: string;
  tagline: string;
  baseInr: number;
  baseUsd: number;
  baseDaysMin: number;
  baseDaysMax: number;
  automationEfficiency: number; // fraction of manual hours saved (0..1)
}

export interface EstimatorAddon {
  id: string;
  label: string;
  detail: string;
  priceInr: number;
  priceUsd: number;
  extraDays: number;
}

export interface ClientEstimateInput {
  trackId: EstimatorTrackId;
  addonIds: string[];
  currency: EstimatorCurrency;
  weeklyManualHours: number;
  rushDelivery: boolean;
}

export interface EstimateMilestone {
  label: string;
  percent: number;
  amount: number;
  formattedAmount: string;
}

export interface ClientEstimateBreakdown {
  track: EstimatorTrack;
  selectedAddons: EstimatorAddon[];
  currency: EstimatorCurrency;
  baseCost: number;
  addonsCost: number;
  rushFee: number;
  totalCost: number;
  formattedTotal: string;
  timelineMinDays: number;
  timelineMaxDays: number;
  timelineLabel: string;
  monthlyHoursSaved: number;
  estimatedMonthlyValueSaved: number;
  formattedMonthlyValueSaved: string;
  paybackWeeks: number;
  milestones: EstimateMilestone[];
  briefSummary: string;
}

export const ESTIMATOR_TRACKS: EstimatorTrack[] = [
  {
    id: 'whatsapp_voice_agent',
    title: 'WhatsApp & Voice AI Agent',
    tagline: '24/7 conversational AI wired to your FAQs, bookings, and human handoff.',
    baseInr: 25000,
    baseUsd: 320,
    baseDaysMin: 7,
    baseDaysMax: 12,
    automationEfficiency: 0.78,
  },
  {
    id: 'workflow_automation',
    title: 'Business Workflow Automation',
    tagline: 'Eliminate repetitive manual tasks across Gmail, Sheets, CRMs, and webhooks.',
    baseInr: 15000,
    baseUsd: 200,
    baseDaysMin: 5,
    baseDaysMax: 8,
    automationEfficiency: 0.72,
  },
  {
    id: 'custom_ai_web_app',
    title: 'Focused AI Web App / MVP',
    tagline: 'Responsive React + TypeScript product or internal AI tool shipped live.',
    baseInr: 35000,
    baseUsd: 450,
    baseDaysMin: 12,
    baseDaysMax: 18,
    automationEfficiency: 0.65,
  },
];

export const ESTIMATOR_ADDONS: EstimatorAddon[] = [
  {
    id: 'crm_sheets_sync',
    label: 'CRM & Google Sheets Sync',
    detail: 'Bi-directional lead deduplication, status updates, and instant sheet logging.',
    priceInr: 6000,
    priceUsd: 80,
    extraDays: 2,
  },
  {
    id: 'knowledge_rag',
    label: 'Custom Knowledge Base (FAQ / Docs)',
    detail: 'Grounded answers sourced from your pricing PDFs, catalog, or Notion docs.',
    priceInr: 8000,
    priceUsd: 100,
    extraDays: 2,
  },
  {
    id: 'bilingual_hindi_english',
    label: 'Bilingual (English + Hinglish / Hindi)',
    detail: 'Natural tone detection and instant reply switching for Indian customers.',
    priceInr: 5000,
    priceUsd: 65,
    extraDays: 1,
  },
  {
    id: 'alerts_handoff',
    label: 'Human Escalation & Owner Alerts',
    detail: 'Instant WhatsApp/Email summary when high-intent or edge-case leads arrive.',
    priceInr: 4000,
    priceUsd: 55,
    extraDays: 1,
  },
  {
    id: 'monthly_care',
    label: '30-Day Monitoring & Prompt Tuning',
    detail: 'Post-launch error tracking, prompt refinement, and webhook health checks.',
    priceInr: 7000,
    priceUsd: 90,
    extraDays: 0,
  },
];

export function formatCurrencyAmount(amount: number, currency: EstimatorCurrency): string {
  const rounded = Math.max(0, Math.round(amount));
  if (currency === 'INR') {
    return `₹${rounded.toLocaleString('en-IN')}`;
  }
  return `$${rounded.toLocaleString('en-US')}`;
}

export function calculateClientEstimate(input: ClientEstimateInput): ClientEstimateBreakdown {
  const track =
    ESTIMATOR_TRACKS.find((t) => t.id === input.trackId) ?? ESTIMATOR_TRACKS[0];

  const uniqueAddonIds = new Set(input.addonIds);
  const selectedAddons = ESTIMATOR_ADDONS.filter((addon) => uniqueAddonIds.has(addon.id));

  const baseCost = input.currency === 'INR' ? track.baseInr : track.baseUsd;
  const addonsCost = selectedAddons.reduce(
    (sum, addon) => sum + (input.currency === 'INR' ? addon.priceInr : addon.priceUsd),
    0
  );

  const subtotal = baseCost + addonsCost;
  const rushFee = input.rushDelivery ? Math.round(subtotal * 0.25) : 0;
  const totalCost = subtotal + rushFee;

  const extraDays = selectedAddons.reduce((sum, addon) => sum + addon.extraDays, 0);
  const rawMinDays = track.baseDaysMin + extraDays;
  const rawMaxDays = track.baseDaysMax + extraDays;

  const timelineMinDays = input.rushDelivery
    ? Math.max(3, Math.ceil(rawMinDays * 0.65))
    : rawMinDays;
  const timelineMaxDays = input.rushDelivery
    ? Math.max(timelineMinDays + 2, Math.ceil(rawMaxDays * 0.65))
    : rawMaxDays;
  const timelineLabel = `${timelineMinDays}–${timelineMaxDays} days`;

  const clampedHours = Math.max(2, Math.min(80, Math.round(input.weeklyManualHours || 10)));
  const monthlyHoursSaved = Math.round(clampedHours * 4.3 * track.automationEfficiency);

  // Conservative team hourly value benchmark (INR 500/hr or USD 20/hr)
  const hourlyBenchmark = input.currency === 'INR' ? 500 : 20;
  const estimatedMonthlyValueSaved = monthlyHoursSaved * hourlyBenchmark;
  const paybackWeeks = Math.max(
    1,
    Math.ceil((totalCost / Math.max(1, estimatedMonthlyValueSaved)) * 4.3)
  );

  const m1 = Math.round(totalCost * 0.4);
  const m2 = Math.round(totalCost * 0.4);
  const m3 = Math.max(0, totalCost - m1 - m2);

  const milestones: EstimateMilestone[] = [
    {
      label: 'Kickoff & Architecture',
      percent: 40,
      amount: m1,
      formattedAmount: formatCurrencyAmount(m1, input.currency),
    },
    {
      label: 'Staging Demo & QA',
      percent: 40,
      amount: m2,
      formattedAmount: formatCurrencyAmount(m2, input.currency),
    },
    {
      label: 'Live Launch & Handover',
      percent: 20,
      amount: m3,
      formattedAmount: formatCurrencyAmount(m3, input.currency),
    },
  ];

  const addonListText =
    selectedAddons.length > 0
      ? selectedAddons.map((a) => a.label).join(', ')
      : 'Core build only';

  const briefSummary = [
    `Track: ${track.title}`,
    `Estimated Investment: ${formatCurrencyAmount(totalCost, input.currency)} (${timelineLabel}${input.rushDelivery ? ', Priority' : ''})`,
    `Included Modules: ${addonListText}`,
    `Current Manual Workload: ~${clampedHours} hrs/week (~${monthlyHoursSaved} hrs/mo saved)`,
    `Milestones: 40% (${milestones[0].formattedAmount}) / 40% (${milestones[1].formattedAmount}) / 20% (${milestones[2].formattedAmount})`,
  ].join('\n');

  return {
    track,
    selectedAddons,
    currency: input.currency,
    baseCost,
    addonsCost,
    rushFee,
    totalCost,
    formattedTotal: formatCurrencyAmount(totalCost, input.currency),
    timelineMinDays,
    timelineMaxDays,
    timelineLabel,
    monthlyHoursSaved,
    estimatedMonthlyValueSaved,
    formattedMonthlyValueSaved: formatCurrencyAmount(estimatedMonthlyValueSaved, input.currency),
    paybackWeeks,
    milestones,
    briefSummary,
  };
}
