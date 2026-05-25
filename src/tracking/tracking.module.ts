import { Module, forwardRef } from '@nestjs/common';
import { TrackingService } from './tracking.service';
import { TrackingController } from './tracking.controller';
import { ZonesModule } from '../zones/zones.module';
import { AuthModule } from 'src/auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TrackingGateway } from './tracking.gateway';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [ZonesModule, AuthModule, PrismaModule, JwtModule.register({})],
  controllers: [TrackingController],
  providers: [TrackingService, TrackingGateway],
  exports: [TrackingGateway, TrackingService],
})
export class TrackingModule {}
