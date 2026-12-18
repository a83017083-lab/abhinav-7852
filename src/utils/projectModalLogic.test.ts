import test from 'node:test';
import assert from 'node:assert/strict';
import { PROJECTS } from '../data/portfolio';
import {
  getFeaturedProjects,
  normalizeSafeExternalUrl,
  resolveProjectPreviewState,
} from './projectModalLogic';

test('getFeaturedProjects returns featured projects ordered cleanly up to maxCount', () => {
  const featured = getFeaturedProjects(PROJECTS, 3);
  assert.equal(featured.length, 3);
  assert.equal(featured[0].id, 'zaplink');
  assert.equal(featured[1].id, 'ai-customer-support-agent');
  assert.equal(featured[2].id, 'whatsapp-ai-agent');
});

test('getFeaturedProjects falls back gracefully when no projects are marked featured', () => {
  const unfeatured = PROJECTS.slice(0, 4).map((p) => ({ ...p, featured: false }));
  const result = getFeaturedProjects(unfeatured, 2);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, unfeatured[0].id);
  assert.equal(result[1].id, unfeatured[1].id);
  assert.deepEqual(getFeaturedProjects([], 3), []);
});

test('normalizeSafeExternalUrl allows https/http and blocks unsafe schemes', () => {
  assert.equal(
    normalizeSafeExternalUrl('https://zaplink-lemon.vercel.app/'),
    'https://zaplink-lemon.vercel.app/'
  );
  assert.equal(normalizeSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSafeExternalUrl('data:text/html,<script>'), null);
  assert.equal(normalizeSafeExternalUrl(''), null);
  assert.equal(normalizeSafeExternalUrl(undefined), null);
});

test('resolveProjectPreviewState switches to placeholder when marked placeholder or image errors', () => {
  const zaplink = PROJECTS[0];
  const normal = resolveProjectPreviewState(zaplink, false);
  assert.equal(normal.mode, 'image');
  assert.ok(normal.src.includes('zaplink.svg'));

  const errored = resolveProjectPreviewState(zaplink, true);
  assert.equal(errored.mode, 'placeholder');

  const flagged = resolveProjectPreviewState(
    { ...zaplink, isPreviewPlaceholder: true },
    false
  );
  assert.equal(flagged.mode, 'placeholder');
});
