import { CONGRESS_KEY, congressFromMetadata } from '../../src/config/congress';
import type { Env } from '../env';
import { jsonResponse } from '../lib/helpers';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const file = await env.SPAF_MEDIA.head(CONGRESS_KEY);
    return jsonResponse({ congress: congressFromMetadata(file?.customMetadata) }, 200, headers);
  } catch {
    return jsonResponse({ error: 'Impossible de consulter les informations du congrès.' }, 500, headers);
  }
};
