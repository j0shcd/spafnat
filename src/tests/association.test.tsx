import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { onRequestGet } from '../../functions/api/association';
import { onRequestPost } from '../../functions/api/admin/association';
import { DEFAULT_ASSOCIATION } from '@/config/association';
import AdminAssociation from '@/pages/admin/AdminAssociation';
import Layout from '@/components/Layout';
import Index from '@/pages/Index';

const edited = { ...DEFAULT_ASSOCIATION, firstName: 'Camille', email: 'camille@example.org',
  members: 820, regions: 14, combined: 45.5, postalCode: '01000' };

function storage() {
  const kv = { get: vi.fn().mockResolvedValue(null), put: vi.fn() };
  const context = (value?: unknown) => ({
    env: { SPAF_KV: kv },
    request: new Request('https://example.org/api/admin/association', {
      method: 'POST', body: JSON.stringify(value),
    }),
  } as unknown as Parameters<typeof onRequestPost>[0]);
  return { kv, read: () => onRequestGet(context()), save: (value: unknown) => onRequestPost(context(value)) };
}

afterEach(() => vi.unstubAllGlobals());

it('uses defaults only before the first save and round-trips the public fields', async () => {
  const { kv, read, save } = storage();
  expect(await (await read()).json()).toEqual(DEFAULT_ASSOCIATION);
  expect((await save(edited)).status).toBe(200);
  const [key, record] = kv.put.mock.calls[0];
  kv.get.mockResolvedValue(record);
  const response = await read();
  expect(kv.get).toHaveBeenLastCalledWith(key);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual(edited);
  kv.get.mockResolvedValue('{}');
  expect((await read()).status).toBe(503);
  kv.get.mockRejectedValue(new Error());
  expect((await read()).status).toBe(503);
});

it('rejects partial records, invalid fields and contact delivery overrides before writing', async () => {
  const { kv, save } = storage();
  for (const value of [{}, ...[{ members: 0.5 }, { email: 'a@example.org?bcc=b@example.org' },
    { city: '<b>' }, { combined: 1.234 }, { contactRecipient: 'someone@example.org' }]
    .map(fields => ({ ...edited, ...fields }))]) {
    expect((await save(value)).status).toBe(400);
  }
  expect((await save('x'.repeat(8193))).status).toBe(413);
  expect(kv.put).not.toHaveBeenCalled();
});

it('blocks editing after a failed read and retains form values for a save retry', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(edited))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ...edited, membership: 30 }));
  vi.stubGlobal('fetch', request);
  render(<AdminAssociation />);
  fireEvent.click(await screen.findByText('Réessayer'));
  expect(await screen.findByLabelText('Code postal')).toHaveValue('01000');
  const price = screen.getByLabelText('Adhésion (€)');
  fireEvent.change(price, { target: { value: '30' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Enregistrement impossible');
  expect(price).toHaveValue(30);
  fireEvent.click(screen.getByText('Enregistrer'));
  expect(await screen.findByRole('status')).toHaveTextContent('Informations enregistrées');
  const [path, options] = request.mock.calls[3];
  expect(path).toBe('/api/admin/association');
  expect(JSON.parse(options.body)).toEqual({ ...edited, membership: 30 });
});

it('uses one public read for the home page and footer', async () => {
  const request = vi.fn(async (path: string) => path === '/api/association'
    ? Response.json(edited) : new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', request);
  render(<MemoryRouter><Routes><Route element={<Layout />}><Route index element={<Index />} /></Route></Routes></MemoryRouter>);
  expect(await screen.findByText('820+')).toBeInTheDocument();
  expect(screen.getAllByText('45,50€').length).toBeGreaterThan(0);
  expect(screen.getByText('14')).toBeInTheDocument();
  expect(screen.getAllByText(edited.email)).toHaveLength(2);
  expect(screen.getByRole('link', { name: edited.email })).toHaveAttribute('href', 'mailto:' + edited.email);
  expect(request.mock.calls.filter(([path]) => path === '/api/association')).toHaveLength(1);
});
