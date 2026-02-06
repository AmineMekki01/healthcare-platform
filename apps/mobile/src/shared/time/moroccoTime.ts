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
