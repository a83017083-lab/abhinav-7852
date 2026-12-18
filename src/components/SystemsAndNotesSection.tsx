import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bot,
  ChevronRight,
  Cpu,
  Layers,
  Mic,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import {
  JOURNAL_ENTRIES,
  PROJECTS,
  type JournalEntry,
  type ProjectItem,
} from '../data/portfolio';
import { EASE_SMOOTH, Reveal, RevealLine, SpotlightCard } from './MotionPrimitives';
import { ClientEstimatorSection } from './ClientEstimatorSection';
import type { ClientEstimateBreakdown } from '../utils/clientEstimator';

interface BlueprintStage {
  id: string;
  tag: string;
  label: string;
  detail: string;
  tools: string[];
}

interface SystemBlueprint {
  id: string;
  label: string;
  headline: string;
  summary: string;
  safeguard: string;
  relatedProjectId: string;
  icon: typeof Bot;
  stages: BlueprintStage[];
}

const SYSTEM_BLUEPRINTS: SystemBlueprint[] = [
  {
    id: 'whatsapp-support-agent',
    label: 'WhatsApp & Support AI',
    headline: 'Webhook-driven AI agent with clean human handoff.',
    summary:
      'Captures live WhatsApp or support messages, normalizes payloads, checks business context, and sends grounded replies — escalating complex edge cases straight to a human.',
    safeguard:
      'Strict JSON validation + low-confidence fallback routes edge cases to a human queue instead of guessing.',
    relatedProjectId: 'whatsapp-ai-agent',
    icon: Bot,
    stages: [
      {
        id: 'trigger',
        tag: '01 · Trigger',
        label: 'Inbound Webhook',
        detail:
          'Receives incoming WhatsApp or support events in real time and filters out empty or duplicate deliveries.',
        tools: ['Webhooks', 'JSON', 'REST API'],
      },
      {
        id: 'parse',
        tag: '02 · Parse',
        label: 'n8n Router & Context',
        detail:
          'Extracts sender metadata, loads matching business FAQs or recent state, and formats a clean prompt payload.',
        tools: ['n8n', 'JavaScript', 'Databases'],
      },
      {
        id: 'reason',
        tag: '03 · AI Core',
        label: 'LLM Reasoning',
        detail:
          'Classifies intent and urgency using OpenAI, Claude, or Gemini and drafts a concise, grounded response.',
        tools: ['OpenAI', 'Claude', 'Gemini'],
      },
      {
        id: 'dispatch',
        tag: '04 · Output',
        label: 'Reply or Escalate',
        detail:
          'Dispatches the reply back into the conversation or flags high-priority tickets for human review.',
        tools: ['WhatsApp API', 'Escalation Queue'],
      },
    ],
  },
  {
    id: 'lead-crm-pipeline',
    label: 'Lead & CRM Pipeline',
    headline: 'Zero-manual-entry lead qualification and CRM sync.',
    summary:
      'Turns raw form submissions and webhook events into deduplicated, scored CRM and Google Sheets records with automated follow-up triggers.',
    safeguard:
      'Schema validation and deduplication checks quarantine malformed rows without halting downstream follow-ups.',
    relatedProjectId: 'lead-generation-automation',
    icon: Workflow,
    stages: [
      {
        id: 'capture',
        tag: '01 · Intake',
        label: 'Form / Webhook Capture',
        detail:
          'Collects new prospect submissions from landing pages, chat widgets, or business tools immediately.',
        tools: ['Webhooks', 'n8n', 'API Integrations'],
      },
      {
        id: 'clean',
        tag: '02 · Clean',
        label: 'Normalize & Dedupe',
        detail:
          'Standardizes emails, fields, and timestamps while checking existing records to prevent duplicate leads.',
        tools: ['Python', 'JSON', 'Data Processing'],
      },
      {
        id: 'qualify',
        tag: '03 · Score',
        label: 'AI & Rule Qualification',
        detail:
          'Tags inquiry fit, urgency, and service category so high-intent leads surface at the top.',
        tools: ['AI APIs', 'Prompt Logic'],
      },
      {
        id: 'sync',
        tag: '04 · Sync',
        label: 'CRM / Sheets & Follow-Up',
        detail:
          'Upserts clean records to Google Sheets or CRM and triggers timely team alerts or outreach.',
        tools: ['Google Sheets', 'CRM Automation'],
      },
    ],
  },
  {
    id: 'voice-inbox-engine',
    label: 'Voice & Inbox Engine',
    headline: 'Spoken AI loops and automated email triage.',
    summary:
      'Bridges live speech or high-volume inboxes with structured AI classification, priority routing, and natural voice or draft responses.',
    safeguard:
      'Silence timeouts, retry guards, and auto-reply loop protection keep voice and email flows safe in production.',
    relatedProjectId: 'ai-voice-agent',
    icon: Mic,
    stages: [
      {
        id: 'ingest',
        tag: '01 · Capture',
        label: 'Speech / Inbox Event',
        detail:
          'Listens for incoming voice streams or new emails and converts raw content into clean structured text.',
        tools: ['Speech-to-Text', 'Email API', 'Python'],
      },
      {
        id: 'classify',
        tag: '02 · Triage',
        label: 'Intent & Urgency Tagging',
        detail:
          'Identifies customer requests, urgent escalations, and routine threads before taking action.',
        tools: ['AI APIs', 'JSON Schema'],
      },
      {
        id: 'branch',
        tag: '03 · Route',
        label: 'Conditional Branching',
        detail:
          'Routes urgent items to instant notifications while preparing concise responses for standard inquiries.',
        tools: ['n8n', 'Webhooks'],
      },
      {
        id: 'respond',
        tag: '04 · Deliver',
        label: 'Voice / Draft Response',
        detail:
          'Streams synthesized speech back to the caller or saves a clean reply draft ready for dispatch.',
        tools: ['Text-to-Speech', 'Outbound API'],
      },
    ],
  },
];

interface SystemsAndNotesSectionProps {
  onSelectProject: (project: ProjectItem) => void;
  onOpenNote?: (slug: string) => void;
  onApplyEstimate?: (estimate: ClientEstimateBreakdown) => void;
  projects?: ProjectItem[];
  journalEntries?: JournalEntry[];
  showBlueprints?: boolean;
  showFieldNotes?: boolean;
}

export const SystemsAndNotesSection: React.FC<SystemsAndNotesSectionProps> = ({
  onSelectProject,
  onOpenNote,
  onApplyEstimate,
  projects,
  journalEntries,
  showBlueprints = true,
  showFieldNotes = true,
}) => {
  const [activeBlueprintId, setActiveBlueprintId] = useState<string>(SYSTEM_BLUEPRINTS[0].id);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);

  const activeProjects = projects && projects.length > 0 ? projects : PROJECTS;
  const activeNotes = journalEntries && journalEntries.length > 0 ? journalEntries : JOURNAL_ENTRIES;

  const activeBlueprint =
    SYSTEM_BLUEPRINTS.find((bp) => bp.id === activeBlueprintId) ?? SYSTEM_BLUEPRINTS[0];
  const activeStage = activeBlueprint.stages[activeStageIdx] ?? activeBlueprint.stages[0];

  const handleSelectBlueprint = (id: string) => {
    setActiveBlueprintId(id);
    setActiveStageIdx(0);
  };

  const handleOpenRelatedCaseStudy = () => {
    const match = activeProjects.find((p) => p.id === activeBlueprint.relatedProjectId);
    if (match) onSelectProject(match);
  };

  if (!showBlueprints && !showFieldNotes) return null;

  return (
    <div className="mt-20 space-y-20">
      {/* =================================================================
          PART 1: INTERACTIVE SYSTEM ARCHITECTURE BLUEPRINTS ("Under the hood.")
      ================================================================== */}
      {showBlueprints && <div data-testid="system-blueprints">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal y={14}>
            <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
              System Architecture
            </p>
          </Reveal>
          <h3 className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl">
            <RevealLine delay={0.08}>
              Under the <em className="italic text-[var(--accent)]">hood.</em>
            </RevealLine>
          </h3>
          <Reveal delay={0.14} y={14}>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Explore how my AI agents and automation pipelines connect triggers, validation,
              model reasoning, and human fallbacks.
            </p>
          </Reveal>
        </div>

        {/* Blueprint Switcher Tabs */}
        <div className="mt-9 flex justify-center">
          <div
            role="tablist"
            aria-label="System architecture blueprints"
            className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 sm:rounded-full"
          >
            {SYSTEM_BLUEPRINTS.map((bp) => {
              const Icon = bp.icon;
              const isSelected = bp.id === activeBlueprint.id;
              return (
                <button
                  key={bp.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectBlueprint(bp.id)}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'text-[var(--on-sun)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="system-blueprint-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--sun)]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{bp.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Pipeline Blueprint Panel */}
        <Reveal delay={0.1} y={20} className="mt-7">
          <SpotlightCard interactive={false} className="p-6 sm:p-9">
            <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                  Live Pattern · Click any stage to inspect
                </p>
                <h4 className="font-serif-editorial mt-2 text-3xl text-[var(--ink)] sm:text-4xl">
                  {activeBlueprint.headline}
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {activeBlueprint.summary}
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenRelatedCaseStudy}
                className="btn-pill-ghost inline-flex h-10 shrink-0 items-center gap-1.5 self-start px-4 text-xs font-medium whitespace-nowrap md:self-auto"
              >
                <span>Open Case Study</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent)]" />
              </button>
            </div>

            {/* Interactive 4-Node Signal Flow Pipeline */}
            <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeBlueprint.stages.map((stage, idx) => {
                const isSelected = idx === activeStageIdx;
                return (
                  <div key={stage.id} className="relative flex items-stretch">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setActiveStageIdx(idx)}
                      className={`group flex w-full flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-sm'
                          : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[10px] tracking-[0.14em] uppercase ${
                              isSelected ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {stage.tag}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full transition-colors ${
                              isSelected ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                            }`}
                          />
                        </div>
                        <p className="mt-2.5 text-sm font-semibold text-[var(--ink)]">
                          {stage.label}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {stage.tools.map((tool) => (
                          <span
                            key={tool}
                            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)]"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    </button>

                    {idx < activeBlueprint.stages.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none hidden items-center justify-center pl-1 text-[var(--accent)]/70 lg:flex"
                      >
                        <ChevronRight className="h-4 w-4 shrink-0" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Active Stage Inspector + Reliability Safeguard Footer */}
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 lg:col-span-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeBlueprint.id}-${activeStage.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  >
                    <p className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                      <Cpu className="h-3.5 w-3.5" />
                      <span>
                        {activeStage.tag} · {activeStage.label}
                      </span>
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                      {activeStage.detail}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 lg:col-span-5">
                <p className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Production Safeguard</span>
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">
                  {activeBlueprint.safeguard}
                </p>
              </div>
            </div>
          </SpotlightCard>
        </Reveal>
      </div>}

      {/* =================================================================
          PART 2: CLIENT PROJECT SCOPE & COST ESTIMATOR
      ================================================================== */}
      {onApplyEstimate && <ClientEstimatorSection onApplyEstimate={onApplyEstimate} />}

      {/* =================================================================
          PART 3: BUILDER'S FIELD NOTES ("Notes from building.")
      ================================================================== */}
      {showFieldNotes && <div data-testid="builder-notes">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal y={14}>
            <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
              Field Notes
            </p>
          </Reveal>
          <h3 className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl">
            <RevealLine delay={0.08}>
              Notes from <em className="italic text-[var(--accent)]">building.</em>
            </RevealLine>
          </h3>
          <Reveal delay={0.14} y={14}>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Practical lessons collected while shipping live web products, AI agents, and early
              ventures.
            </p>
          </Reveal>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          {activeNotes.map((entry, idx) => (
            <Reveal key={entry.id} delay={idx * 0.07} y={20}>
              <SpotlightCard className="h-full p-6 sm:p-7">
                <article className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.15em] text-[var(--accent)] uppercase">
                        <Layers className="h-3 w-3" />
                        <span>{entry.topic}</span>
                      </span>
                      <span className="font-mono text-[10px] tracking-[0.12em] text-[var(--muted)] uppercase">
                        0{idx + 1}
                      </span>
                    </div>

                    <h4 className="font-serif-editorial mt-3 text-3xl leading-tight text-[var(--ink)]">
                      {entry.title}
                    </h4>

                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">
                      {entry.summary}
                    </p>
                  </div>

                  <ul className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-xs leading-relaxed text-[var(--ink-soft)]">
                    {entry.notes.map((note) => (
                      <li key={note} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                        />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>

                  {onOpenNote && (
                    <div className="mt-4 pt-3 border-t border-[var(--border)]">
                      <a
                        href={`/notes/${entry.slug || entry.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenNote(entry.slug || entry.id);
                        }}
                        className="group inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--accent)] uppercase"
                      >
                        <span>Read full note</span>
                        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </a>
                    </div>
                  )}
                </article>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </div>}
    </div>
  );
};
