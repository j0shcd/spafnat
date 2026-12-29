import { ASSOCIATION_KEY, parseAssociation } from '../../../src/config/association';
import type { Env } from '../../env';
import { jsonResponse, parseJsonBodyWithLimit } from '../../lib/helpers';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await parseJsonBodyWithLimit<unknown>(request, 8192);
  if (!body.ok) return body.response;
  const settings = parseAssociation(body.data);
  if (!settings) return jsonResponse({ error: 'Vérifiez les informations saisies.' }, 400);
  try {
    await env.SPAF_KV.put(ASSOCIATION_KEY, JSON.stringify(settings));
    return jsonResponse(settings);
  } catch {
    return jsonResponse({ error: 'Impossible d’enregistrer les informations. Réessayez.' }, 503);
  }
};
