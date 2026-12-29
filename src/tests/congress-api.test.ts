// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as upload } from '../../functions/api/admin/upload';
import { onRequestPost as edit } from '../../functions/api/admin/congress';
import { onRequestGet as read } from '../../functions/api/congress';
import { onRequestGet as list } from '../../functions/api/admin/files';
import { isCongressUpcoming } from '../config/congress';

const filename = 'inscription_congres.pdf';
const key = 'documents/' + filename;
const congress = { date: '2028-02-29', location: 'Saint-Étienne, Hôtel de Ville' };
const bucket = { put: vi.fn(), get: vi.fn(), head: vi.fn(), list: vi.fn() };
beforeEach(() => vi.resetAllMocks());

function context(body?: BodyInit) {
  const request = new Request('https://example.org/?type=documents', body ? { method: 'POST', body } : {});
  return { request, env: { SPAF_MEDIA: bucket } } as unknown as Parameters<typeof upload>[0];
}

function register(date: string, location: string) {
  const form = new FormData();
  form.set('file', new File(['%PDF-test'], 'fiche.pdf', { type: 'application/pdf' }));
  form.set('type', 'document');
  form.set('key', filename);
  if (date) form.set('congressDate', date);
  if (location) form.set('congressLocation', location);
  return upload(context(form));
}

describe('registration PDF', () => {
  it.each([
    ['', 'Paris'], ['2027-02-29', 'Paris'], ['2028-2-29', 'Paris'],
    [congress.date, '   '], [congress.date, '<b>Paris</b>'], [congress.date, 'Paris\nLyon'],
  ])('rejects invalid details before writing (%s, %s)', async (date, location) => {
    expect((await register(date, location)).status).toBe(400);
    expect(bucket.put).not.toHaveBeenCalled();
  });
});

describe('congress details', () => {
  const file = {
    key, version: 'current', etag: 'content', uploaded: new Date(),
    httpMetadata: { contentType: 'application/pdf' },
    customMetadata: { originalFilename: 'fiche.pdf', uploadVersion: 'original' },
  };
  const update = (etag: string) => edit(context(JSON.stringify({ ...congress, etag })));

  it('publishes only the validated details from the same object as the uploaded PDF', async () => {
    expect((await register(congress.date, ` ${congress.location} `)).status).toBe(200);
    expect(bucket.put).toHaveBeenCalledTimes(1);
    const [path, bytes, options] = bucket.put.mock.calls[0];
    expect(path).toBe(key);
    expect(new TextDecoder().decode(bytes)).toBe('%PDF-test');
    const stored = { ...file, ...options };
    bucket.head.mockResolvedValue(stored);
    bucket.list.mockResolvedValue({ objects: [stored], truncated: false });
    const response = await read(context());
    expect(bucket.head).toHaveBeenCalledWith(key);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ congress });
    expect((await (await list(context())).json()).files[0]).toMatchObject({ congress, etag: file.version });
  });

  it('leaves missing or legacy PDFs unannounced and lets the admin complete a legacy PDF', async () => {
    bucket.head.mockResolvedValueOnce(null).mockResolvedValueOnce(file);
    for (let i = 0; i < 2; i++) {
      const response = await read(context());
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ congress: null });
    }
    const body = new Response('%PDF-test').body;
    bucket.get.mockResolvedValue({ ...file, body });
    bucket.put.mockResolvedValue({ version: 'next' });
    expect(await (await update(file.version)).json()).toEqual({ congress });
    expect(bucket.get).toHaveBeenCalledWith(key);
    expect(bucket.put).toHaveBeenCalledWith(key, body, {
      httpMetadata: file.httpMetadata,
      customMetadata: { ...file.customMetadata, congressDate: congress.date, congressLocation: congress.location },
      onlyIf: { etagMatches: file.etag },
    });
  });

  it('rejects invalid edits, a deleted file, a stale version and a replacement during the write', async () => {
    expect((await edit(context(JSON.stringify({ ...congress, date: '2027-02-29', etag: file.version })))).status).toBe(400);
    bucket.get.mockResolvedValueOnce(null).mockResolvedValue(file);
    expect((await update(file.version)).status).toBe(404);
    expect((await update(file.etag)).status).toBe(409);
    expect(bucket.put).not.toHaveBeenCalled();
    bucket.put.mockResolvedValue(null);
    expect((await update(file.version)).status).toBe(409);
    expect(bucket.put).toHaveBeenCalledTimes(1);
  });
});

it('keeps the congress visible through the event day in Paris, including summer time', () => {
  const event = { ...congress, date: '2028-06-20' };
  expect(isCongressUpcoming(event, new Date('2028-06-20T21:59:59Z'))).toBe(true);
  expect(isCongressUpcoming(event, new Date('2028-06-20T22:00:00Z'))).toBe(false);
});
