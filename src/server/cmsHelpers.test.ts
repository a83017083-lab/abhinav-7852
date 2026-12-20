import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneDefaultSiteContent } from '../data/siteContent';
import {
  computeChangedFields,
  computeProjectChangedFields,
  filterPublishedContentForPublic,
  getNextScheduledItem,
  isSameOriginAdminRequest,
  parseAllowedOrigins,
  promoteScheduledContent,
  validateImageBufferMagicBytes,
} from './cmsHelpers';

test('promoteScheduledContent promotes due projects and chapters without touching future ones', () => {
  const content = cloneDefaultSiteContent();
  const now = Date.parse('2026-12-15T12:00:00.000Z');

  content.projects[0].publishState = 'scheduled';
  content.projects[0].scheduledPublishAt = '2026-12-15T11:55:00.000Z'; // due

  content.projects[1].publishState = 'scheduled';
  content.projects[1].scheduledPublishAt = '2026-12-16T09:00:00.000Z'; // future

  content.projects[2].publishState = 'draft';

  content.chapters.work = {
    publishState: 'scheduled',
    scheduledPublishAt: '2026-12-15T10:00:00.000Z', // due
  };
  content.chapters.now = {
    publishState: 'scheduled',
    scheduledPublishAt: '2026-12-20T10:00:00.000Z', // future
  };

  const result = promoteScheduledContent(content, now);
  assert.equal(result.changed, true);
  assert.equal(result.content.projects[0].publishState, 'published');
  assert.equal(result.content.projects[0].scheduledPublishAt, undefined);
  assert.equal(result.content.projects[1].publishState, 'scheduled');
  assert.equal(result.content.projects[2].publishState, 'draft');
  assert.equal(result.content.chapters.work.publishState, 'published');
  assert.equal(result.content.chapters.now.publishState, 'scheduled');
  assert.equal(result.promotedItems.length, 2);
});

test('getNextScheduledItem returns the soonest upcoming scheduled project or chapter', () => {
  const content = cloneDefaultSiteContent();
  const now = Date.parse('2026-12-15T12:00:00.000Z');
  assert.equal(getNextScheduledItem(content, now), null);

  content.projects[0].publishState = 'scheduled';
  content.projects[0].scheduledPublishAt = '2026-12-18T09:00:00.000Z';
  content.chapters.work = {
    publishState: 'scheduled',
    scheduledPublishAt: '2026-12-16T08:00:00.000Z',
  };

  const next = getNextScheduledItem(content, now);
  assert.ok(next);
  assert.equal(next.type, 'chapter');
  assert.equal(next.id, 'work');
  assert.equal(next.scheduledPublishAt, '2026-12-16T08:00:00.000Z');
});

test('filterPublishedContentForPublic excludes draft and future-scheduled projects', () => {
  const content = cloneDefaultSiteContent();
  const total = content.projects.length;
  content.projects[0].publishState = 'draft';
  content.projects[1].publishState = 'scheduled';
  content.projects[1].scheduledPublishAt = '2027-01-01T00:00:00.000Z';

  const pub = filterPublishedContentForPublic(content);
  assert.equal(pub.projects.length, total - 2);
  assert.equal(pub.projects.some((p) => p.id === content.projects[0].id), false);
  assert.equal(pub.projects.some((p) => p.id === content.projects[1].id), false);
});

test('computeChangedFields detects exact modified fields across profile, chapters, and projects', () => {
  const prev = cloneDefaultSiteContent();
  const next = cloneDefaultSiteContent();

  next.profile.heroTitle = 'Updated Hero Title';
  next.chapters.now.publishState = 'draft';
  next.projects[0].shortDescription = 'Updated summary for ZapLink';
  next.projects[0].publishState = 'draft';
  next.footer.availabilityText = 'Booked until May';

  const changed = computeChangedFields(prev, next);
  assert.ok(changed.includes('profile.heroTitle'));
  assert.ok(changed.includes('chapters.now.publishState'));
  assert.ok(changed.includes(`projects[${next.projects[0].id}].shortDescription`));
  assert.ok(changed.includes(`projects[${next.projects[0].id}].publishState`));
  assert.ok(changed.includes('footer.availabilityText'));
});

test('computeProjectChangedFields identifies per-project field diffs', () => {
  const content = cloneDefaultSiteContent();
  const a = { ...content.projects[0] };
  const b = { ...content.projects[0], title: 'ZapLink Pro', technologies: ['React', 'Analytics'] };
  const fields = computeProjectChangedFields(a, b);
  assert.deepEqual(fields, ['title', 'technologies']);
});

test('validateImageBufferMagicBytes accepts PNG/JPEG/WebP and rejects spoofed text files', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPxxxx', 'binary');
  const spoof = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

  assert.deepEqual(validateImageBufferMagicBytes(png), {
    valid: true,
    mimeType: 'image/png',
    extension: 'png',
  });
  assert.deepEqual(validateImageBufferMagicBytes(jpg), {
    valid: true,
    mimeType: 'image/jpeg',
    extension: 'jpg',
  });
  assert.deepEqual(validateImageBufferMagicBytes(webp), {
    valid: true,
    mimeType: 'image/webp',
    extension: 'webp',
  });
  assert.equal(validateImageBufferMagicBytes(spoof).valid, false);
});

test('parseAllowedOrigins parses configured origins and strips trailing slashes', () => {
  const prodOrigins = parseAllowedOrigins('https://admin.abhinav.dev/, https://cms.example.com', true);
  assert.deepEqual(prodOrigins, ['https://admin.abhinav.dev', 'https://cms.example.com']);

  const devOrigins = parseAllowedOrigins('', false);
  assert.ok(devOrigins.includes('http://localhost:3001'));
});

test('isSameOriginAdminRequest allows verified same-origin browser calls and rejects cross-origin/untrusted calls', () => {
  // Same-origin Origin matching Host + X-Requested-With
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://portfolio.example.com',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      secFetchSite: 'same-origin',
      requestedWith: 'XMLHttpRequest',
    }),
    true
  );

  // Same-origin GET with Referer instead of Origin
  assert.equal(
    isSameOriginAdminRequest({
      referer: 'https://portfolio.example.com/admin-console/',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      requestedWith: 'XMLHttpRequest',
    }),
    true
  );

  // Same-origin GET with Sec-Fetch-Site: same-origin and no Origin/Referer
  assert.equal(
    isSameOriginAdminRequest({
      host: 'localhost:3000',
      protocol: 'http',
      secFetchSite: 'same-origin',
      requestedWith: 'XMLHttpRequest',
    }),
    true
  );

  // Multi-value forwarded proxy headers behind loopback dev host
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://ais-dev.run.app',
      host: 'localhost:3000',
      forwardedHost: 'ais-dev.run.app, internal.proxy',
      forwardedProto: 'https, http',
      requestedWith: 'XMLHttpRequest',
    }),
    true
  );

  // Matching configured APP_URL even when Origin header differs from internal Host
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://abhinav.run.app',
      host: '10.0.0.12:3000',
      forwardedProto: 'https',
      appUrl: 'https://abhinav.run.app',
      requestedWith: 'XMLHttpRequest',
    }),
    true
  );

  // Cross-origin Origin blocked
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://evil.example.com',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      requestedWith: 'XMLHttpRequest',
    }),
    false
  );

  // Sec-Fetch-Site cross-site blocked even with matching Host/Origin
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://portfolio.example.com',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      secFetchSite: 'cross-site',
      requestedWith: 'XMLHttpRequest',
    }),
    false
  );

  // Spoofed prefix origin blocked
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://portfolio.example.com.evil.com',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      requestedWith: 'XMLHttpRequest',
    }),
    false
  );

  // Missing Origin + Referer + Sec-Fetch-Site (raw curl) blocked
  assert.equal(
    isSameOriginAdminRequest({
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      requestedWith: 'XMLHttpRequest',
    }),
    false
  );

  // Missing X-Requested-With anti-CSRF header blocked
  assert.equal(
    isSameOriginAdminRequest({
      origin: 'https://portfolio.example.com',
      host: 'portfolio.example.com',
      forwardedProto: 'https',
      secFetchSite: 'same-origin',
    }),
    false
  );
});

