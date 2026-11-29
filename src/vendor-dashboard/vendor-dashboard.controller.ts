// vendor-dashboard/vendor-dashboard.controller.ts
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { BlockDateDto, MonthQueryDto, VendorBookingQueryDto } from './dto/vendor-dashboard.dto.js';
import { VendorDashboardService } from './vendor-dashboard.service.js';

@ApiTags('vendor-dashboard')
@ApiBearerAuth()
@Roles(Role.VENDOR)
@Controller('vendors/me')
export class VendorDashboardController {
  constructor(private readonly service: VendorDashboardService) {}

  /** Beranda vendor */
  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.service.dashboard(user.id);
  }

  /** Tab Booking dan riwayat: ?status=pending|active|completed|closed|all */
  @Get('bookings')
  bookings(@CurrentUser() user: AuthUser, @Query() query: VendorBookingQueryDto) {
    return this.service.listBookings(user.id, query);
  }

  /** Menu "Ketersediaan Jadwal": GET /vendors/me/availability?month=2026-12 */
  @Get('availability')
  availability(@CurrentUser() user: AuthUser, @Query() query: MonthQueryDto) {
    return this.service.availability(user.id, query);
  }

  @Post('availability/blocked')
  block(@CurrentUser() user: AuthUser, @Body() dto: BlockDateDto) {
    return this.service.blockDate(user.id, dto);
  }

  @Delete('availability/blocked/:date')
  @HttpCode(204)
  async unblock(@CurrentUser() user: AuthUser, @Param('date') date: string) {
    await this.service.unblockDate(user.id, date);
  }
}