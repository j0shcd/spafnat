/**
 * Gallery Integration Tests
 *
 * Tests the Congres page photo gallery integration with the R2 backend.
 * Verifies:
 * - Photos are fetched from /api/gallery when year changes
 * - Loading state is shown during fetch
 * - Empty state is shown when no photos exist
 * - Photo grid renders correctly when photos are available
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import Congres from '@/pages/Congres';
import { resetDocumentUrlCacheForTests } from '@/hooks/useDocumentUrl';
import { resetGalleryPrefetchCachesForTests } from '@/lib/galleryPrefetch';

// Mock fetch globally
global.fetch = vi.fn();

describe('Gallery Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetDocumentUrlCacheForTests();
    resetGalleryPrefetchCachesForTests();
  });

  it('archives the congress at midnight in Paris, even with the page open', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-09-26T21:59:59Z'));
      vi.mocked(fetch)
        .mockResolvedValueOnce(Response.json({ congress: { date: '2026-09-26', location: 'Annecy' } }))
        .mockResolvedValueOnce(Response.json({ years: [] }));
      await act(async () => { render(<BrowserRouter><Congres /></BrowserRouter>); });
      expect(screen.getByText('Annecy')).toBeInTheDocument();
      expect(screen.getByText('26 Septembre 2026')).toBeInTheDocument();
      expect(screen.getByText('Prochain événement')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Inscription Congrès' })).toBeEnabled();

      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
      expect(screen.getByText('Prochain congrès national')).toBeInTheDocument();
      expect(screen.getByText('Les informations concernant le prochain congrès national de la SPAF seront publiées ici dès qu’elles seront disponibles.')).toBeInTheDocument();
      expect(screen.queryByText('26 Septembre 2026')).not.toBeInTheDocument();
      expect(screen.queryByText('Annecy')).not.toBeInTheDocument();
      expect(screen.getByText(/photos à venir/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Inscription/ })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('fetches photos from API on mount', async () => {
    const mockYears = { years: [2026, 2025, 2024] };
    const mockPhotos = {
      photos: [
        {
          key: 'congres/2026/photo1.jpg',
          filename: 'photo1.jpg',
          url: '/api/media/congres/2026/photo1.jpg',
          lastModified: '2026-01-01T00:00:00Z',
          size: 123456,
        },
      ],
      count: 1,
      year: '2026',
    };

    // Mock: Congress details for inscription, years API, gallery API
    (global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: false, // Congress details for inscription document (not in R2 yet)
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockYears,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockPhotos,
      } as Response);

    render(
      <BrowserRouter>
        <Congres />
      </BrowserRouter>
    );

    // Wait for years to be fetched
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/gallery/years');
    });

    // Wait for photos to be fetched
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/gallery?year=2026');
    });

    // After loading, photos should be rendered (check for alt text)
    await waitFor(() => {
      expect(screen.getByAltText(/congrès 2026 - photo 1/i)).toBeInTheDocument();
    });
  });

  it('shows empty state when no years have photos', async () => {
    (global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: false, // Congress details
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ years: [] }), // No years with photos
      } as Response);

    render(
      <BrowserRouter>
        <Congres />
      </BrowserRouter>
    );

    // Should show empty state message
    await waitFor(() => {
      expect(screen.getByText(/photos à venir/i)).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  it('distinguishes a failed year request from a successfully empty gallery', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 404 })) // Registration document
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(Response.json({ years: [] }));

    render(<BrowserRouter><Congres /></BrowserRouter>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les photos');
    expect(screen.queryByText(/photos à venir/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText(/photos à venir/i)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('retries malformed photo data for the selected year without reloading the years', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ years: [2026] }))
      .mockResolvedValueOnce(Response.json({ photos: null }))
      .mockResolvedValueOnce(Response.json({ photos: [{ key: 'photo.jpg', url: '/photo.jpg' }] }));

    render(<BrowserRouter><Congres /></BrowserRouter>);

    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByAltText(/congrès 2026 - photo 1/i)).toHaveAttribute('src', '/photo.jpg');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url).slice(1)).toEqual([
      '/api/gallery/years', '/api/gallery?year=2026', '/api/gallery?year=2026',
    ]);
  });

  it('renders photo grid with multiple photos', async () => {
    const mockYears = { years: [2026, 2025] };
    const mockPhotos = {
      photos: [
        {
          key: 'congres/2026/photo1.jpg',
          filename: 'photo1.jpg',
          url: '/api/media/congres/2026/photo1.jpg',
          lastModified: '2026-01-01T00:00:00Z',
          size: 123456,
        },
        {
          key: 'congres/2026/photo2.jpg',
          filename: 'photo2.jpg',
          url: '/api/media/congres/2026/photo2.jpg',
          lastModified: '2026-01-02T00:00:00Z',
          size: 234567,
        },
        {
          key: 'congres/2026/photo3.jpg',
          filename: 'photo3.jpg',
          url: '/api/media/congres/2026/photo3.jpg',
          lastModified: '2026-01-03T00:00:00Z',
          size: 345678,
        },
      ],
      count: 3,
      year: '2026',
    };

    (global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: false, // Congress details
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockYears,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockPhotos,
      } as Response);

    render(
      <BrowserRouter>
        <Congres />
      </BrowserRouter>
    );

    // Wait for photos to render
    await waitFor(() => {
      const images = screen.getAllByRole('img', { name: /congrès 2026/i });
      expect(images.length).toBeGreaterThan(0);
    }, { timeout: 3000 });

    // Should have 3 photo images
    const photoImages = screen.getAllByAltText(/congrès 2026 - photo/i);
    expect(photoImages).toHaveLength(3);
  });
});
