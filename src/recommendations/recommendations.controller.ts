import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { QueryRecommendationDto } from './dto/query-recommendation.dto.js';
import { RecommendationsService } from './recommendations.service.js';
import { AiRecommendationDto } from './dto/ai-recommendation.dto.js';
import { AiRecommendationService } from './ai-recommendation.service.js';

@ApiTags('recommendations')
@ApiBearerAuth()
@Roles(Role.USER)
@Controller('recommendations')
export class RecommendationsController {
  constructor(
    private readonly recommendationsService: RecommendationsService,
    private readonly aiRecommendationService: AiRecommendationService,
  ) {}

  /** GET /recommendations?mode=package&planId=... atau ?mode=item&categoryId=... */
  @Get()
  search(@CurrentUser() user: AuthUser, @Query() query: QueryRecommendationDto) {
    return this.recommendationsService.search(user.id, query);
  }

  /** POST /recommendations/ai: rekomendasi berbasis rencana pernikahan dan skor kecocokan. */
  @Post('ai')
  recommendWithAi(@CurrentUser() user: AuthUser, @Body() dto: AiRecommendationDto) {
    return this.aiRecommendationService.recommend(user.id, dto);
  }

  /** GET /recommendations/packages/:id untuk layar Detail Layanan */
  @Get('packages/:id')
  packageDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.recommendationsService.packageDetail(id);
  }
}