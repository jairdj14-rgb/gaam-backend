import { Module } from '@nestjs/common';

import { AuditService } from './audit.service';

import { PrismaModule } from '../prisma/prisma.module';

import { AuditController } from './audit.controller';
import { JwtModule } from '@nestjs/jwt';
import { AuthModule } from 'src/auth/auth.module';

@Module({
  imports: [PrismaModule, JwtModule, AuthModule],
  providers: [AuditService],
  controllers: [AuditController],
  exports: [AuditService],
})
export class AuditModule {}
