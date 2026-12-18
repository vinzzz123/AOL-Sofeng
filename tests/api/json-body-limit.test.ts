import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readValidatedJson } from '@/app/api/_lib/http';
import { API_LIMITS } from '@/config/constants';

const schema = z.object({ description: z.string() });
const url = 'http://localhost/api/test';

function chunkedRequest(totalBytes: number): Request {
  // Body stream tanpa Content-Length, seperti unggahan chunked.
  const chunk = new TextEncoder().encode('a'.repeat(16 * 1024));
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      controller.enqueue(chunk);
      sent += chunk.byteLength;
    },
  });
  return new Request(url, { method: 'POST', body, duplex: 'half' } as RequestInit);
}

describe('readValidatedJson: batas ukuran body (keamanan, GHSA-mrhx-c7xc-m3w5)', () => {
  it('menerima body JSON normal di bawah batas', async () => {
    const req = new Request(url, { method: 'POST', body: JSON.stringify({ description: 'Jalan berlubang' }) });
    const result = await readValidatedJson(req, schema);
    expect(result.ok).toBe(true);
  });

  it('menolak dengan 413 bila Content-Length melebihi batas, tanpa membaca body', async () => {
    const big = JSON.stringify({ description: 'x'.repeat(API_LIMITS.maxJsonBodyBytes) });
    const req = new Request(url, { method: 'POST', body: big, headers: { 'content-length': String(big.length) } });
    const result = await readValidatedJson(req, schema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(413);
      expect((await result.response.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
    }
  });

  it('menolak dengan 413 body chunked tanpa Content-Length yang melebihi batas', async () => {
    const result = await readValidatedJson(chunkedRequest(API_LIMITS.maxJsonBodyBytes * 4), schema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(413);
  });

  it('tetap mengembalikan INVALID_JSON untuk body kecil yang bukan JSON', async () => {
    const req = new Request(url, { method: 'POST', body: 'bukan json' });
    const result = await readValidatedJson(req, schema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect((await result.response.json()).error.code).toBe('INVALID_JSON');
  });
});
