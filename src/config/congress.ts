import { DOCUMENTS } from './documents';

export type Congress = { date: string; location: string };
export const CONGRESS_FILENAME = DOCUMENTS.inscriptionCongres.path.split('/').pop()!;
export const CONGRESS_KEY = `documents/${CONGRESS_FILENAME}`;
export const CONGRESS_LOCATION_MAX = 160;

export function parseCongress(input: unknown): Congress | null {
  if (!input || typeof input !== 'object' || !('date' in input) || !('location' in input)) return null;
  const { date, location } = input;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return null;
  const day = new Date(date);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
  if (typeof location !== 'string' || /[<>\p{C}\p{Zl}\p{Zp}]/u.test(location)) return null;
  const trimmed = location.trim();
  if (!trimmed || trimmed.length > CONGRESS_LOCATION_MAX) return null;
  return { date, location: trimmed };
}

export function congressFromMetadata(metadata?: Record<string, string>): Congress | null {
  return parseCongress({ date: metadata?.congressDate, location: metadata?.congressLocation });
}

export function congressMetadata(congress: Congress) {
  return { congressDate: congress.date, congressLocation: congress.location };
}

/** Keep the registration visible through the event day in France. */
export function isCongressUpcoming(congress: Congress, now = new Date()): boolean {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return congress.date >= today;
}
