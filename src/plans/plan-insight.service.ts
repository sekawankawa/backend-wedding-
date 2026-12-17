import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WeddingPlan } from './entities/wedding-plan.entity.js';
import { type MatchedItem, type MatchedPackage, PlanMatchService } from './plan-match.service.js';
import { PlansService } from './plans.service.js';

export interface PlanSummary {
  source: 'ml' | 'rules';
  estimatedCost: number | null;
  daysLeft: number | null;
  summary: string;
  highlights: string[];
}

// Perkiraan kasar per tamu (Rp) untuk mode aturan. Ganti dengan model ML kalau sudah ada.
const PER_GUEST: Record<string, number> = {
  rumah: 150_000,
  gedung: 400_000,
  hotel: 450_000,
  outdoor: 300_000,
  hybrid: 350_000,
};
const DEFAULT_PER_GUEST = 300_000;

const rupiah = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

@Injectable()
export class PlanInsightService {
  private readonly logger = new Logger(PlanInsightService.name);

  constructor(
    @InjectRepository(WeddingPlan) private readonly plans: Repository<WeddingPlan>,
    private readonly match: PlanMatchService,
    private readonly plansService: PlansService,
  ) {}

  private loadWithAi(planId: string) {
    return this.plans
      .createQueryBuilder('p')
      .addSelect('p.aiResult')
      .where('p.id = :planId', { planId })
      .getOneOrFail();
  }

  /** GET /plans/:id/insight  (?refresh=true memaksa hitung ulang ringkasan) */
  async get(userId: string, planId: string, refresh = false) {
    await this.plansService.assertMember(userId, planId);
    const plan = await this.loadWithAi(planId);

    const input = {
      weddingDate: plan.weddingDate,
      guestCount: plan.guestCount,
      totalBudget: plan.totalBudget,
      venueType: plan.venueType,
      concept: plan.concept,
      dreamTheme: plan.dreamTheme,
      dreamNotes: plan.dreamNotes,
    };
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');

    // Daftar paket selalu segar: mitra bisa mengubah harga atau menonaktifkan paket kapan saja.
    const packages = await this.match.rank(plan, { limit: 5 });

    if (!refresh && plan.aiResult && plan.aiInputHash === hash) {
      return { ...plan.aiResult, packages, generatedAt: plan.aiGeneratedAt, cached: true };
    }

    const summary = await this.summarize(plan, input);
    const generatedAt = new Date();

    plan.aiResult = summary as unknown as Record<string, unknown>;
    plan.aiInputHash = hash;
    plan.aiGeneratedAt = generatedAt;
    await this.plans.save(plan);

    return { ...summary, packages, generatedAt, cached: false };
  }

  /** GET /plans/:id/matches */
  async matches(
    userId: string,
    planId: string,
    limit = 10,
    type: 'package' | 'item' = 'package',
    categoryId?: string,
    minScore?: number,
    ignoreBudget = false,
  ): Promise<MatchedPackage[] | MatchedItem[]> {
    await this.plansService.assertMember(userId, planId);
    const plan = await this.plans.findOneOrFail({ where: { id: planId } });
    const n = Math.min(Math.max(limit, 1), 30);
    return type === 'item'
      ? this.match.rankItems(plan, {
          limit: n,
          categoryId,
          ignoreBudget,
          ...(minScore !== undefined && { minScore }),
        })
      : this.match.rank(plan, { limit: n, minScore: minScore ?? 40, ignoreBudget });
  }

  private async summarize(plan: WeddingPlan, input: Record<string, unknown>): Promise<PlanSummary> {
    const ml = await this.callMl(input);

    const type = (plan.venueType ?? plan.concept ?? '').toLowerCase();
    const ruleCost = plan.guestCount ? (PER_GUEST[type] ?? DEFAULT_PER_GUEST) * plan.guestCount : null;
    const estimatedCost = ml?.estimatedCost ?? ruleCost;

    const daysLeft = plan.weddingDate
      ? Math.ceil((new Date(`${plan.weddingDate}T00:00:00+07:00`).getTime() - Date.now()) / 86_400_000)
      : null;

    const highlights: string[] = ml?.highlights ? [...ml.highlights] : [];
    if (!ml) {
      if (daysLeft !== null) highlights.push(`Tersisa ${daysLeft} hari menuju hari bahagia`);
      if (plan.dreamTheme) highlights.push(`Tema impian: ${plan.dreamTheme}`);
      if (plan.totalBudget > 0 && estimatedCost && estimatedCost > plan.totalBudget) {
        highlights.push(`Perkiraan biaya melebihi anggaran sekitar ${rupiah(estimatedCost - plan.totalBudget)}`);
      }
    }

    const summary =
      ml?.summary ??
      (estimatedCost
        ? `Untuk ${plan.guestCount} tamu${plan.city ? ` di ${plan.city}` : ''}, perkiraan biaya pernikahanmu sekitar ${rupiah(estimatedCost)}.`
        : 'Lengkapi jumlah tamu dan tanggal agar kami bisa memperkirakan biaya dan merekomendasikan paket.');

    return {
      source: ml ? 'ml' : 'rules',
      estimatedCost: estimatedCost ? Math.round(estimatedCost) : null,
      daysLeft,
      summary,
      highlights,
    };
  }

  /**
   * Opsional: model perkiraan biaya. Aktif kalau ML_API_URL diisi.
   * POST body: input rencana, balas: { estimatedCost?: number, summary?: string, highlights?: string[] }
   */
  private async callMl(
    input: Record<string, unknown>,
  ): Promise<{ estimatedCost: number | null; summary?: string; highlights?: string[] } | null> {
    const url = process.env.ML_API_URL;
    if (!url) return null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`ML API ${res.status}`);
      const j = (await res.json()) as Record<string, unknown>;
      return {
        estimatedCost: typeof j.estimatedCost === 'number' ? j.estimatedCost : null,
        summary: typeof j.summary === 'string' ? j.summary : undefined,
        highlights: Array.isArray(j.highlights) ? j.highlights.map(String) : undefined,
      };
    } catch (err) {
      this.logger.warn(`ML API gagal, memakai aturan sederhana: ${(err as Error).message}`);
      return null;
    }
  }
}