import { Controller, Get, UseGuards, Req } from '@nestjs/common';

import { AuditService } from './audit.service';

import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

@Controller('audit')
export class AuditController {
  constructor(private auditService: AuditService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get()
  findAll(@Req() req: any) {
    return this.auditService.findAll(req.user);
  }
}
