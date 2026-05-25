import { Module } from '@nestjs/common';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { AlertsService } from './alerts.service';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AlertsGateway } from './alerts.gateway';
import { AuthModule } from '../auth/auth.module';

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll() {
    return this.alertsService.findAll();
  }
}
@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AlertsController],
  providers: [AlertsService, AlertsGateway],
  exports: [AlertsGateway],
})
export class AlertsModule {}
