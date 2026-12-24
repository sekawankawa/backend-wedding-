import { Injectable, Logger } from '@nestjs/common';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

/** Hasil layanan PCD (pcd_service/): OCR Tesseract + ekstraksi + pencocokan nominal/penerima. */
export interface ReceiptAnalysis {
  ocr: {
    raw_text: string;
    confidence: number;
    config: string;
    lang: string;
    citra_terbaik: string;
    jumlah_percobaan: number;
  };
  data: {
    nominal: number | null;
    semua_nominal: number[];
    status: 'BERHASIL' | 'GAGAL' | 'TIDAK DITEMUKAN';
    tanggal: string | null;
    waktu: string | null;
    penerima: string | null;
    pengirim: string | null;
    referensi: string | null;
    rrn: string | null;
    bank: string[];
    [key: string]: unknown;
  };
  indikator: Record<string, boolean>;
  kelengkapan: string;
  nominal_cocok: boolean | null;
  penerima_cocok: boolean | null;
  status_validasi: 'SESUAI' | 'PERLU PEMERIKSAAN';
  tanggal_iso: string | null;
  needs_review: boolean;
  preprocess: Record<string, unknown>;
  catatan: string;
  processed_image_b64?: string;
}

export interface AnalyzeExpected {
  amount?: number | null;
  /** Boleh beberapa nama dipisah "|" (pemilik rekening | nama toko). */
  name?: string | null;
}

/**
 * Klien ke layanan PCD (FastAPI). Aktif bila ML_SERVICE_URL diisi (mis. http://localhost:8001).
 * Jika layanan mati/timeout hasilnya null dan alur booking tetap berjalan (bukti tetap
 * diteruskan ke vendor untuk diperiksa manual).
 */
@Injectable()
export class ReceiptAnalysisService {
  private readonly log = new Logger(ReceiptAnalysisService.name);
  private readonly baseUrl = process.env.ML_SERVICE_URL?.replace(/\/$/, '');
  private readonly timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 120000);

  async analyze(
    filePath: string,
    mimetype: string | undefined,
    expected: AnalyzeExpected,
  ): Promise<ReceiptAnalysis | null> {
    if (!this.baseUrl) {
      this.log.warn('ML_SERVICE_URL belum diisi: bukti pembayaran tidak diproses OCR');
      return null;
    }
    try {
      const buf = await readFile(filePath);
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(buf)], { type: mimetype ?? 'image/jpeg' }), basename(filePath));
      if (expected.amount != null) form.append('expected_amount', String(expected.amount));
      if (expected.name) form.append('expected_name', expected.name);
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

  /** Simpan citra hasil preprocessing di samping file asli. */
  async saveProcessed(originalPath: string, b64?: string): Promise<string | null> {
    if (!b64) return null;
    const out = `${originalPath}.processed.png`;
    await writeFile(out, Buffer.from(b64, 'base64'));
    return out;
  }
}