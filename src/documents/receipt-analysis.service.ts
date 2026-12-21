import { Injectable, Logger } from '@nestjs/common';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

export interface ReceiptAnalysis {
  ocr: {
    raw_text: string;
    confidence: number;
    lang: string;
    amount: number | null;
    amount_format_ok: boolean;
    date: string | null;
    reference: string | null;
    bank: string | null;
    recipient: string | null;
    account_number: string | null;
    status_success: boolean;
  };
  preprocess: Record<string, unknown>;
  authenticity: {
    label: 'asli' | 'palsu';
    probability_fake: number;
    risk: 'rendah' | 'sedang' | 'tinggi';
    method: 'model' | 'heuristic';
    reasons: string[];
  };
  checks: { key: string; label: string; passed: boolean; detail: string }[];
  needs_review: boolean;
  processed_image_b64?: string;
}

export interface AnalyzeExpected {
  amount?: number | null;
  account?: string | null;
  name?: string | null;
  notBefore?: Date | null;
}

/**
 * Klien ke layanan PCD (FastAPI): OCR + deteksi manipulasi bukti transfer.
 * Aktif bila ML_SERVICE_URL diisi (mis. http://localhost:8001). Jika layanan mati/timeout,
 * hasilnya null dan alur booking tetap berjalan seperti biasa.
 */
@Injectable()
export class ReceiptAnalysisService {
  private readonly log = new Logger(ReceiptAnalysisService.name);
  private readonly baseUrl = process.env.ML_SERVICE_URL?.replace(/\/$/, '');
  private readonly timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 30000);

  async analyze(
    filePath: string,
    mimetype: string | undefined,
    expected: AnalyzeExpected,
  ): Promise<ReceiptAnalysis | null> {
    if (!this.baseUrl) return null;
    try {
      const buf = await readFile(filePath);
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(buf)], { type: mimetype ?? 'image/jpeg' }), basename(filePath));
      if (expected.amount != null) form.append('expected_amount', String(expected.amount));
      if (expected.account) form.append('expected_account', expected.account);
      if (expected.name) form.append('expected_name', expected.name);
      if (expected.notBefore) form.append('not_before', expected.notBefore.toISOString());
      form.append('include_processed', 'true');

      const res = await fetch(`${this.baseUrl}/analyze-receipt`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) {
        this.log.warn(`Layanan PCD membalas ${res.status}: ${(await res.text()).slice(0, 200)}`);
        return null;
      }
      return (await res.json()) as ReceiptAnalysis;
    } catch (err) {
      this.log.warn(`Analisis bukti transfer gagal: ${(err as Error).message}`);
      return null;
    }
  }

  /** Simpan gambar hasil preprocessing di samping file asli. */
  async saveProcessed(originalPath: string, b64?: string): Promise<string | null> {
    if (!b64) return null;
    const out = `${originalPath}.processed.png`;
    await writeFile(out, Buffer.from(b64, 'base64'));
    return out;
  }
}
