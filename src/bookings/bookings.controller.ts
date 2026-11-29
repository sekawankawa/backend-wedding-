import {
  Controller, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '../common/enums/index.js';
import type { AuthUser } from '../common/types/auth-user.js';
import { imageUpload } from '../common/utils/upload.js';
import { BookingsService } from './bookings.service.js';
import { AvailabilityQueryDto, BookingPlanQueryDto } from './dto/booking-dto.js';

@ApiTags('bookings')
@ApiBearerAuth()
@Roles(Role.USER)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /** Kalender form booking: GET /bookings/availability?vendorId=...&date=2026-12-20 */
  @Get('availability')
  availability(@Query() query: AvailabilityQueryDto) {
    return this.bookingsService.availability(query.vendorId, query.date);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: BookingPlanQueryDto) {
    return this.bookingsService.list(user.id, query.planId);
  }

  /** Layar Status Booking dan Pembayaran Booking */
  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookingsService.detail(user.id, id);
  }

  /** Tombol "Kirim Bukti Pembayaran" (multipart, field `file`) */
  @Post(':id/payment-proof')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', imageUpload('receipts', true)))
  uploadProof(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.bookingsService.uploadProof(user.id, id, file);
  }
}