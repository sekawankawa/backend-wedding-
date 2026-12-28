import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OLD_ENV = process.env.ML_SERVICE_URL;

async function load(url?: string) {
  if (url) process.env.ML_SERVICE_URL = url;
  else delete process.env.ML_SERVICE_URL;
  vi.resetModules();
  const mod = await import('./receipt-analysis.service.js');
  return new mod.ReceiptAnalysisService();
}

describe('ReceiptAnalysisService', () => {
  let dir: string;
  let file: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'receipt-'));
    file = join(dir, 'bukti.jpg');
    await writeFile(file, Buffer.from([1, 2, 3]));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (OLD_ENV === undefined) delete process.env.ML_SERVICE_URL;
    else process.env.ML_SERVICE_URL = OLD_ENV;
    await rm(dir, { recursive: true, force: true });
  });

  it('mengembalikan null tanpa memanggil jaringan bila ML_SERVICE_URL kosong', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const svc = await load();
    expect(await svc.analyze(file, 'image/jpeg', { amount: 1000 })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('mengirim form ke /analyze-receipt dan mengembalikan JSON', async () => {
    const body = { status_validasi: 'SESUAI', needs_review: false };
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    const svc = await load('http://localhost:8001/');
    const res = await svc.analyze(file, 'image/jpeg', { amount: 5000, name: 'Toko|Pemilik' });
    expect(res).toEqual(body);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:8001/analyze-receipt');
    const form = init.body as FormData;
    expect(form.get('expected_amount')).toBe('5000');
    expect(form.get('expected_name')).toBe('Toko|Pemilik');
  });

  it('mengembalikan null bila layanan membalas error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('boom', { status: 500 }));
    const svc = await load('http://localhost:8001');
    expect(await svc.analyze(file, 'image/jpeg', {})).toBeNull();
  });

  it('mengembalikan null bila layanan mati atau timeout', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));
    const svc = await load('http://localhost:8001');
    expect(await svc.analyze(file, 'image/jpeg', {})).toBeNull();
  });

  it('saveProcessed menulis PNG di samping file asli, atau null tanpa data', async () => {
    const svc = await load('http://localhost:8001');
    expect(await svc.saveProcessed(file, undefined)).toBeNull();
    const out = await svc.saveProcessed(file, Buffer.from('png').toString('base64'));
    expect(out).toBe(`${file}.processed.png`);
    expect((await readFile(out!)).toString()).toBe('png');
  });
});