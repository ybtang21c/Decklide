import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  RemoteImageDownloadError,
  fetchRemoteImage,
  prepareRemoteImages,
} from './download';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function imageResponse(bytes: Uint8Array, type: string, status = 200): Response {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Response(copy.buffer, {
    status,
    headers: { 'Content-Type': type },
  });
}

describe('fetchRemoteImage', () => {
  it('downloads, validates, hashes and names a remote image', async () => {
    const result = await fetchRemoteImage('https://example.com/a.png?x=1', {
      fetchImpl: async () => imageResponse(PNG, 'image/png'),
    });
    expect(result.url).toBe('https://example.com/a.png?x=1');
    expect(result.record).toMatchObject({
      url: 'https://example.com/a.png?x=1',
      fileName: 'a.png',
      contentType: 'image/png',
      size: PNG.byteLength,
    });
    expect(result.record.sha256).toBe(
      crypto.createHash('sha256').update(PNG).digest('hex'),
    );
    expect(await result.record.blob.arrayBuffer()).toEqual(PNG.buffer);
  });

  it('rejects MIME/magic mismatches and non-images', async () => {
    await expect(
      fetchRemoteImage('https://example.com/a.png', {
        fetchImpl: async () => imageResponse(JPEG, 'image/png'),
      }),
    ).rejects.toMatchObject({ code: 'type-mismatch' });
    await expect(
      fetchRemoteImage('https://example.com/a.png', {
        fetchImpl: async () => imageResponse(PNG, 'text/plain'),
      }),
    ).rejects.toMatchObject({ code: 'mime' });
    await expect(
      fetchRemoteImage('https://example.com/a.png', {
        fetchImpl: async () => imageResponse(new Uint8Array([1, 2, 3]), 'image/png'),
      }),
    ).rejects.toMatchObject({ code: 'magic' });
  });

  it('reports HTTP failures', async () => {
    await expect(
      fetchRemoteImage('https://example.com/missing.png', {
        fetchImpl: async () => imageResponse(PNG, 'image/png', 404),
      }),
    ).rejects.toMatchObject({ code: 'http', status: 404 });
  });

  it('enforces the byte limit from headers and streamed bodies', async () => {
    await expect(
      fetchRemoteImage('https://example.com/a.png', {
        maxBytes: 4,
        fetchImpl: async () => imageResponse(PNG, 'image/png'),
      }),
    ).rejects.toMatchObject({ code: 'too-large' });
  });

  it('aborts on timeout and external cancellation', async () => {
    const hangingFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    await expect(
      fetchRemoteImage('https://example.com/a.png', {
        timeoutMs: 5,
        fetchImpl: hangingFetch,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });

    const controller = new AbortController();
    const pending = fetchRemoteImage('https://example.com/a.png', {
      timeoutMs: 5000,
      fetchImpl: hangingFetch,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
  });
});

describe('prepareRemoteImages', () => {
  it('uses bounded concurrency, writes successes, and reports failures', async () => {
    let active = 0;
    let maxActive = 0;
    const fetchImpl: typeof fetch = async (input) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 8));
      active -= 1;
      const url = String(input);
      if (url.endsWith('bad.png')) {
        return imageResponse(JPEG, 'image/png');
      }
      return imageResponse(PNG, 'image/png');
    };
    const written: string[] = [];
    const progress: number[] = [];
    const result = await prepareRemoteImages(
      [
        'https://example.com/1.png',
        'https://example.com/bad.png',
        'https://example.com/2.png',
        'https://example.com/3.png',
        'https://example.com/1.png',
      ],
      {
        concurrency: 2,
        fetchImpl,
        writeRecord: async (record) => {
          written.push(record.url);
        },
        onProgress: (completed) => progress.push(completed),
      },
    );
    expect(maxActive).toBeLessThanOrEqual(2);
    expect(result.total).toBe(4);
    expect(result.items).toHaveLength(4);
    expect(result.items.filter((item) => item.ok)).toHaveLength(3);
    expect(result.items.find((item) => !item.ok)).toMatchObject({
      url: 'https://example.com/bad.png',
      code: 'type-mismatch',
    });
    expect(written).toHaveLength(3);
    expect(progress).toHaveLength(4);
  });

  it('stops scheduling new work after cancellation', async () => {
    const controller = new AbortController();
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    const pending = prepareRemoteImages(
      ['https://example.com/1.png', 'https://example.com/2.png'],
      {
        concurrency: 1,
        fetchImpl,
        signal: controller.signal,
        writeRecord: async () => undefined,
      },
    );
    controller.abort();
    const result = await pending;
    expect(result.cancelled).toBe(true);
    expect(result.items.length).toBeGreaterThanOrEqual(1);
    expect(result.items.every((item) => !item.ok && item.code === 'aborted')).toBe(true);
  });

  it('reports cache write failures without losing other successes', async () => {
    const result = await prepareRemoteImages(
      ['https://example.com/1.png'],
      {
        fetchImpl: async () => imageResponse(PNG, 'image/png'),
        writeRecord: async () => {
          throw new Error('quota exceeded');
        },
      },
    );
    expect(result.items[0]).toMatchObject({
      ok: false,
      code: 'write',
    });
    expect(result.items[0].error).toContain('quota exceeded');
  });
});
