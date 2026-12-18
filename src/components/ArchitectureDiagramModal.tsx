import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Cpu,
  Database,
  Maximize2,
  Minus,
  Monitor,
  Plus,
  RotateCcw,
  Webhook,
  Workflow,
  X,
} from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  type ArchitectureNodeCategory,
  type EnrichedArchitectureNode,
  type ViewportState,
  clampPan,
  clampZoom,
  computeArchitectureLayout,
  zoomAroundPoint,
} from '../utils/architectureViewport';
import { EASE_SMOOTH } from './MotionPrimitives';

interface ArchitectureDiagramModalProps {
  project: ProjectItem | null;
  initialNodeId?: string;
  onClose: () => void;
}

const CATEGORY_ICONS: Record<ArchitectureNodeCategory, typeof Cpu> = {
  Frontend: Monitor,
  Webhook: Webhook,
  'AI Model': Cpu,
  Database: Database,
  Automation: Workflow,
  Analytics: BarChart3,
};

export const ArchitectureDiagramModal: React.FC<ArchitectureDiagramModalProps> = ({
  project,
  initialNodeId,
  onClose,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  const layout = useMemo(
    () => computeArchitectureLayout(project?.architectureNodes ?? []),
    [project?.architectureNodes],
  );

  const [viewport, setViewport] = useState<ViewportState>({
    zoom: 1,
    pan: { x: 0, y: 0 },
  });
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 640,
  });
  const [isDragging, setIsDragging] = useState(false);

  const [pinnedNodeId, setPinnedNodeId] = useState<string | null>(
    () => initialNodeId || layout.nodes[0]?.id || null,
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const computeInitialViewport = useCallback((): ViewportState => {
    const el = stageRef.current;
    const vw = el ? el.clientWidth : typeof window !== 'undefined' ? window.innerWidth : 1200;
    const fitZoom =
      vw < layout.width + 64
        ? clampZoom(Math.max(0.5, (vw - 48) / layout.width))
        : 1;
    return {
      zoom: fitZoom,
      pan: { x: 0, y: 0 },
    };
  }, [layout.width]);

  // Reset viewport and selected node when modal opens for a project
  useEffect(() => {
    if (!project) return;
    setPinnedNodeId(initialNodeId || layout.nodes[0]?.id || null);
    setHoveredNodeId(null);

    const measureAndFit = () => {
      if (stageRef.current) {
        setStageSize({
          width: stageRef.current.clientWidth,
          height: stageRef.current.clientHeight,
        });
      }
      setViewport(computeInitialViewport());
    };

    const rafId = window.requestAnimationFrame(measureAndFit);
    window.addEventListener('resize', measureAndFit);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureAndFit);
    };
  }, [project, initialNodeId, layout.nodes, computeInitialViewport]);

  // Capture Escape before ProjectDrawer underneath handles it
  useEffect(() => {
    if (!project) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setViewport((prev) => zoomAroundPoint(prev, prev.zoom + ZOOM_STEP));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setViewport((prev) => zoomAroundPoint(prev, prev.zoom - ZOOM_STEP));
      } else if (e.key === '0') {
        e.preventDefault();
        setViewport(computeInitialViewport());
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [project, onClose, computeInitialViewport]);

  if (!project) return null;

  const activeNodeId = hoveredNodeId ?? pinnedNodeId;
  const activeNode: EnrichedArchitectureNode | null =
    layout.nodes.find((n) => n.id === activeNodeId) ?? null;

  const handleZoomBy = (delta: number) => {
    setViewport((prev) => {
      const zoomed = zoomAroundPoint(prev, prev.zoom + delta);
      return {
        zoom: zoomed.zoom,
        pan: clampPan(zoomed.pan, { width: layout.width, height: layout.height }, stageSize, zoomed.zoom),
      };
    });
  };

  const handleResetView = () => {
    setViewport(computeInitialViewport());
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const focalPoint = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    const center = {
      x: rect.width / 2,
      y: rect.height / 2,
    };
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setViewport((prev) => {
      const zoomed = zoomAroundPoint(prev, prev.zoom + delta, focalPoint, center);
      return {
        zoom: zoomed.zoom,
        pan: clampPan(zoomed.pan, { width: layout.width, height: layout.height }, stageSize, zoomed.zoom),
      };
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-arch-node="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-arch-tooltip="true"]')) return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: viewport.pan.x,
      startPanY: viewport.pan.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setViewport((prev) => ({
      ...prev,
      pan: clampPan(
        { x: drag.startPanX + dx, y: drag.startPanY + dy },
        { width: layout.width, height: layout.height },
        stageSize,
        prev.zoom,
      ),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    dragStateRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(drag.pointerId)) {
      e.currentTarget.releasePointerCapture(drag.pointerId);
    }
    if (moved < 4 && !(e.target as HTMLElement).closest('[data-arch-node="true"]')) {
      setPinnedNodeId(null);
      setHoveredNodeId(null);
    }
  };

  const selectAdjacentNode = (offset: number) => {
    if (layout.nodes.length === 0) return;
    const currentIndex = activeNode ? activeNode.index : 0;
    const nextIndex = (currentIndex + offset + layout.nodes.length) % layout.nodes.length;
    const nextNode = layout.nodes[nextIndex];
    if (nextNode) {
      setPinnedNodeId(nextNode.id);
      setHoveredNodeId(null);
    }
  };

  // Calculate smart anchored tooltip screen coordinates above/below active node
  const tooltipCoords = (() => {
    if (!activeNode) return null;
    const nodeCenterX =
      stageSize.width / 2 +
      viewport.pan.x +
      (activeNode.x + activeNode.width / 2 - layout.width / 2) * viewport.zoom;
    const nodeTopY =
      stageSize.height / 2 +
      viewport.pan.y +
      (activeNode.y - layout.height / 2) * viewport.zoom;
    const nodeBottomY =
      stageSize.height / 2 +
      viewport.pan.y +
      (activeNode.y + activeNode.height - layout.height / 2) * viewport.zoom;

    const cardW = 340;
    const left = Math.max(
      16,
      Math.min(stageSize.width - cardW - 16, nodeCenterX - cardW / 2),
    );
    const placeAbove = nodeBottomY + 190 > stageSize.height && nodeTopY > 200;
    const top = placeAbove
      ? Math.max(16, nodeTopY - 190)
      : Math.min(stageSize.height - 196, Math.max(16, nodeBottomY + 14));

    return { left, top };
  })();

  const modalContent = (
    <motion.div
      key="architecture-fullscreen-modal"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="architecture-modal-title"
      data-testid="architecture-fullscreen-modal"
      className="fixed inset-0 z-[120] flex flex-col bg-[#050507]/96 text-[#F2F4F1] backdrop-blur-md"
    >
      {/* Top Studio Control Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0A0A0D] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-[10px] tracking-[0.16em] text-[#FFE38A] uppercase">
            {project.number} · Architecture Diagram · {layout.nodes.length} Nodes
          </p>
          <h2
            id="architecture-modal-title"
            className="font-serif-editorial truncate text-2xl text-white sm:text-3xl"
          >
            {project.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Zoom Toolbar */}
          <div
            role="group"
            aria-label="Diagram zoom controls"
            className="inline-flex items-center rounded-full border border-white/15 bg-black/60 p-1"
          >
            <button
              type="button"
              onClick={() => handleZoomBy(-ZOOM_STEP)}
              disabled={viewport.zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#D0D3CF] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              data-testid="architecture-zoom-level"
              className="min-w-[52px] text-center font-mono text-[11px] font-medium text-[#FFE38A] tabular-nums"
            >
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => handleZoomBy(ZOOM_STEP)}
              disabled={viewport.zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#D0D3CF] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3.5 text-xs font-medium text-[#D0D3CF] whitespace-nowrap transition-colors hover:border-[#FFE38A]/50 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#FFE38A]" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full-screen architecture view"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-[#FFE38A] hover:bg-[#FFE38A] hover:text-[#1C1D20]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Zoomable & Pannable Spatial Canvas */}
      <div
        ref={stageRef}
        data-testid="architecture-pan-stage"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 overflow-hidden select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Crisp Architectural SVG Dot Grid */}
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <defs>
            <pattern
              id="arch-modal-dots"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1" fill="rgba(242,244,241,0.10)" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#arch-modal-dots)" />
        </svg>

        {/* Transformed Pan + Zoom Diagram Layer */}
        <div
          data-testid="architecture-transform-layer"
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            left: '50%',
            top: '50%',
            transform: `translate3d(calc(-50% + ${viewport.pan.x}px), calc(-50% + ${viewport.pan.y}px), 0) scale(${viewport.zoom})`,
            transformOrigin: 'center center',
          }}
          className="absolute will-change-transform"
        >
          {/* SVG Connectors */}
          <svg
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <defs>
              <marker
                id="arch-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="rgba(242,244,241,0.35)" />
              </marker>
              <marker
                id="arch-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#FFE38A" />
              </marker>
            </defs>

            {layout.edges.map((edge) => {
              const isConnected =
                activeNodeId !== null &&
                (edge.fromId === activeNodeId || edge.toId === activeNodeId);

              return (
                <g key={edge.id}>
                  <path
                    d={edge.path}
                    fill="none"
                    stroke={isConnected ? '#FFE38A' : 'rgba(242,244,241,0.24)'}
                    strokeWidth={isConnected ? 2.4 : 1.6}
                    markerEnd={isConnected ? 'url(#arch-arrow-active)' : 'url(#arch-arrow)'}
                  />
                  {isConnected && !prefersReducedMotion && (
                    <path
                      d={edge.path}
                      fill="none"
                      stroke="#FFF4CC"
                      strokeWidth="2.6"
                      className="animate-signal-dash"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Interactive Architecture Nodes */}
          {layout.nodes.map((node) => {
            const Icon = CATEGORY_ICONS[node.category] ?? Cpu;
            const isSelected = activeNode?.id === node.id;

            return (
              <button
                key={node.id}
                type="button"
                data-arch-node="true"
                data-testid={`arch-modal-node-${node.id}`}
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onFocus={() => setHoveredNodeId(node.id)}
                onBlur={() => setHoveredNodeId(null)}
                onClick={() => setPinnedNodeId(node.id)}
                style={{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: `${node.width}px`,
                  height: `${node.height}px`,
                }}
                className={`absolute flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 focus:outline-none ${
                  isSelected
                    ? 'border-[#FFE38A] bg-[#17150F] shadow-[0_0_0_1px_rgba(255,227,138,0.45),0_18px_36px_-14px_rgba(0,0,0,0.85)]'
                    : 'border-white/15 bg-[#0E0E12] hover:border-[#FFE38A]/60 hover:bg-[#141418]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                      isSelected
                        ? 'border-[#FFE38A]/50 bg-[#FFE38A]/15 text-[#FFE38A]'
                        : 'border-white/12 bg-black/50 text-[#D0D3CF]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.14em] text-[#A1A1AA] uppercase">
                    0{node.index + 1} · {node.category}
                  </span>
                </div>

                <div>
                  <p className="truncate text-sm font-semibold text-white">{node.label}</p>
                  <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#FFE38A]/85">
                    {node.role}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detailed Floating Node Tooltip (Desktop/Tablet anchored near node; Mobile bottom sheet) */}
        {activeNode && (
          <div
            role="tooltip"
            aria-live="polite"
            data-arch-tooltip="true"
            data-testid="architecture-node-tooltip"
            style={
              tooltipCoords && stageSize.width >= 640
                ? { left: `${tooltipCoords.left}px`, top: `${tooltipCoords.top}px` }
                : undefined
            }
            className="pointer-events-auto absolute inset-x-4 bottom-4 z-20 rounded-2xl border border-[#FFE38A]/40 bg-[#0D0D11]/95 p-4 text-left shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:w-[340px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] tracking-[0.14em] text-[#FFE38A] uppercase">
                  Node 0{activeNode.index + 1} of 0{layout.nodes.length} · {activeNode.category}
                </p>
                <h3 className="mt-1 text-base font-semibold text-white">{activeNode.label}</h3>
                <p className="font-mono text-[11px] text-[#A1A1AA]">{activeNode.role}</p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectAdjacentNode(-1)}
                  aria-label="Previous architecture node"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-[#D0D3CF] transition-colors hover:border-[#FFE38A] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => selectAdjacentNode(1)}
                  aria-label="Next architecture node"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-[#D0D3CF] transition-colors hover:border-[#FFE38A] hover:text-white"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#D0D3CF]">{activeNode.detail}</p>

            {(activeNode.previousNodeLabel || activeNode.nextNodeLabel) && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2.5 font-mono text-[10px] text-[#A1A1AA]">
                {activeNode.previousNodeLabel && (
                  <span>In: {activeNode.previousNodeLabel}</span>
                )}
                {activeNode.nextNodeLabel && <span>Out: {activeNode.nextNodeLabel}</span>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Node Quick-Select & Interaction Hint Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0A0A0D] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Jump to architecture node">
          {layout.nodes.map((node) => {
            const active = activeNode?.id === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setPinnedNodeId(node.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#FFE38A] bg-[#FFE38A] text-[#1C1D20] font-medium'
                    : 'border-white/15 text-[#A1A1AA] hover:border-white/35 hover:text-white'
                }`}
              >
                <span>0{node.index + 1}</span>
                <span>{node.label}</span>
              </button>
            );
          })}
        </div>

        <p className="hidden items-center gap-1.5 font-mono text-[10.5px] text-[#A1A1AA] md:inline-flex">
          <Maximize2 className="h-3 w-3 text-[#FFE38A]" />
          <span>Drag to pan · Scroll or +/- to zoom · Hover or click any node for details</span>
        </p>
      </footer>
    </motion.div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
