import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AdminPhotos from '../pages/admin/AdminPhotos';
import { apiDeleteDocument, apiDeletePhoto } from '../lib/admin-api';
import { toast } from '../hooks/use-toast';

vi.mock('../hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('../lib/photo-compression', () => ({
  compressPhoto: async (file: File) => file, PHOTO_UPLOAD_LIMIT_BYTES: 1024,
}));
const denied = () => Response.json({ error: 'Pause' }, {
  status: 429, headers: { 'Retry-After': '1', 'X-SPAF-Write': 'not-started' },
});
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('spaf_admin_token', 'fixture');
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps the photo and progress visible until one permitted submission succeeds', async () => {
  const gallery = () => Response.json({ photos: [], year: '2026', count: 0 });
  vi.mocked(fetch).mockResolvedValueOnce(gallery()).mockResolvedValueOnce(denied())
    .mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(gallery());
  const { container } = render(<AdminPhotos />);
  const file = new File(['photo'], 'test.jpg', {type: 'image/jpeg'});
  await act(async () => {
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
    await vi.advanceTimersByTimeAsync(999);
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('status')).toHaveTextContent('Envoi de la photo 1 sur 1');
  expect(screen.getByRole('combobox')).toBeDisabled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(vi.mocked(fetch).mock.calls[1][1]?.body).toBe(vi.mocked(fetch).mock.calls[2][1]?.body);
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Succès' }));
});

it('stops on a second denial', async () => {
  vi.mocked(fetch).mockImplementation(async () => denied());
  const result = apiDeletePhoto('congres/2026/test.jpg');
  await vi.advanceTimersByTimeAsync(5000);
  expect((await result).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('does not send a delayed write under a changed login', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(denied());
  const result = apiDeletePhoto('congres/2026/test.jpg');
  await vi.advanceTimersByTimeAsync(200);
  localStorage.setItem('spaf_admin_token', 'other');
  await vi.advanceTimersByTimeAsync(1000);
  expect((await result).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([429, 500, 0])('does not replay ambiguous result %i', async status => {
  if (status) vi.mocked(fetch).mockResolvedValueOnce(Response.json({}, { status, headers: {'Retry-After': '1'} }));
  else vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
  const result = apiDeletePhoto('congres/2026/test.jpg');
  await vi.advanceTimersByTimeAsync(2000);
  expect((await result).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('leaves non-photo changes alone even on a marked denial', async () => {
  vi.mocked(fetch).mockImplementation(async () => denied());
  const result = apiDeleteDocument('test.pdf');
  await vi.advanceTimersByTimeAsync(2000);
  expect((await result).ok).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});
