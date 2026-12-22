import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRecruiterAvatar } from '../api/client';

const json = (body: unknown) => new Response(JSON.stringify(body), {
  headers: { 'Content-Type': 'application/json' },
});

describe('recruiter avatars', () => {
  afterEach(() => vi.restoreAllMocks());

  it('skips the photo endpoint when a photo is not shared, including repeated rows', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ profile: null }));
    const first = fetchRecruiterAvatar('missing-token', 'application');
    const second = fetchRecruiterAvatar('missing-token', 'application');
    expect(await Promise.all([first, second])).toEqual([null, null]);
    expect(await fetchRecruiterAvatar('missing-token', 'application')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toContain('/career-profile');
  });

  it('loads a shared photo once for simultaneous rows', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async input =>
      String(input).endsWith('/career-profile')
        ? json({ profile: { photo: { name: 'photo.png' } } })
        : new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }));
    const results = await Promise.all([
      fetchRecruiterAvatar('photo-token', 'application'),
      fetchRecruiterAvatar('photo-token', 'application'),
    ]);
    expect(results[0]?.type).toBe('image/png');
    expect(results[0]).toBe(results[1]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('backs off after a photo disappears and checks availability for a new session', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async input =>
      String(input).endsWith('/career-profile')
        ? json({ profile: { photo: { name: 'photo.png' } } })
        : new Response(null, { status: 404 }));
    expect(await fetchRecruiterAvatar('old-session', 'application')).toBeNull();
    expect(await fetchRecruiterAvatar('old-session', 'application')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await fetchRecruiterAvatar('new-session', 'application')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
