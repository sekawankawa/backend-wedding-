import type { ReceiptAnalysis } from './receipt-analysis.service.js';

export interface OcrSummary {
  /** tidak_tersedia = layanan OCR tidak aktif / gagal saat bukti diunggah */
  status: 'sesuai' | 'perlu_pemeriksaan' | 'tidak_tersedia';
  amountDetected: number | null;
  amountMatches: boolean | null;
  recipientDetected: string | null;
  recipientMatches: boolean | null;
  transferStatus: string | null;
  date: string | null;
  reference: string | null;
  bank: string[];
  completeness: string | null;
  confidence: number | null;
}

/** Ringkasan hasil OCR yang aman dikirim ke aplikasi (tanpa teks mentah/gambar). */
export function summarizeOcr(result: Record<string, unknown> | null | undefined): OcrSummary {
  if (!result) {
    return {
      status: 'tidak_tersedia',
      amountDetected: null,
      amountMatches: null,
      recipientDetected: null,
      recipientMatches: null,
      transferStatus: null,
      date: null,
      reference: null,
      bank: [],
      completeness: null,
      confidence: null,
    };
  }
  const r = result as unknown as ReceiptAnalysis;
  return {
    status: r.status_validasi === 'SESUAI' ? 'sesuai' : 'perlu_pemeriksaan',
    amountDetected: r.data?.nominal ?? null,
    amountMatches: r.nominal_cocok ?? null,
    recipientDetected: r.data?.penerima ?? null,
    recipientMatches: r.penerima_cocok ?? null,
    transferStatus: r.data?.status ?? null,
    date: r.tanggal_iso ?? r.data?.tanggal ?? null,
    reference: r.data?.referensi ?? null,
    bank: r.data?.bank ?? [],
    completeness: r.kelengkapan ?? null,
    confidence: r.ocr?.confidence ?? null,
  };
}