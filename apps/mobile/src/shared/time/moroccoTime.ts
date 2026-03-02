const pad2 = (n: number) => String(n).padStart(2, '0');

export const MOROCCO_TZ = 'Africa/Casablanca' as const;

const moroccoDateTimeParts = (d: Date): { year: number; month: number; day: number; hour: number; minute: number; second: number } | null => {
  try {
    const fmt = new Intl.DateTimeFormat('sv-SE', {
      timeZone: MOROCCO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const s = fmt.format(d);
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s);
    if (!m) return null;

    return {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      hour: Number(m[4]),
      minute: Number(m[5]),
      second: Number(m[6]),
    };
  } catch {
    return null;
  }
};

export const toMoroccoWallClock = (input: Date): Date => {
  const parts = moroccoDateTimeParts(input);
  if (!parts) return new Date(input);

  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, 0));
};

export const isSameUtcDay = (a: Date, b: Date) => {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
};

export const addDaysUtc = (date: Date, days: number) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

export const startOfWeekMorocco = (instant: Date) => {
  const d = toMoroccoWallClock(instant);
  d.setUTCHours(0, 0, 0, 0);
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  d.setUTCDate(diff);
  return d;
};

export const formatMoroccoDateOnly = (instant: Date): string => {
  const parts = moroccoDateTimeParts(instant);
  if (!parts) return '';
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
};

export const parseDateOnlyUtc = (dateStr: string): Date => {
  const s = String(dateStr || '').trim();
  return new Date(`${s}T00:00:00Z`);
};

export const formatDateOnlyUtc = (d: Date): string => {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
};

export const moroccoWallClockToUtcIso = (dateStr: string, timeStr: string): string => {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!dateMatch || !timeMatch) return '';

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || !Number.isFinite(hour) || !Number.isFinite(minute)) {
    return '';
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return '';
  }

  const validDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    Number.isNaN(validDate.getTime()) ||
    validDate.getUTCFullYear() !== year ||
    validDate.getUTCMonth() !== month - 1 ||
    validDate.getUTCDate() !== day
  ) {
    return '';
  }

  const desiredWallClockMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guessUtcMs = desiredWallClockMs;

  for (let i = 0; i < 6; i++) {
    const parts = moroccoDateTimeParts(new Date(guessUtcMs));
    if (!parts) break;

    const actualWallClockMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
    const deltaMs = desiredWallClockMs - actualWallClockMs;
    if (deltaMs === 0) {
      return new Date(guessUtcMs).toISOString();
    }
    guessUtcMs += deltaMs;
  }

  const fallback = new Date(guessUtcMs);
  if (Number.isNaN(fallback.getTime())) return '';
  return fallback.toISOString();
};

export const formatMoroccoDateMedium = (raw: string | Date | null | undefined, locale: string | undefined): string => {
  const d = raw instanceof Date ? raw : raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';

  try {
    return new Intl.DateTimeFormat(locale || undefined, { timeZone: MOROCCO_TZ, dateStyle: 'medium' } as any).format(d);
  } catch {
    try {
      return new Intl.DateTimeFormat(locale || undefined, {
        timeZone: MOROCCO_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    } catch {
      return d.toISOString().slice(0, 10);
    }
  }
};

export const formatMoroccoTimeShort = (raw: string | Date | null | undefined, locale: string | undefined): string => {
  const d = raw instanceof Date ? raw : raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';

  try {
    return new Intl.DateTimeFormat(locale || undefined, { timeZone: MOROCCO_TZ, timeStyle: 'short' } as any).format(d);
  } catch {
    try {
      return new Intl.DateTimeFormat(locale || undefined, {
        timeZone: MOROCCO_TZ,
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return d.toISOString().slice(11, 16);
    }
  }
};

export const formatUtcWeekdayShort = (wallClockUtcDate: Date, locale: string | undefined): string => {
  try {
    return new Intl.DateTimeFormat(locale || undefined, { timeZone: 'UTC', weekday: 'short' }).format(wallClockUtcDate);
  } catch {
    return String(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][wallClockUtcDate.getUTCDay()] || '');
  }
};

export const formatUtcDateMedium = (wallClockUtcDate: Date, locale: string | undefined): string => {
  try {
    return new Intl.DateTimeFormat(locale || undefined, { timeZone: 'UTC', dateStyle: 'medium' } as any).format(wallClockUtcDate);
  } catch {
    return wallClockUtcDate.toISOString().slice(0, 10);
  }
};
