import type { DiagramNode } from '../data/portfolio';

export type ArchitectureNodeCategory =
  | 'Frontend'
  | 'Webhook'
  | 'AI Model'
  | 'Database'
  | 'Automation'
  | 'Analytics';

export interface PanOffset {
  x: number;
  y: number;
}

export interface ViewportState {
  zoom: number;
  pan: PanOffset;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface EnrichedArchitectureNode extends DiagramNode {
  index: number;
  category: ArchitectureNodeCategory;
  x: number;
  y: number;
  width: number;
  height: number;
  previousNodeLabel: string | null;
  nextNodeLabel: string | null;
}

export interface ArchitectureEdgeLayout {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
}

export interface ArchitectureCanvasLayout {
  width: number;
  height: number;
  nodes: EnrichedArchitectureNode[];
  edges: ArchitectureEdgeLayout[];
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 0.25;

export function clampZoom(zoom: number, min = MIN_ZOOM, max = MAX_ZOOM): number {
  if (!Number.isFinite(zoom)) return 1;
  const clamped = Math.max(min, Math.min(max, zoom));
  return Math.round(clamped * 100) / 100;
}

/**
 * Adjusts pan so the canvas point beneath `focalPoint` stays stationary while
 * changing zoom around the viewport center.
 */
export function zoomAroundPoint(
  current: ViewportState,
  targetZoom: number,
  focalPoint?: Point2D,
  viewportCenter?: Point2D,
): ViewportState {
  const nextZoom = clampZoom(targetZoom);
  if (nextZoom === current.zoom) return current;

  if (!focalPoint || !viewportCenter) {
    const ratio = nextZoom / current.zoom;
    return {
      zoom: nextZoom,
      pan: {
        x: Math.round(current.pan.x * ratio * 10) / 10,
        y: Math.round(current.pan.y * ratio * 10) / 10,
      },
    };
  }

  const offsetX = focalPoint.x - viewportCenter.x;
  const offsetY = focalPoint.y - viewportCenter.y;
  const scaleRatio = nextZoom / current.zoom;

  return {
    zoom: nextZoom,
    pan: {
      x: Math.round((offsetX - (offsetX - current.pan.x) * scaleRatio) * 10) / 10,
      y: Math.round((offsetY - (offsetY - current.pan.y) * scaleRatio) * 10) / 10,
    },
  };
}

/**
 * Keeps the diagram reachable inside the viewport so users cannot drag it completely off screen.
 */
export function clampPan(
  pan: PanOffset,
  canvasSize: Size2D,
  viewportSize: Size2D,
  zoom: number,
): PanOffset {
  const safeZoom = clampZoom(zoom);
  const scaledW = canvasSize.width * safeZoom;
  const scaledH = canvasSize.height * safeZoom;

  const limitX = Math.max(160, scaledW * 0.5 + viewportSize.width * 0.25);
  const limitY = Math.max(140, scaledH * 0.5 + viewportSize.height * 0.25);

  return {
    x: Math.round(Math.max(-limitX, Math.min(limitX, pan.x)) * 10) / 10,
    y: Math.round(Math.max(-limitY, Math.min(limitY, pan.y)) * 10) / 10,
  };
}

export function classifyArchitectureNode(node: DiagramNode): ArchitectureNodeCategory {
  const text = `${node.role} ${node.label} ${node.detail}`.toLowerCase();

  if (/\b(webhook|ingress|trigger|event|hook|intake|inbound|capture)\b/.test(text)) {
    return 'Webhook';
  }
  if (/\b(ai|llm|openai|claude|gemini|model|nlp|intent|reasoning|speech|voice|classification|sentiment|scoring)\b/.test(text)) {
    return 'AI Model';
  }
  if (/\b(db|database|firestore|sql|sheet|sheets|storage|crm|record|store|memory|table|cache|lookup)\b/.test(text)) {
    return 'Database';
  }
  if (/\b(frontend|ui|client|browser|interface|dashboard|react|web app|portal|page|form)\b/.test(text)) {
    return 'Frontend';
  }
  if (/\b(metric|report|analytics|log|audit|alert|monitor)\b/.test(text)) {
    return 'Analytics';
  }
  return 'Automation';
}

export function computeArchitectureLayout(nodes: DiagramNode[]): ArchitectureCanvasLayout {
  const nodeWidth = 224;
  const nodeHeight = 116;
  const horizontalGap = 72;
  const paddingX = 64;
  const centerY = 175;
  const height = 350;

  if (nodes.length === 0) {
    return {
      width: 720,
      height,
      nodes: [],
      edges: [],
    };
  }

  const totalNodesWidth =
    nodes.length * nodeWidth + Math.max(0, nodes.length - 1) * horizontalGap;
  const width = Math.max(760, totalNodesWidth + paddingX * 2);
  const startX = (width - totalNodesWidth) / 2;

  const enrichedNodes: EnrichedArchitectureNode[] = nodes.map((node, index) => {
    const x = Math.round(startX + index * (nodeWidth + horizontalGap));
    // Slight alternating vertical stagger gives the connected pipeline natural visual rhythm
    const verticalOffset = nodes.length >= 3 ? (index % 2 === 0 ? -18 : 18) : 0;
    const y = Math.round(centerY - nodeHeight / 2 + verticalOffset);

    return {
      ...node,
      index,
      category: classifyArchitectureNode(node),
      x,
      y,
      width: nodeWidth,
      height: nodeHeight,
      previousNodeLabel: index > 0 ? nodes[index - 1].label : null,
      nextNodeLabel: index < nodes.length - 1 ? nodes[index + 1].label : null,
    };
  });

  const edges: ArchitectureEdgeLayout[] = [];
  for (let i = 0; i < enrichedNodes.length - 1; i++) {
    const from = enrichedNodes[i];
    const to = enrichedNodes[i + 1];
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;
    const x2 = to.x;
    const y2 = to.y + to.height / 2;
    const midX = Math.round(((x1 + x2) / 2) * 10) / 10;

    edges.push({
      id: `${from.id}->${to.id}`,
      fromId: from.id,
      toId: to.id,
      x1,
      y1,
      x2,
      y2,
      path: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
    });
  }

  return {
    width,
    height,
    nodes: enrichedNodes,
    edges,
  };
}
