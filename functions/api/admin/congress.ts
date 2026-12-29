import { CONGRESS_KEY, congressMetadata, parseCongress } from '../../../src/config/congress';
import type { Env } from '../../env';
import { jsonResponse, parseJsonBodyWithLimit } from '../../lib/helpers';

const conflict = () => jsonResponse({ error: 'La fiche a changé. Rechargez la page avant de réessayer.' }, 409);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const parsed = await parseJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) return parsed.response;
  const congress = parseCongress(parsed.data);
  const etag = parsed.data?.etag;
  if (!congress || typeof etag !== 'string' || !etag) {
    return jsonResponse({ error: 'Vérifiez la date et le lieu du congrès.' }, 400);
  }

  try {
    const file = await env.SPAF_MEDIA.get(CONGRESS_KEY);
    if (!file) return jsonResponse({ error: 'La fiche d’inscription est introuvable.' }, 404);
    // The object version changes on metadata edits, even when the PDF bytes and R2 ETag stay identical.
    if ((file.version || file.etag) !== etag) return conflict();
    const updated = await env.SPAF_MEDIA.put(CONGRESS_KEY, file.body, {
      onlyIf: { etagMatches: file.etag },
      httpMetadata: file.httpMetadata,
      customMetadata: { ...file.customMetadata, ...congressMetadata(congress) },
    });
    if (!updated) return conflict();
    return jsonResponse({ congress });
  } catch {
    return jsonResponse({ error: 'Impossible d’enregistrer les informations du congrès.' }, 500);
  }
};
