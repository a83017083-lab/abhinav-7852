import React, { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  Maximize2,
  RotateCw,
} from 'lucide-react';
import {
  DEVELOPMENT_ROADMAP_STAGES,
  type ProjectItem,
} from '../data/portfolio';
import { ZapLinkLogo } from './BrandMarks';
import { ArchitectureDiagramModal } from './ArchitectureDiagramModal';

const ZAPLINK_LIVE_URL = 'https://zaplink-lemon.vercel.app/';

const ZAPLINK_FLOW_STEPS = [
  { id: 'input', label: 'Input URL', sample: 'https://example.com/long-article-link' },
  { id: 'process', label: 'Processing', sample: 'Validating link & generating short code' },
  { id: 'short', label: 'Short URL', sample: 'zaplink-lemon.vercel.app/...' },
  { id: 'share', label: 'Share', sample: 'Copy and share anywhere' },
];

interface ZapLinkLiveFrameProps {
  heightClass?: string;
  deferIframe?: boolean;
  pointerEventsDisabled?: boolean;
}

export const ZapLinkLiveFrame: React.FC<ZapLinkLiveFrameProps> = ({
  heightClass = 'h-[360px] sm:h-[420px]',
  deferIframe = false,
  pointerEventsDisabled = false,
}) => {
  const [mode, setMode] = useState<'live' | 'flow'>('live');
  const [reloadKey, setReloadKey] = useState(0);
  const [activeZapStep, setActiveZapStep] = useState(0);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#09090B]">
      {/* Minimal Browser Chrome Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0D0D10] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <ZapLinkLogo size={22} />
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            <span>Live</span>
          </span>
          <span className="truncate font-mono text-[11px] text-[#A1A1AA]">
            zaplink-lemon.vercel.app
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/10 bg-black p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                mode === 'live' ? 'bg-white text-black font-medium' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Live App
            </button>
            <button
              type="button"
              onClick={() => setMode('flow')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                mode === 'flow' ? 'bg-white text-black font-medium' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Flow
            </button>
          </div>

          {mode === 'live' && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              aria-label="Reload live ZapLink preview"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-[#A1A1AA] transition-colors hover:border-white/30 hover:text-white"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          )}

          <a
            href={ZAPLINK_LIVE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open ZapLink in new tab"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2.5 text-[11px] text-white transition-colors hover:border-white/40"
          >
            <span>Open</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Live Embedded App or Compact Flow */}
      {mode === 'live' ? (
        <div className={`relative w-full ${heightClass} bg-[#09090B]`}>
          {deferIframe ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              <ZapLinkLogo size={40} />
              <p className="text-sm font-medium text-white">ZapLink Live Preview</p>
              <p className="text-xs text-[#A1A1AA]">Loading live Vercel app when slide is in view…</p>
            </div>
          ) : (
            <iframe
              key={reloadKey}
              src={ZAPLINK_LIVE_URL}
              title="ZapLink Live Application"
              loading="lazy"
              className={`h-full w-full border-0 bg-[#09090B] ${
                pointerEventsDisabled ? 'pointer-events-none' : ''
              }`}
            />
          )}
        </div>
      ) : (
        <div className={`flex flex-col justify-between p-6 ${heightClass}`}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ZAPLINK_FLOW_STEPS.map((item, idx) => {
              const active = idx === activeZapStep;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveZapStep(idx)}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-white bg-white/10 text-white'
                      : 'border-white/10 bg-black text-[#A1A1AA] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="font-mono text-[11px] text-[#A1A1AA]">0{idx + 1}</span>
                  <span className="mt-1 text-xs font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/10 bg-black p-4">
            <p className="text-[11px] text-[#A1A1AA]">{ZAPLINK_FLOW_STEPS[activeZapStep].label}</p>
            <p className="mt-1.5 font-mono text-xs sm:text-sm text-white truncate">
              {ZAPLINK_FLOW_STEPS[activeZapStep].sample}
            </p>
          </div>

          <p className="text-xs text-[#A1A1AA]">
            Input URL → Processing → Short URL → Share
          </p>
        </div>
      )}
    </div>
  );
};

interface ProjectCardPreviewProps {
  project: ProjectItem;
  compact?: boolean;
}

export const ProjectCardPreview: React.FC<ProjectCardPreviewProps> = ({
  project,
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  if (project.hasDedicatedZapLinkBrand) {
    return <ZapLinkLiveFrame heightClass={compact ? 'h-[300px]' : 'h-[360px] sm:h-[400px]'} />;
  }

  if (project.previewImage && !imgError) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-xl border border-white/10 bg-[#09090B]">
        <img
          src={project.previewImage}
          alt={project.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 to-transparent"
          aria-hidden="true"
        />
      </div>
    );
  }

  const nodes = project.architectureNodes.slice(0, 4);
  return (
    <div className="flex h-full w-full flex-col justify-between rounded-xl border border-white/10 bg-[#09090B] p-5">
      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
        <span className="font-mono">{project.number}</span>
        <span>Workflow</span>
      </div>

      <div className="my-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {nodes.map((node, index) => (
          <div
            key={node.id}
            className="rounded-lg border border-white/10 bg-black px-3 py-2.5 text-left"
          >
            <span className="font-mono text-[10px] text-[#A1A1AA]">0{index + 1}</span>
            <p className="mt-0.5 text-xs font-medium text-white truncate">{node.label}</p>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-[#A1A1AA]">{project.categoryDisplay}</p>
    </div>
  );
};

interface CaseStudyDiagramsProps {
  project: ProjectItem;
  showWorkflowAlongsideArchitecture?: boolean;
}

type DiagramTab = 'architecture' | 'workflow' | 'dataflow' | 'roadmap';

export const CaseStudyDiagrams: React.FC<CaseStudyDiagramsProps> = ({
  project,
  showWorkflowAlongsideArchitecture = false,
}) => {
  const [activeTab, setActiveTab] = useState<DiagramTab>('architecture');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    project.architectureNodes[0]?.id ?? ''
  );
  const [isFullscreenOpen, setIsFullscreenOpen] = useState<boolean>(false);
  const [modalInitialNodeId, setModalInitialNodeId] = useState<string | undefined>(undefined);

  useEffect(() => {
    setSelectedNodeId(project.architectureNodes[0]?.id ?? '');
    setModalInitialNodeId(project.architectureNodes[0]?.id);
    setIsFullscreenOpen(false);
  }, [project.id, project.architectureNodes]);

  const openFullscreenArchitecture = (nodeId?: string) => {
    if (nodeId) {
      setSelectedNodeId(nodeId);
      setModalInitialNodeId(nodeId);
    } else {
      setModalInitialNodeId(selectedNodeId || project.architectureNodes[0]?.id);
    }
    setIsFullscreenOpen(true);
  };

  const selectedNode =
    project.architectureNodes.find((n) => n.id === selectedNodeId) ??
    project.architectureNodes[0];

  const tabs: { id: DiagramTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'architecture', label: 'Architecture', icon: Layers },
    { id: 'workflow', label: 'Workflow', icon: GitBranch },
    { id: 'dataflow', label: 'Data Flow', icon: Database },
    { id: 'roadmap', label: 'Roadmap', icon: Compass },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#09090B] p-1"
          role="tablist"
          aria-label="Project technical views"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-black'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'architecture' && (
          <button
            type="button"
            onClick={() => openFullscreenArchitecture()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#FFE38A]/45 bg-[#FFE38A]/10 px-3.5 text-xs font-medium text-[#FFE38A] whitespace-nowrap transition-colors hover:bg-[#FFE38A] hover:text-[#1C1D20]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Expand Full-Screen</span>
          </button>
        )}
      </div>

      {activeTab === 'architecture' && (
        <div
          data-testid="case-study-architecture-card"
          onClick={() => openFullscreenArchitecture()}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              openFullscreenArchitecture();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label={`Open full-screen interactive architecture diagram for ${project.title}`}
          className="group cursor-pointer rounded-xl border border-white/10 bg-[#09090B] p-5 transition-colors hover:border-[#FFE38A]/45 sm:p-6"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
            <span>Click any node or diagram area to explore full screen</span>
            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#FFE38A] opacity-85 transition-opacity group-hover:opacity-100">
              <Maximize2 className="h-3 w-3" />
              <span>Zoom &amp; Pan</span>
            </span>
          </div>

          <div className="overflow-x-auto pb-2">
            <svg
              viewBox={`0 0 ${Math.max(project.architectureNodes.length * 190, 720)} 140`}
              className="h-[140px] w-full min-w-[620px]"
              role="img"
              aria-label={`${project.title} system architecture`}
            >
              {project.architectureNodes.map((node, index) => {
                const count = project.architectureNodes.length;
                const totalW = Math.max(count * 190, 720);
                const stepW = totalW / count;
                const centerX = stepW * index + stepW / 2;
                const nextCenterX = stepW * (index + 1) + stepW / 2;
                const boxW = 148;
                const boxH = 70;
                const x = centerX - boxW / 2;
                const y = 34;
                const isSelected = selectedNode?.id === node.id;

                return (
                  <g key={node.id}>
                    {index < count - 1 && (
                      <line
                        x1={centerX + boxW / 2}
                        y1={y + boxH / 2}
                        x2={nextCenterX - boxW / 2}
                        y2={y + boxH / 2}
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth="1.5"
                      />
                    )}

                    <g
                      onClick={(e) => {
                        e.stopPropagation();
                        openFullscreenArchitecture(node.id);
                      }}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          openFullscreenArchitecture(node.id);
                        }
                      }}
                      aria-label={`Open ${node.label} in full-screen architecture diagram`}
                    >
                      <rect
                        x={x}
                        y={y}
                        width={boxW}
                        height={boxH}
                        rx="10"
                        fill={isSelected ? '#18181B' : '#000000'}
                        stroke={isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.16)'}
                        strokeWidth={isSelected ? '1.5' : '1'}
                      />
                      <text
                        x={centerX}
                        y={y + 26}
                        textAnchor="middle"
                        fill="#A1A1AA"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.role}
                      </text>
                      <text
                        x={centerX}
                        y={y + 47}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="12.5"
                        fontWeight="500"
                        fontFamily="'Plus Jakarta Sans', 'DM Sans', sans-serif"
                      >
                        {node.label}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedNode && (
            <div className="mt-4 flex flex-col gap-1 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-white">
                {selectedNode.label}{' '}
                <span className="font-mono text-xs text-[#A1A1AA]">· {selectedNode.role}</span>
              </p>
              <p className="max-w-xl text-sm text-[#A1A1AA]">{selectedNode.detail}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'architecture' &&
        showWorkflowAlongsideArchitecture &&
        project.workflowSteps &&
        project.workflowSteps.length > 0 && (
          <div
            data-testid="case-study-workflow-diagram"
            className="rounded-xl border border-white/10 bg-[#09090B] p-5 sm:p-6"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] tracking-wider text-[#FFE38A] uppercase">
                Execution Workflow Pipeline
              </span>
              <span className="font-mono text-[11px] text-[#A1A1AA]">
                {project.workflowSteps.length} sequential stages
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {project.workflowSteps.map((wf, idx) => (
                <div
                  key={wf.step}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-black p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-[#FFE38A] tabular-nums">
                        {wf.step}
                      </span>
                      {idx < project.workflowSteps.length - 1 && (
                        <ArrowRight
                          className="hidden h-3.5 w-3.5 text-white/40 lg:block"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <h4 className="mt-2 text-sm font-medium text-white">{wf.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{wf.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {activeTab === 'workflow' && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[#09090B] p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-6">
          {project.workflowSteps.map((wf, idx) => (
            <div
              key={wf.step}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-black p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[#A1A1AA]">{wf.step}</span>
                  {idx < project.workflowSteps.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 text-white/40 lg:block" aria-hidden="true" />
                  )}
                </div>
                <h4 className="mt-2.5 text-sm font-medium text-white">{wf.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{wf.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'dataflow' && (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#09090B]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead className="border-b border-white/10 bg-black text-xs text-[#A1A1AA]">
                <tr>
                  <th className="px-5 py-3 font-medium">Stage</th>
                  <th className="px-5 py-3 font-medium">Payload</th>
                  <th className="px-5 py-3 font-medium">Destination</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {project.dataFlow.map((row, idx) => (
                  <tr key={row.stage}>
                    <td className="px-5 py-3.5 font-medium text-white">
                      <span className="mr-2 font-mono text-xs text-[#A1A1AA]">0{idx + 1}</span>
                      {row.stage}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-white/80">{row.payload}</td>
                    <td className="px-5 py-3.5 text-[#A1A1AA]">{row.destination}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'roadmap' && (
        <div className="rounded-xl border border-white/10 bg-[#09090B] p-5 sm:p-6">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {DEVELOPMENT_ROADMAP_STAGES.map((stage, index) => (
              <li
                key={stage}
                className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-black px-3.5 py-2.5"
              >
                <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-sm text-white/90">{stage}</span>
                <CheckCircle2 className="ml-auto h-3.5 w-3.5 shrink-0 text-white/35" aria-hidden="true" />
              </li>
            ))}
          </ol>
        </div>
      )}

      <AnimatePresence>
        {isFullscreenOpen && (
          <ArchitectureDiagramModal
            project={project}
            initialNodeId={modalInitialNodeId}
            onClose={() => setIsFullscreenOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
