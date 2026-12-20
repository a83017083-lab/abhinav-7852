import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildActivityHeatmap,
  buildCumulativeSeries,
  buildDistribution,
  buildSparkline,
  buildTimeSeries,
  computeDelta,
  isInRange,
  resolveDateRange,
  rowsToCsv,
  sanitizePreferences,
} from './analyticsHelpers.ts';

test('resolveDateRange handles presets accurately', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');
  const r7 = resolveDateRange('7d', null, null, now);
  assert.equal(r7.days, 7);
  assert.equal(r7.bucketUnit, 'day');
  assert.equal(r7.end.toISOString(), '2026-06-15T23:59:59.999Z');
  assert.equal(r7.start.toISOString(), '2026-06-09T00:00:00.000Z');
  assert.ok(r7.prevEnd.getTime() < r7.start.getTime());

  const rYear = resolveDateRange('this_year', null, null, now);
  assert.equal(rYear.bucketUnit, 'month');
  assert.equal(rYear.start.toISOString(), '2026-01-01T00:00:00.000Z');

  const rCustom = resolveDateRange('custom', '2026-06-10', '2026-06-01', now);
  assert.equal(rCustom.days, 10);
  assert.equal(rCustom.start.toISOString(), '2026-06-01T00:00:00.000Z');
  assert.equal(rCustom.end.toISOString(), '2026-06-10T23:59:59.999Z');

  const rLastMonth = resolveDateRange('last_month', null, null, now);
  assert.equal(rLastMonth.start.toISOString(), '2026-05-01T00:00:00.000Z');
  assert.equal(rLastMonth.end.toISOString(), '2026-05-31T23:59:59.999Z');
});

test('computeDelta calculates positive, negative, zero, and flat changes', () => {
  const up = computeDelta(20, 10, [1, 2, 3]);
  assert.equal(up.delta, 10);
  assert.equal(up.pctChange, 100);
  assert.equal(up.trend, 'up');
  assert.deepEqual(up.sparkline, [1, 2, 3]);

  const down = computeDelta(5, 10);
  assert.equal(down.delta, -5);
  assert.equal(down.pctChange, -50);
  assert.equal(down.trend, 'down');

  const fromZero = computeDelta(4, 0);
  assert.equal(fromZero.pctChange, 100);
  assert.equal(fromZero.trend, 'up');

  const flat = computeDelta(0, 0);
  assert.equal(flat.pctChange, 0);
  assert.equal(flat.trend, 'flat');
});

test('buildTimeSeries, cumulative series, and sparkline work with real rows', () => {
  const now = new Date('2026-06-05T12:00:00.000Z');
  const range = resolveDateRange('7d', null, null, now);
  const rows = [
    { at: '2026-05-30T10:00:00.000Z', amount: 100 },
    { at: '2026-06-01T10:00:00.000Z', amount: 250 },
    { at: '2026-06-01T18:00:00.000Z', amount: 50 },
    { at: '2026-06-05T09:00:00.000Z', amount: 200 },
  ];
  const series = buildTimeSeries(rows, (r) => r.at, (r) => r.amount, range);
  assert.equal(series.length, 7);
  assert.equal(series.find((s) => s.date === '2026-06-01')?.value, 300);
  assert.equal(series.find((s) => s.date === '2026-06-02')?.value, 0);

  const cumulative = buildCumulativeSeries(series);
  assert.equal(cumulative[cumulative.length - 1].value, 600);

  const spark = buildSparkline(series, 4);
  assert.equal(spark.length, 4);
  assert.ok(spark.reduce((a, b) => a + b, 0) >= 500);
  assert.equal(isInRange(rows[1].at, range.start, range.end), true);
  assert.equal(isInRange('2026-01-01T00:00:00.000Z', range.start, range.end), false);
});

test('buildDistribution and buildActivityHeatmap aggregate cleanly', () => {
  const dist = buildDistribution(
    [
      { source: 'web', val: 10 },
      { source: 'web', val: 20 },
      { source: 'referral', val: 5 },
      { source: '', val: 1 },
    ],
    (x) => x.source,
    (x) => x.val
  );
  assert.equal(dist[0].label, 'web');
  assert.equal(dist[0].count, 2);
  assert.equal(dist[0].value, 30);
  assert.equal(dist.find((d) => d.label === 'Unspecified')?.count, 1);

  const end = new Date('2026-06-15T12:00:00.000Z');
  const cells = buildActivityHeatmap(
    ['2026-06-15T01:00:00Z', '2026-06-15T02:00:00Z', '2026-06-14T02:00:00Z'],
    end,
    14
  );
  assert.equal(cells.length, 14);
  assert.equal(cells[cells.length - 1].count, 2);
  assert.equal(cells[cells.length - 1].level, 4);
  assert.equal(cells[cells.length - 2].count, 1);
  assert.equal(cells[0].count, 0);
  assert.equal(cells[0].level, 0);
});

test('rowsToCsv escapes formulas and commas', () => {
  const csv = rowsToCsv(
    [
      { key: 'name', label: 'Name' },
      { key: 'note', label: 'Note' },
    ],
    [{ name: '=SUM(A1)', note: 'hello, "world"' }]
  );
  assert.ok(csv.includes("'=SUM(A1)"));
  assert.ok(csv.includes('"hello, ""world"""'));
});

test('sanitizePreferences keeps valid sections and drops invalid values', () => {
  const prefs = sanitizePreferences({
    theme: { preset: 'premium' },
    dashboardLayout: { preset: 'sales' },
    savedFilters: { leads: [] },
    bad: 'ignored',
  });
  assert.deepEqual(prefs.theme, { preset: 'premium' });
  assert.deepEqual(prefs.dashboardLayout, { preset: 'sales' });
  assert.deepEqual(prefs.savedFilters, { leads: [] });
  assert.equal('bad' in prefs, false);
  assert.ok(prefs.updatedAt);
});
