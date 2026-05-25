import { Controller, Post, Body, UseGuards, Req, Param } from '@nestjs/common';
import { TrackingService } from './tracking.service';
import { SendLocationDto } from './dto/send-location.dto';
import { Get } from '@nestjs/common';
import { RequestContext } from '../common/request-context';

import { JwtAuthGuard } from '../auth/guards/jwt.guard';

@UseGuards(JwtAuthGuard)
@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Post('location')
  sendLocation(@Body() dto: SendLocationDto, @Req() req: any) {
    const user = req.user;

    return this.trackingService.handleLocationWithUser(dto.lat, dto.lng, user);
  }
  @Post('heartbeat')
  async heartbeat() {
    const user = RequestContext.getUser();

    await this.trackingService.handleHeartbeat(user);

    return { ok: true };
  }
  // @Get('check-inactive')
  // checkInactive() {
  // return this.trackingService.checkOfflineUsers();
  // }
  @Get('locations')
  getLocations() {
    return this.trackingService.getLatestLocations();
  }
  @Get('timeline/:userId')
  getTimeline(@Param('userId') userId: string) {
    return this.trackingService.getUserTimeline(userId);
  }
}
