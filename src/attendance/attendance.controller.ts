import {
  Controller,
  Post,
  UseGuards,
  Req,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { AttendanceService } from './attendance.service';

@Controller('attendance')
export class AttendanceController {
  constructor(
    private attendanceService: AttendanceService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('check-in')
  checkIn(@Req() req: any) {
    return this.attendanceService.checkIn(req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('check-out')
  checkOut(@Req() req: any) {
    return this.attendanceService.checkOut(req.user);
  }
}