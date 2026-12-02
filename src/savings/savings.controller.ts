import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { CreateContributionDto } from './dto/create-contribution.dto.js';
import { SavingsService } from './savings.service.js';

@ApiTags('savings')
@ApiBearerAuth()
@Roles(Role.USER)
@Controller('savings')
export class SavingsController {
  constructor(private readonly savingsService: SavingsService) {}

  /** Layar Tabungan Bersama: GET /savings?planId=... */
  @Get()
  get(@CurrentUser() user: AuthUser, @Query('planId', ParseUUIDPipe) planId: string) {
    return this.savingsService.get(user.id, planId);
  }

  /** Tombol "Catat Tabungan" */
  @Post('contributions')
  addContribution(@CurrentUser() user: AuthUser, @Body() dto: CreateContributionDto) {
    return this.savingsService.addContribution(user.id, dto);
  }

  @Delete('contributions/:id')
  @HttpCode(204)
  async removeContribution(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.savingsService.removeContribution(user.id, id);
  }
}