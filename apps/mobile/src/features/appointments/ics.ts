import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { i18n } from '@/lib/i18n';

const pad2 = (n: number) => String(n).padStart(2, '0');

const toIcsUtc = (d: Date) => {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
};

const escapeIcs = (s: string) => {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
};

export const buildIcs = (params: {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description?: string;
}): string => {
  const dtstamp = toIcsUtc(new Date());
  const dtstart = toIcsUtc(params.start);
  const dtend = toIcsUtc(params.end);
  const uid = escapeIcs(params.uid);
  const summary = escapeIcs(params.summary);
  const description = escapeIcs(params.description || '');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Healthcare Management//Appointments//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART:${dtstart}`,
    `DTEND:${dtend}`,
    `SUMMARY:${summary}`,
    description ? `DESCRIPTION:${description}` : undefined,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\n');
};

export const downloadOrShareIcs = async (params: { content: string; filename: string }): Promise<void> => {
  const filename = (params.filename || 'appointment.ics').replace(/[^a-zA-Z0-9._-]+/g, '_');

  if (Platform.OS === 'web') {
    const g: any = globalThis as any;
    const blob = new g.Blob([params.content], { type: 'text/calendar;charset=utf-8' });
    const url = g.URL.createObjectURL(blob);
    const link = g.document.createElement('a');
    link.href = url;
    link.download = filename;
    g.document.body.appendChild(link);
    link.click();
    g.document.body.removeChild(link);
    g.URL.revokeObjectURL(url);
    return;
  }

  const base = ((FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory || '') as string;
  if (!base) {
    throw new Error(i18n.t('appointments.ics.errors.noFileSystemDirectory', { defaultValue: 'No file system directory available' }));
  }
  const uri = `${base}${filename}`;
  const enc = ((FileSystem as any).EncodingType?.UTF8 || 'utf8') as any;
  await FileSystem.writeAsStringAsync(uri, params.content, { encoding: enc });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'text/calendar', dialogTitle: filename });
  }
};
