import { describe, expect, it, vi } from 'vitest';
import type { WeddingPlan } from './entities/wedding-plan.entity.js';
import { PlanMatchService } from './plan-match.service.js';

const plan = {
  totalBudget: 50_000_000,
  guestCount: 200,
  venueType: 'Hotel',
  concept: null,
  dreamTheme: 'rustic garden outdoor',
  dreamNotes: null,
} as unknown as WeddingPlan;

const pkg = (over: Record<string, unknown>) => ({
  id: 'p1',
  name: 'Paket Rustic Garden',
  description: 'dekorasi rustic',
  price: 40_000_000,
  priceUnit: null,
  concept: 'Hotel',
  tags: ['rustic', 'garden'],
  imageUrl: null,
  minGuests: 100,
  maxGuests: 300,
  packageItems: [],
  vendor: { id: 'v1', storeName: 'Toko', city: 'Bandung', isWo: false, ratingAvg: 4.5 },
  ...over,
});

function makeService(rows: unknown[]) {
  const qb: any = {
    innerJoinAndSelect: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(rows),
  };
  const repo = { createQueryBuilder: vi.fn().mockReturnValue(qb) };
  const svc = new PlanMatchService(repo as never, repo as never);
  return Object.assign(svc, { qb });
}

describe('PlanMatchService', () => {
  it('memberi skor tinggi untuk paket yang cocok di semua komponen', async () => {
    const res = await makeService([pkg({})]).rank(plan);
    expect(res).toHaveLength(1);
    expect(res[0].matchScore).toBeGreaterThanOrEqual(90);
    expect(res[0].label).toBe('Recommendation by AI');
  });

  it('menyaring paket dengan skor di bawah minimum', async () => {
    const bad = pkg({
      id: 'p2',
      price: 54_000_000,
      minGuests: 500,
      maxGuests: 800,
      concept: 'Rumah',
      tags: [],
      name: 'Lain',
      description: '',
    });
    const res = await makeService([bad]).rank(plan, { minScore: 80 });
    expect(res).toHaveLength(0);
  });

  it('mengurutkan skor tertinggi dulu dan WO menang saat seri', async () => {
    const a = pkg({ id: 'a' });
    const b = pkg({ id: 'b', vendor: { id: 'v2', storeName: 'WO', city: 'Bandung', isWo: true, ratingAvg: 4 } });
    const res = await makeService([a, b]).rank(plan);
    expect(res.map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('ignoreBudget=true tidak memasang batas harga', async () => {
    const svc = makeService([pkg({ id: 'mahal', price: 90_000_000 })]);
    const res = await svc.rank(plan, { ignoreBudget: true, minScore: 0 });
    const capCalled = svc.qb.andWhere.mock.calls.some((c: unknown[]) => String(c[0]).includes(':cap'));
    expect(capCalled).toBe(false);
    expect(res[0].id).toBe('mahal');
  });

  it('tanpa ignoreBudget batas harga 110% dipasang', async () => {
    const svc = makeService([pkg({})]);
    await svc.rank(plan);
    const capCalled = svc.qb.andWhere.mock.calls.some((c: unknown[]) => String(c[0]).includes(':cap'));
    expect(capCalled).toBe(true);
  });

  it('rankItems mengurutkan layanan satuan berdasarkan skor', async () => {
    const item = {
      id: 'i1',
      name: 'Dekorasi rustic garden',
      description: null,
      price: 5_000_000,
      unit: 'paket',
      category: { id: 'c1', name: 'Dekorasi' },
      vendor: { id: 'v1', storeName: 'Toko', city: 'Bandung', isWo: false, ratingAvg: 4 },
    };
    const res = await makeService([item]).rankItems(plan);
    expect(res[0].id).toBe('i1');
    expect(res[0].matchScore).toBeGreaterThanOrEqual(30);
  });
});