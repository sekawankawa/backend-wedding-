import { describe, expect, it } from 'vitest';
import { summarizeOcr } from './ocr-summary.js';

describe('summarizeOcr', () => {
  it('mengembalikan tidak_tersedia bila hasil OCR kosong', () => {
    const r = summarizeOcr(null);
    expect(r.status).toBe('tidak_tersedia');
    expect(r.amountDetected).toBeNull();
    expect(r.bank).toEqual([]);
  });

  it('memetakan hasil SESUAI', () => {
    const r = summarizeOcr({
      status_validasi: 'SESUAI',
      nominal_cocok: true,
      penerima_cocok: true,
      tanggal_iso: '2026-12-20',
      kelengkapan: '7/8',
      data: {
        nominal: 5_000_000,
        penerima: 'TOKO BUNGA',
        status: 'BERHASIL',
        tanggal: '20 Des 2026',
        referensi: 'REF123',
        bank: ['BCA'],
      },
      ocr: { confidence: 91.5 },
    });
    expect(r.status).toBe('sesuai');
    expect(r.amountDetected).toBe(5_000_000);
    expect(r.amountMatches).toBe(true);
    expect(r.date).toBe('2026-12-20');
    expect(r.bank).toEqual(['BCA']);
    expect(r.confidence).toBe(91.5);
  });

  it('memetakan PERLU PEMERIKSAAN dan memakai tanggal mentah jika tanggal_iso kosong', () => {
    const r = summarizeOcr({
      status_validasi: 'PERLU PEMERIKSAAN',
      nominal_cocok: false,
      tanggal_iso: null,
      data: { nominal: 1000, tanggal: '20/12/2026', bank: [] },
    });
    expect(r.status).toBe('perlu_pemeriksaan');
    expect(r.amountMatches).toBe(false);
    expect(r.date).toBe('20/12/2026');
  });

  it('tidak membocorkan teks mentah atau gambar', () => {
    const r = summarizeOcr({
      status_validasi: 'SESUAI',
      data: { nominal: 1 },
      ocr: { raw_text: 'rahasia', confidence: 80 },
      processed_image_b64: 'AAAA',
    });
    expect(JSON.stringify(r)).not.toContain('rahasia');
    expect(JSON.stringify(r)).not.toContain('AAAA');
  });
});