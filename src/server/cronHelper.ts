function expandCronField(field: string, min: number, max: number): Set<number> | null {
  const result = new Set<number>();
  const trimmed = field.trim();
  if (!trimmed) return null;

  for (const part of trimmed.split(',')) {
    const segment = part.trim();
    if (!segment) return null;

    const [rangePart, stepPart] = segment.split('/');
    const step = stepPart !== undefined ? Number.parseInt(stepPart, 10) : 1;
    if (!Number.isInteger(step) || step <= 0 || step > max - min + 1) return null;

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2) return null;
      start = Number.parseInt(bounds[0], 10);
      end = Number.parseInt(bounds[1], 10);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) return null;
    } else {
      start = Number.parseInt(rangePart, 10);
      end = stepPart !== undefined ? max : start;
      if (!Number.isInteger(start)) return null;
    }

    if (start < min || end > max) return null;
    for (let v = start; v <= end; v += step) {
      result.add(v);
    }
  }
  return result.size > 0 ? result : null;
}

export interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
}

export function parseCronExpression(expr: string): ParsedCron | null {
  const parts = (expr || '').trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const minutes = expandCronField(parts[0], 0, 59);
  const hours = expandCronField(parts[1], 0, 23);
  const daysOfMonth = expandCronField(parts[2], 1, 31);
  const months = expandCronField(parts[3], 1, 12);
  const daysOfWeekRaw = expandCronField(parts[4], 0, 7);
  if (!minutes || !hours || !daysOfMonth || !months || !daysOfWeekRaw) return null;

  const daysOfWeek = new Set<number>();
  for (const d of daysOfWeekRaw) {
    daysOfWeek.add(d === 7 ? 0 : d);
  }
  return { minutes, hours, daysOfMonth, months, daysOfWeek };
}

const tzFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getTzFormatter(timeZone: string): Intl.DateTimeFormat {
  let safeTz = 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    safeTz = timeZone;
  } catch {
    safeTz = 'UTC';
  }
  const cached = tzFormatterCache.get(safeTz);
  if (cached) return cached;
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour12: false,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
  });
  tzFormatterCache.set(safeTz, fmt);
  return fmt;
}

function getTimeZoneParts(date: Date, timeZone: string): {
  minute: number;
  hour: number;
  day: number;
  month: number;
  weekday: number;
} {
  const fmt = getTzFormatter(timeZone);
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const rawHour = Number.parseInt(get('hour'), 10);
  return {
    minute: Number.parseInt(get('minute'), 10),
    hour: rawHour === 24 ? 0 : rawHour,
    day: Number.parseInt(get('day'), 10),
    month: Number.parseInt(get('month'), 10),
    weekday: wdMap[get('weekday')] ?? date.getUTCDay(),
  };
}

export function getNextCronRun(
  expr: string,
  fromDate: Date = new Date(),
  timeZone = 'Asia/Kolkata'
): Date | null {
  const parsed = parseCronExpression(expr);
  if (!parsed) return null;

  const cursor = new Date(fromDate.getTime());
  cursor.setUTCSeconds(0, 0);
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  // Search up to 366 days ahead; step in target-timezone minutes to handle half/quarter-hour offsets (e.g. Asia/Kolkata +05:30)
  const limitMs = fromDate.getTime() + 366 * 24 * 60 * 60_000;
  let guard = 0;
  while (cursor.getTime() <= limitMs && guard < 600_000) {
    guard += 1;
    const tp = getTimeZoneParts(cursor, timeZone);
    if (!parsed.months.has(tp.month) || !parsed.daysOfMonth.has(tp.day) || !parsed.daysOfWeek.has(tp.weekday)) {
      const stepMin = Math.max(1, (24 - tp.hour) * 60 - tp.minute);
      cursor.setUTCMinutes(cursor.getUTCMinutes() + Math.min(stepMin, 24 * 60), 0, 0);
      continue;
    }
    if (!parsed.hours.has(tp.hour)) {
      const stepMin = Math.max(1, 60 - tp.minute);
      cursor.setUTCMinutes(cursor.getUTCMinutes() + stepMin, 0, 0);
      continue;
    }
    if (parsed.minutes.has(tp.minute)) {
      return new Date(cursor.getTime());
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0);
  }
  return null;
}

export function isValidCronExpression(expr: string): boolean {
  return parseCronExpression(expr) !== null;
}
