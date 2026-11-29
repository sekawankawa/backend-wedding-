import { DealStatus, ReceiptValidation } from '../common/enums/index.js';
import type { Receipt } from '../documents/entities/receipt.entity.js';
import type { Deal } from '../deals/entities/deal.entity.js';

export type BookingState =
  | 'menunggu_validasi_tanggal'
  | 'tanggal_disetujui'
  | 'tanggal_ditolak'
  | 'menunggu_verifikasi_pembayaran'
  | 'bukti_ditolak'
  | 'terkonfirmasi'
  | 'dibatalkan';

export const STEP_LABELS = ['Pengajuan', 'Validasi tanggal', 'Verifikasi pembayaran', 'Terkonfirmasi'];

export function resolveState(deal: Deal, receipt?: Receipt | null): BookingState {
  if (deal.status === DealStatus.CONFIRMED || deal.confirmedAt) return 'terkonfirmasi';
  if (deal.status === DealStatus.CANCELLED) return 'dibatalkan';
  if (deal.status === DealStatus.PENDING) return 'menunggu_validasi_tanggal';
  if (deal.status === DealStatus.REJECTED) return 'tanggal_ditolak';
  if (!receipt) return 'tanggal_disetujui';
  if (receipt.validationStatus === ReceiptValidation.REJECTED) return 'bukti_ditolak';
  return 'menunggu_verifikasi_pembayaran';
}

const STEP_INDEX: Record<BookingState, number> = {
  menunggu_validasi_tanggal: 1,
  tanggal_ditolak: 1,
  tanggal_disetujui: 2,
  menunggu_verifikasi_pembayaran: 2,
  bukti_ditolak: 2,
  terkonfirmasi: 4,
  dibatalkan: 1,
};

const FAILED: BookingState[] = ['tanggal_ditolak', 'bukti_ditolak', 'dibatalkan'];

/** Empat langkah stepper: done / current / failed / pending. */
export function buildSteps(state: BookingState) {
  const idx = STEP_INDEX[state];
  return STEP_LABELS.map((label, i) => ({
    label,
    status: i < idx ? 'done' : i === idx ? (FAILED.includes(state) ? 'failed' : 'current') : 'pending',
  }));
}