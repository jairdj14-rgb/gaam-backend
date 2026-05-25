import { forwardRef, Module } from '@nestjs/common';

import { EvidenceController } from './evidence.controller';
import { EvidenceService } from './evidence.service';

import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

import { TrackingModule } from '../tracking/tracking.module';

@Module({
  imports: [PrismaModule, AuthModule, forwardRef(() => TrackingModule)],

  controllers: [EvidenceController],

  providers: [EvidenceService],
})
export class EvidenceModule {}
