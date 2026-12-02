import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlansService } from '../plans/plans.service.js';
import type { CreateContributionDto } from './dto/create-contribution.dto.js';
import { SavingsContribution } from './entities/savings-contribution.entity.js';
import { SavingsGoal } from './entities/savings-goal.entity.js';

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Satu tabungan bersama per rencana. Hanya pencatatan, tidak ada deposit atau pemindahan uang.
 * Baris SavingsGoal dibuat otomatis saat pertama dipakai dan berperan sebagai "buku catatan".
 */
@Injectable()
export class SavingsService {
  constructor(
    @InjectRepository(SavingsGoal) private readonly goals: Repository<SavingsGoal>,
    @InjectRepository(SavingsContribution) private readonly contributions: Repository<SavingsContribution>,
    private readonly plansService: PlansService,
  ) {}

  /** Layar Tabungan Bersama: total, jumlah pencatat, dan riwayat pencatatan. */
  async get(userId: string, planId: string) {
    const plan = await this.plansService.assertMember(userId, planId);
    const goal = await this.getOrCreateGoal(planId);

    // total menjumlahkan semua tabungan milik rencana ini, termasuk data lama yang pernah dibuat banyak target
    const rows = await this.contributions.find({
      where: { goal: { planId } },
      relations: { user: true },
      order: { contributedAt: 'DESC', createdAt: 'DESC' },
    });

    return {
      id: goal.id,
      planId,
      title: `Tabungan pernikahan ${plan.title}`,
      total: round(rows.reduce((sum, c) => sum + c.amount, 0)),
      contributorCount: new Set(rows.map((c) => c.userId)).size,
      entryCount: rows.length,
      history: rows.map((c) => {
        const name = c.user.nickname ?? c.user.name;
        return {
          id: c.id,
          amount: c.amount,
          contributedAt: c.contributedAt,
          description: c.description,
          by: { id: c.user.id, name, initial: name.trim().charAt(0).toUpperCase() },
          isMe: c.userId === userId,
        };
      }),
    };
  }

  async addContribution(userId: string, dto: CreateContributionDto) {
    await this.plansService.assertMember(userId, dto.planId);
    const goal = await this.getOrCreateGoal(dto.planId);
    await this.contributions.save(
      this.contributions.create({
        goalId: goal.id,
        userId,
        amount: dto.amount,
        contributedAt: dto.contributedAt ? new Date(dto.contributedAt) : new Date(),
        description: dto.description ?? null,
      }),
    );
    return this.get(userId, dto.planId);
  }

  async removeContribution(userId: string, id: string) {
    const contribution = await this.contributions.findOne({ where: { id }, relations: { goal: true } });
    if (!contribution) throw new NotFoundException('Catatan tabungan tidak ditemukan');
    await this.plansService.assertMember(userId, contribution.goal.planId);
    if (contribution.userId !== userId) {
      throw new ForbiddenException('Hanya pencatat yang dapat menghapus catatan ini');
    }
    await this.contributions.remove(contribution);
  }

  /** Mengambil buku tabungan tertua milik rencana, atau membuatnya jika belum ada. */
  private async getOrCreateGoal(planId: string) {
    const existing = await this.goals.findOne({ where: { planId }, order: { createdAt: 'ASC' } });
    if (existing) return existing;
    return this.goals.save(
      this.goals.create({ planId, title: 'Tabungan Bersama', targetAmount: 0, useTotalBudget: false }),
    );
  }
}