import test from 'node:test';
import assert from 'node:assert/strict';
import { PROJECTS } from '../data/portfolio';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampPan,
  clampZoom,
  classifyArchitectureNode,
  computeArchitectureLayout,
  zoomAroundPoint,
} from './architectureViewport';

test('clampZoom restricts zoom levels within safe bounds and rounds cleanly', () => {
  assert.equal(clampZoom(0.1), MIN_ZOOM);
  assert.equal(clampZoom(5.0), MAX_ZOOM);
  assert.equal(clampZoom(1.254), 1.25);
  assert.equal(clampZoom(Number.NaN), 1);
});

test('zoomAroundPoint scales pan proportionally around center and preserves focal point offset', () => {
  const centered = zoomAroundPoint({ zoom: 1, pan: { x: 40, y: -20 } }, 1.5);
  assert.equal(centered.zoom, 1.5);
  assert.deepEqual(centered.pan, { x: 60, y: -30 });

  const offCenter = zoomAroundPoint(
    { zoom: 1, pan: { x: 0, y: 0 } },
    2,
    { x: 600, y: 400 },
    { x: 500, y: 300 },
  );
  assert.equal(offCenter.zoom, 2);
  // Point +100,+100 from center stays fixed under cursor when zooming 1x -> 2x, so pan shifts -100,-100
  assert.deepEqual(offCenter.pan, { x: -100, y: -100 });
});

test('clampPan keeps diagram reachable within viewport boundaries', () => {
  const clamped = clampPan(
    { x: 5000, y: -5000 },
    { width: 960, height: 350 },
    { width: 1200, height: 700 },
    1,
  );
  assert.ok(clamped.x <= 800 && clamped.x > 0);
  assert.ok(clamped.y >= -400 && clamped.y < 0);
});

test('classifyArchitectureNode maps Frontend, Webhook, AI Model, and Database roles accurately', () => {
  assert.equal(
    classifyArchitectureNode({
      id: 'fe',
      label: 'Client UI',
      role: 'Frontend',
      detail: 'Captures user form inputs in React.',
    }),
    'Frontend',
  );
  assert.equal(
    classifyArchitectureNode({
      id: 'wh',
      label: 'Inbound Listener',
      role: 'Webhook',
      detail: 'Receives live WhatsApp webhook deliveries.',
    }),
    'Webhook',
  );
  assert.equal(
    classifyArchitectureNode({
      id: 'ai',
      label: 'Reasoning Engine',
      role: 'LLM Core',
      detail: 'Classifies intent using Gemini and OpenAI models.',
    }),
    'AI Model',
  );
  assert.equal(
    classifyArchitectureNode({
      id: 'db',
      label: 'CRM Sync',
      role: 'Database',
      detail: 'Upserts verified records in Firestore and Google Sheets.',
    }),
    'Database',
  );
});

test('computeArchitectureLayout builds connected nodes and Bezier edges for every portfolio project', () => {
  for (const project of PROJECTS) {
    const layout = computeArchitectureLayout(project.architectureNodes);
    assert.equal(layout.nodes.length, project.architectureNodes.length);
    assert.equal(layout.edges.length, Math.max(0, project.architectureNodes.length - 1));
    assert.ok(layout.width >= 760);

    for (let i = 0; i < layout.nodes.length; i++) {
      const node = layout.nodes[i];
      assert.equal(node.index, i);
      if (i > 0) {
        assert.equal(node.previousNodeLabel, layout.nodes[i - 1].label);
      } else {
        assert.equal(node.previousNodeLabel, null);
      }
      if (i < layout.nodes.length - 1) {
        assert.equal(node.nextNodeLabel, layout.nodes[i + 1].label);
      } else {
        assert.equal(node.nextNodeLabel, null);
      }
    }
  }
});
