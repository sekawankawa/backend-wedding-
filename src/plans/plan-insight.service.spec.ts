import { describe, expect, it, vi } from 'vitest';
import { PlanInsightService } from './plan-insight.service.js';

const plan: any = {
  id: 'pl1', weddingDate: null, guestCount: 100, totalBudget: 50_000_000,
  venueType: 'hotel', concept: null, dreamTheme: 'rustic', dreamNotes: null,
  city: 'Bandung', aiResult: null, aiInputHash: null, aiGeneratedAt: null,
};

function setup() {
  const qb: any = {
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getOneOrFail: vi.fn().mockResolvedValue({ ...plan }),
  };
  const plans = {
    createQueryBuilder: vi.fn().mockReturnValue(qb),
    findOneOrFail: vi.fn().mockResolvedValue({ ...plan }),
    save: vi.fn().mockImplementation(async (p) => p),
  };
  const match = { rank: vi.fn().mockResolvedValue([]), rankItems: vi.fn().mockResolvedValue([]) };
  const plansService = { assertMember: vi.fn().mockResolvedValue(undefined) };
  return { svc: new PlanInsightService(plans as never, match as never, plansService as never), plans, match };
}

describe('PlanInsightService', () => {
  it('menghitung perkiraan biaya dengan aturan dan menyimpan cache', async () => {
    delete process.env.ML_API_URL;
    const { svc, plans } = setup();
    const res: any = await svc.get('u1', 'pl1');
    expect(res.source).toBe('rules');
    expect(res.estimatedCost).toBe(450_000 * 100); // hotel × 100 tamu
    expect(res.cached).toBe(false);
    expect(plans.save).toHaveBeenCalledOnce();
  });

  it('matches() memanggil rankItems untuk type=item', async () => {
    const { svc, match } = setup();
    await svc.matches('u1', 'pl1', 5, 'item');
    expect(match.rankItems).toHaveBeenCalled();
    expect(match.rank).not.toHaveBeenCalled();
  });

  it('matches() membatasi limit maksimal 30', async () => {
    const { svc, match } = setup();
    await svc.matches('u1', 'pl1', 999);
    expect(match.rank).toHaveBeenCalledWith(expect.anything(), { limit: 30, minScore: 40, ignoreBudget: false });
  });
});