// Local-only preview of the production build. All API state dies with the process.
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { preview } from 'vite';
import { tsImport } from 'tsx/esm/api';

const { DEFAULT_ASSOCIATION, parseAssociation } = await tsImport('../src/config/association.ts', import.meta.url);
const { CONGRESS_KEY, parseCongress } = await tsImport('../src/config/congress.ts', import.meta.url);

const origin = 'http://127.0.0.1:4173';
const json = Response.json;
const error = status => json({ error: 'Simulation locale' }, { status });
const now = () => new Date().toISOString();

export function mockApi() {
  let settings = DEFAULT_ASSOCIATION;
  const files = new Map();
  function save(key, file) {
    const row = { key, filename: file.name, originalFilename: file.name, size: file.size,
      lastModified: now(), url: '/api/media/' + key };
    files.set(key, { row, file });
    return row;
  }
  for (const name of ['bulletin_adhesion.pdf', 'appel_poetes.pdf']) {
    save('documents/' + name, new File([readFileSync('public/documents/' + name)], name, { type: 'application/pdf' }));
  }
  const year = new Date().getFullYear();
  for (const y of [year, year - 1]) {
    save('congres/' + y + '/exemple.png', new File([readFileSync('public/spaf-logo.png')], 'exemple.png', { type: 'image/png' }));
  }
  const list = prefix => [...files.values()].map(entry => entry.row).filter(row => row.key.startsWith(prefix));
  let delegations = ['Nord', 'Sud'].map((region, i) => ({
    id: String(i), region, delegate: 'Exemple ' + region, gender: 'F', address: 'Adresse fictive',
  }));
  const concours = { reglements: [], 'palmares-poetique': [], 'palmares-artistique': [] };
  const simulated = new Set();

  return async request => {
    const { pathname, searchParams } = new URL(request.url);
    const path = pathname.slice('/api/'.length);
    if (path.startsWith('media/')) {
      const entry = files.get(decodeURIComponent(path.slice(6)));
      if (!entry) return error(404);
      return new Response(entry.file, { headers: {
        'X-Original-Filename-Encoded': encodeURIComponent(entry.file.name),
        'X-Uploaded-At': entry.row.lastModified,
        'X-Content-Type-Options': 'nosniff',
      } });
    }
    switch (path) {
      case 'association': return json(settings);
      case 'admin/association': {
        const next = parseAssociation(await request.json());
        if (!next) return error(400);
        settings = next;
        return json(settings);
      }
      case 'congress': return json({ congress: files.get(CONGRESS_KEY)?.row.congress ?? null });
      case 'admin/congress': {
        const body = await request.json();
        const congress = parseCongress(body);
        if (!congress) return error(400);
        const row = files.get(CONGRESS_KEY)?.row;
        if (!row) return error(404);
        if (row.etag !== body.etag) return error(409);
        Object.assign(row, { congress, etag: crypto.randomUUID(), lastModified: now() });
        return json({ congress });
      }
      case 'visit': return json({ count: 123 });
      case 'contact':
      case 'auth/logout':
      case 'auth/verify': return json({ success: true });
      case 'auth/login': {
        const { username, password } = await request.json();
        return username === 'demo' && password === 'demo' ? json({ token: 'local-demo' }) : error(401);
      }
      case 'admin/files': return json({ files: list('documents/') });
      case 'gallery/years': {
        if (process.argv.includes('--fail-gallery') && !simulated.has(path)) {
          simulated.add(path);
          return error(503);
        }
        const years = list('congres/').map(row => Number(row.key.split('/')[1]));
        return json({ years: [...new Set(years)].sort((a, b) => b - a) });
      }
      case 'gallery': {
        const year = searchParams.get('year');
        const photos = list('congres/' + year + '/');
        return json({ photos, year, count: photos.length });
      }
      case 'delegations': return json({ delegations });
      case 'admin/delegations/save': {
        const data = await request.json();
        const delegation = { ...data, id: data.id || crypto.randomUUID() };
        delegations = [...delegations.filter(d => d.id !== delegation.id), delegation];
        return json({ delegation, delegations });
      }
      case 'admin/delegations/delete': {
        const { id } = await request.json();
        delegations = delegations.filter(d => d.id !== id);
        return json({ delegations });
      }
      case 'admin/upload':
      case 'admin/concours/upload': {
        const form = await request.formData();
        const file = form.get('file');
        const key = form.get('key');
        const category = form.get('category');
        const photo = form.get('type') === 'photo';
        if (!file || !['application/pdf', 'image/jpeg', 'image/webp', 'image/png'].includes(file.type)) return error(400);
        if (photo && !simulated.has(file.name)) {
          simulated.add(file.name);
          if (file.name.startsWith('pause-')) return json({ error: 'Pause' }, {
            status: 429, headers: { 'X-SPAF-Write': 'not-started', 'Retry-After': '2' },
          });
          if (file.name.startsWith('incertain-')) return error(503);
        }
        const unique = crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9_.-]/g, '_');
        if (category) {
          const r2Key = 'concours/' + category + '/' + unique;
          save(r2Key, file);
          const item = { r2Key, title: file.name, originalFilename: file.name, size: file.size, uploadedAt: now() };
          concours[category].push(item);
          return json({ item });
        }
        const r2Key = photo ? 'congres/' + key + '/' + unique : 'documents/' + key;
        if (r2Key === CONGRESS_KEY) {
          const congress = parseCongress({ date: form.get('congressDate'), location: form.get('congressLocation') });
          if (!congress) return error(400);
          Object.assign(save(r2Key, file), { congress, etag: crypto.randomUUID() });
        } else save(r2Key, file);
        return json({ success: true, r2Key });
      }
      case 'admin/delete-document':
      case 'admin/delete-photo': {
        const { key } = await request.json();
        files.delete(path.endsWith('photo') ? key : 'documents/' + key);
        return json({ success: true });
      }
      case 'concours': return json(concours);
      case 'admin/concours/delete':
      case 'admin/concours/reorder': {
        const { category, r2Key, direction } = await request.json();
        const items = concours[category];
        const index = items.findIndex(item => item.r2Key === r2Key);
        if (index < 0) return error(404);
        if (path.endsWith('delete')) {
          items.splice(index, 1);
          files.delete(r2Key);
        } else {
          const next = index + (direction === 'up' ? -1 : 1);
          if (items[next]) [items[index], items[next]] = [items[next], items[index]];
        }
        return json({ items });
      }
      default: return error(404);
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const handle = mockApi();
  const server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 4173, strictPort: true, open: false, cors: false },
    plugins: [{
      name: 'spaf-local-only',
      configurePreviewServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) {
            res.writeHead(403).end();
            return;
          }
          if (!req.url.startsWith('/api/')) return next();
          try {
            const { method, headers } = req;
            const body = method === 'POST' ? Readable.toWeb(req) : undefined;
            const response = await handle(new Request(origin + req.url, { method, headers, body, duplex: 'half' }));
            res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'Cache-Control': 'no-store' });
            res.end(method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
          } catch {
            res.writeHead(400).end();
          }
        });
      },
    }],
  });
  server.printUrls();
}
