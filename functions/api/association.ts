import { ASSOCIATION_KEY, DEFAULT_ASSOCIATION, parseAssociation } from '../../src/config/association';
import type { Env } from '../env';
import { jsonResponse } from '../lib/helpers';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const stored = await env.SPAF_KV.get(ASSOCIATION_KEY);
    const settings = stored === null ? DEFAULT_ASSOCIATION : parseAssociation(JSON.parse(stored));
    if (settings) return jsonResponse(settings, 200, headers);
  } catch {
    // Never offer the defaults for editing when the saved record is unavailable.
  }
  return jsonResponse({ error: 'Impossible de charger les informations.' }, 503, headers);
};
