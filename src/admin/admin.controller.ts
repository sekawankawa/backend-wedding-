import { createReadStream } from 'node:fs';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { QueryUserDto } from '../users/dto/query-user.dto.js';
import { SetActiveDto } from '../users/dto/set-active.dto.js';
import { UsersService } from '../users/users.service.js';
import { QueryVendorDto } from '../vendors/dto/query-vendor.dto.js';
import { VerifyVendorDto } from '../vendors/dto/verify-vendor.dto.js';
import { VendorsService } from '../vendors/vendors.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminDealsService } from './admin-deals.service.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { AdminStatsService } from './admin-stats.service.js';
import { AdminWoService } from './admin-wo.service.js';
import {
  DeleteReviewQueryDto,
  QueryAdminDealDto,
  QueryAdminMessagesDto,
  QueryAdminReviewDto,
  QueryAuditDto,
  QueryTrendDto,
} from './dto/admin.dto.js';
import { SetWoDto } from './dto/set-wo.dto.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly vendorsService: VendorsService,
    private readonly usersService: UsersService,
    private readonly dealsService: AdminDealsService,
    private readonly reviewsService: AdminReviewsService,
    private readonly statsService: AdminStatsService,
    private readonly auditService: AdminAuditService,
    private readonly woService: AdminWoService,
  ) {}

  // ---- verifikasi vendor (halaman utama dashboard admin)
  @Get('vendors')
  listVendors(@Query() query: QueryVendorDto) {
    return this.vendorsService.findAll(query);
  }

  @Get('vendors/:id')
  getVendor(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.findOne(id);
  }

  /** Katalog layanan dan paket vendor (termasuk yang nonaktif), bahan verifikasi */
  @Get('vendors/:id/catalog')
  getVendorCatalog(@Param('id', ParseUUIDPipe) id: string) {
    return this.vendorsService.catalog(id);
  }

  @Patch('vendors/:id/verify')
  async verifyVendor(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyVendorDto,
  ) {
    const result = await this.vendorsService.verify(id, admin.id, dto);
    await this.auditService.log(admin.id, 'vendor.verify', 'vendor', id, { ...dto });
    return result;
  }

  @Patch('vendors/:id/wo')
  setWo(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetWoDto,
  ) {
    return this.woService.setWo(admin.id, id, dto.isWo);
  }

  // ---- kelola user
  @Get('users')
  listUsers(@Query() query: QueryUserDto) {
    return this.usersService.findAll(query);
  }

  @Patch('users/:id/active')
  async setUserActive(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetActiveDto,
  ) {
    const result = await this.usersService.setActive(id, dto.isActive);
    await this.auditService.log(
      admin.id,
      dto.isActive ? 'user.activate' : 'user.deactivate',
      'user',
      id,
      null,
    );
    return result;
  }

  // ---- statistik
  @Get('stats')
  async stats() {
    const [usersByRole, vendorsByStatus] = await Promise.all([
      this.usersService.countByRole(),
      this.vendorsService.countByStatus(),
    ]);
    return { usersByRole, vendorsByStatus };
  }

  /** Tren per bulan untuk grafik: GET /admin/stats/trends?months=12 */
  @Get('stats/trends')
  trends(@Query() query: QueryTrendDto) {
    return this.statsService.trends(query.months);
  }

  // ---- pantau booking dan kasus sengketa
  @Get('deals')
  listDeals(@Query() query: QueryAdminDealDto) {
    return this.dealsService.list(query);
  }

  /** Detail booking: pihak terkait, form, bukti transfer, dan kronologi. Dicatat di audit log. */
  @Get('deals/:id')
  getDeal(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.dealsService.detail(admin.id, id);
  }

  /** Riwayat chat booking itu. Dicatat di audit log. */
  @Get('deals/:id/messages')
  getDealMessages(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryAdminMessagesDto,
  ) {
    return this.dealsService.messagesOf(admin.id, id, query);
  }

  /** Gambar bukti transfer. Dicatat di audit log. */
  @Get('receipts/:id/file')
  async getReceiptFile(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.dealsService.receiptFile(admin.id, id);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Disposition', 'inline');
    const stream = createReadStream(file.path);
    stream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
    });
    stream.pipe(response);
  }

  // ---- moderasi ulasan
  @Get('reviews')
  listReviews(@Query() query: QueryAdminReviewDto) {
    return this.reviewsService.list(query);
  }

  /** DELETE /admin/reviews/:id?reason=... Isi ulasan disimpan di audit log. */
  @Delete('reviews/:id')
  @HttpCode(204)
  async removeReview(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DeleteReviewQueryDto,
  ) {
    await this.reviewsService.remove(admin.id, id, query.reason);
  }

  // ---- audit log
  @Get('audit-logs')
  listAuditLogs(@Query() query: QueryAuditDto) {
    return this.auditService.list(query);
  }
}