import { listR2Objects } from '../../lib/r2';
import type { Env } from '../../env';
import { jsonResponse } from '../../lib/helpers';
import { isValidPhotoYear } from '../../lib/file-validation';
import { CONGRESS_KEY, congressFromMetadata } from '../../../src/config/congress';

/**
 * GET /api/admin/files?type=documents
 * GET /api/admin/files?type=photos&year=2024
 *
 * List files from R2 storage
 * Protected by admin middleware
 */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const type = url.searchParams.get('type');
    const year = url.searchParams.get('year');

    if (!type) {
      return jsonResponse({ error: 'Paramètre "type" requis' }, 400);
    }

    let prefix: string;

    if (type === 'documents') {
      prefix = 'documents/';
    } else if (type === 'photos') {
      if (!year) {
        return jsonResponse({ error: 'Paramètre "year" requis pour les photos' }, 400);
      }
      if (!isValidPhotoYear(year)) {
        return jsonResponse({ error: 'Année invalide (format: YYYY)' }, 400);
      }
      prefix = `congres/${year}/`;
    } else {
      return jsonResponse({ error: 'Type invalide (documents ou photos)' }, 400);
    }

    // List objects with prefix
    console.log('Listing R2 objects with prefix:', prefix);

    if (!env.SPAF_MEDIA) {
      console.error('SPAF_MEDIA binding not found!');
      return jsonResponse(
        { error: 'Configuration serveur incorrecte. Veuillez contacter joshua@cohendumani.com' },
        500
      );
    }

    const listed = await listR2Objects(env.SPAF_MEDIA, { prefix, include: ['customMetadata'] });
    console.log('R2 list result:', { prefix, count: listed.objects.length });

    const files = listed.objects.map((obj) => ({
      key: obj.key,
      size: obj.size,
      lastModified: obj.uploaded.toISOString(),
      url: `/api/media/${obj.key}`,
      originalFilename: obj.customMetadata?.originalFilename || null,
      ...(obj.key === CONGRESS_KEY && {
        congress: congressFromMetadata(obj.customMetadata),
        etag: obj.version || obj.etag,
      }),
    }));

    return jsonResponse({ files, count: files.length });
  } catch (error) {
    console.error('Files listing error:', error);
    return jsonResponse({ error: 'Échec du listage des fichiers' }, 500);
  }
};
