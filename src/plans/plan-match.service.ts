import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VerificationStatus } from '../common/enums/index.js';
import { Package } from '../vendors/entities/package.entity.js';
import { ServiceItem } from '../vendors/entities/service-item.entity.js';
import { WeddingPlan } from './entities/wedding-plan.entity.js';

export const AI_LABEL = 'Recommendation by AI';

export interface MatchedPackage {
  id: string;
  name: string;
  price: number;
  priceUnit: string | null;
  concept: string | null;
  tags: string[];
  imageUrl: string | null;
  matchScore: number; // 0–100
  reasons: string[];
  aiRecommended: true;
  label: string;
  vendor: { id: string; storeName: string; city: string; isWo: boolean; ratingAvg: number };
  minGuests: number | null;
  maxGuests: number | null;
  description: string | null;
  facilities: string[];
}

export interface MatchedItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  unit: string | null;
  category: { id: string; name: string };
  matchScore: number;
  reasons: string[];
  aiRecommended: true;
  label: string;
  vendor: { id: string; storeName: string; city: string; isWo: boolean; ratingAvg: number };
}

const STOP = new Set(['dan', 'yang', 'untuk', 'dengan', 'dari', 'paket', 'pernikahan', 'wedding', 'the']);
const tokens = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOP.has(t)),
  );
const jaccard = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let common = 0;
  a.forEach((t) => b.has(t) && common++);
  return common / (a.size + b.size - common);
};

@Injectable()
export class PlanMatchService {
  private readonly logger = new Logger(PlanMatchService.name);

  constructor(
    @InjectRepository(Package) private readonly packages: Repository<Package>,
    @InjectRepository(ServiceItem) private readonly serviceItems: Repository<ServiceItem>,
  ) {}

  /** Paket paling cocok dengan rencana, urut skor tertinggi. */
  async rank(
    plan: WeddingPlan,
    opts: { limit?: number; minScore?: number; ignoreBudget?: boolean } = {},
  ): Promise<MatchedPackage[]> {
    const { limit = 5, minScore = 40, ignoreBudget = false } = opts;

    const qb = this.packages
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.vendor', 'v')
      .leftJoinAndSelect('p.packageItems', 'pi')
      .leftJoinAndSelect('pi.serviceItem', 'si')
      .where('p.isActive = true')
      .andWhere('v.verificationStatus = :active', { active: VerificationStatus.ACTIVE })
      .andWhere('v.deletedAt IS NULL');
    if (!ignoreBudget && plan.totalBudget > 0) {
      qb.andWhere('p.price <= :cap', { cap: plan.totalBudget * 1.1 });
    }

    // take() (bukan limit()) supaya benar walau ada join one-to-many
    const candidates = await qb.take(300).getMany();

    const ml = await this.callMl(plan, candidates);
    const scored = candidates.map((p) => {
      const rule = this.score(plan, p);
      const m = ml?.get(p.id);
      return {
        p,
        score: m ? Math.round(m.score) : rule.score,
        reasons: m?.reasons?.length ? m.reasons : rule.reasons,
      };
    });

    return scored
      .filter((s) => s.score >= minScore)
      .sort(
        (a, b) =>
          b.score - a.score ||
          Number(b.p.vendor.isWo) - Number(a.p.vendor.isWo) ||
          Number(b.p.vendor.ratingAvg) - Number(a.p.vendor.ratingAvg),
      )
      .slice(0, limit)
      .map(({ p, score, reasons }) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        priceUnit: p.priceUnit ?? null,
        concept: p.concept ?? null,
        tags: p.tags ?? [],
        imageUrl: p.imageUrl ?? null,
        matchScore: score,
        reasons,
        aiRecommended: true as const,
        label: AI_LABEL,
        vendor: {
          id: p.vendor.id,
          storeName: p.vendor.storeName,
          city: p.vendor.city,
          isWo: p.vendor.isWo,
          ratingAvg: Number(p.vendor.ratingAvg),
        },
        minGuests: p.minGuests ?? null,
        maxGuests: p.maxGuests ?? null,
        description: p.description ?? null,
        facilities: Array.from(
          new Set(
            (p.packageItems ?? [])
              .map((i) => i.serviceItem?.name?.trim())
              .filter((n): n is string => Boolean(n)),
          ),
        ),
      }));
  }

  /** Layanan satuan paling cocok. Item tidak punya konsep/kapasitas, jadi: anggaran (50) + tema (50). */
  async rankItems(
    plan: WeddingPlan,
    opts: { limit?: number; minScore?: number; categoryId?: string; ignoreBudget?: boolean } = {},
  ): Promise<MatchedItem[]> {
    const { limit = 5, minScore = 30, categoryId, ignoreBudget = false } = opts;

    const qb = this.serviceItems
      .createQueryBuilder('i')
      .innerJoinAndSelect('i.vendor', 'v')
      .innerJoinAndSelect('i.category', 'c')
      .where('i.isActive = true')
      .andWhere('v.verificationStatus = :active', { active: VerificationStatus.ACTIVE })
      .andWhere('v.deletedAt IS NULL');
    if (categoryId) qb.andWhere('i.categoryId = :categoryId', { categoryId });
    // satu item tidak mungkin lebih mahal dari seluruh anggaran (kecuali ignoreBudget)
    if (!ignoreBudget && plan.totalBudget > 0) qb.andWhere('i.price <= :cap', { cap: plan.totalBudget });

    const candidates = await qb.take(300).getMany();
    const planTok = tokens(`${plan.dreamTheme ?? ''} ${plan.dreamNotes ?? ''}`);

    return candidates
      .map((i) => {
        const reasons: string[] = [];
        let s = 0;
        const price = Number(i.price);

        // Anggaran (50): makin murah relatif terhadap anggaran, makin aman
        if (plan.totalBudget > 0) {
          const ratio = price / plan.totalBudget;
          if (ratio <= 0.3) {
            s += 50;
            reasons.push('Harga ringan untuk anggaranmu');
          } else if (ratio <= 0.6) {
            s += 35;
          } else {
            s += 20;
          }
        } else {
          s += 25;
        }

        // Tema dan dream (50)
        if (!planTok.size) {
          s += 25;
        } else {
          const itemTok = tokens(`${i.name} ${i.description ?? ''} ${i.category?.name ?? ''}`);
          const sim = Math.min(1, jaccard(planTok, itemTok) * 3);
          s += 50 * sim;
          if (sim > 0.3) reasons.push('Cocok dengan tema impianmu');
        }
        return { i, score: Math.min(100, Math.round(s)), reasons };
      })
      .filter((x) => x.score >= minScore)
      .sort(
        (a, b) =>
          b.score - a.score ||
          Number(b.i.vendor.isWo) - Number(a.i.vendor.isWo) ||
          Number(b.i.vendor.ratingAvg) - Number(a.i.vendor.ratingAvg),
      )
      .slice(0, limit)
      .map(({ i, score, reasons }) => ({
        id: i.id,
        name: i.name,
        description: i.description ?? null,
        price: Number(i.price),
        unit: i.unit ?? null,
        category: { id: i.category.id, name: i.category.name },
        matchScore: score,
        reasons,
        aiRecommended: true as const,
        label: AI_LABEL,
        vendor: {
          id: i.vendor.id,
          storeName: i.vendor.storeName,
          city: i.vendor.city,
          isWo: i.vendor.isWo,
          ratingAvg: Number(i.vendor.ratingAvg),
        },
      }));
  }

  /** Skor aturan (cadangan kalau ML tidak aktif): 4 komponen, total 100. */
  private score(plan: WeddingPlan, p: Package): { score: number; reasons: string[] } {
    const reasons: string[] = [];
    let s = 0;
    const price = Number(p.price);

    // Anggaran (30)
    if (plan.totalBudget > 0) {
      const ratio = price / plan.totalBudget;
      if (ratio <= 1) {
        s += 30;
        reasons.push('Sesuai anggaran');
      } else if (ratio <= 1.1) {
        s += 15;
        reasons.push('Sedikit di atas anggaran');
      }
    } else {
      s += 15;
    }

    // Jumlah tamu (25)
    const g = plan.guestCount;
    if (!g) {
      s += 12;
    } else {
      const okMin = !p.minGuests || g >= p.minGuests;
      const okMax = !p.maxGuests || g <= p.maxGuests;
      if (okMin && okMax) {
        s += 25;
        reasons.push(`Kapasitas pas untuk ${g} tamu`);
      } else {
        const near = (p.maxGuests && g <= p.maxGuests * 1.2) || (p.minGuests && g >= p.minGuests * 0.8);
        if (near) s += 12;
      }
    }

    // Venue atau konsep (25)
    const wanted = [plan.venueType, plan.concept].filter(Boolean).map((x) => x!.toLowerCase());
    const pc = p.concept?.toLowerCase();
    if (!wanted.length) {
      s += 12;
    } else if (!pc) {
      s += 10;
    } else if (wanted.includes(pc)) {
      s += 25;
      reasons.push(`Konsep ${p.concept} sesuai`);
    }

    // Tema dan dream (20), catatan opsional ikut dihitung di sini
    const planTok = tokens(`${plan.dreamTheme ?? ''} ${plan.dreamNotes ?? ''}`);
    if (!planTok.size) {
      s += 10;
    } else {
      const itemNames = (p.packageItems ?? []).map((i) => i.serviceItem?.name ?? '').join(' ');
      const pkgTok = tokens(`${(p.tags ?? []).join(' ')} ${p.name} ${p.description ?? ''} ${itemNames}`);
      const sim = Math.min(1, jaccard(planTok, pkgTok) * 3); // jaccard biasanya kecil → naikkan skalanya
      s += 20 * sim;
      if (sim > 0.3) reasons.push('Cocok dengan tema impianmu');
    }

    return { score: Math.min(100, Math.round(s)), reasons };
  }

  /**
   * Opsional: skor dari model ML. Aktif kalau ML_MATCH_URL diisi.
   * POST body: { plan: {...}, packages: [{ id, price, minGuests, maxGuests, concept, tags, text }] }
   * balas: { scores: [{ id, score (0–100), reasons?: string[] }] }
   */
  private async callMl(plan: WeddingPlan, list: Package[]) {
    const url = process.env.ML_MATCH_URL;
    if (!url || !list.length) return null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: {
            weddingDate: plan.weddingDate,
            guestCount: plan.guestCount,
            totalBudget: plan.totalBudget,
            venueType: plan.venueType,
            concept: plan.concept,
            dreamTheme: plan.dreamTheme,
            dreamNotes: plan.dreamNotes,
          },
          packages: list.map((p) => ({
            id: p.id,
            price: Number(p.price),
            minGuests: p.minGuests,
            maxGuests: p.maxGuests,
            concept: p.concept,
            tags: p.tags ?? [],
            text: `${p.name} ${p.description ?? ''}`,
          })),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`ML match ${res.status}`);
      const j = (await res.json()) as { scores?: { id: string; score: number; reasons?: string[] }[] };
      return new Map((j.scores ?? []).map((x) => [x.id, x]));
    } catch (err) {
      this.logger.warn(`ML match gagal, memakai skor aturan: ${(err as Error).message}`);
      return null;
    }
  }
}