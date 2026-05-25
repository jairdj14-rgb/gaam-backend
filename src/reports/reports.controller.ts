import { Controller, Get, Query, UseGuards, Res } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import type { Response } from 'express';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/roles.enum';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  //  protegido (importante para cliente real)
  @Get('visits')
  async getVisits(@Query('from') from: string, @Query('to') to: string) {
    return this.reportsService.getVisits({ from, to });
  }

  @Get('visits-summary')
  getVisitsSummary(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('userId') userId?: string,
    @Query('zoneId') zoneId?: string,
  ) {
    return this.reportsService.getVisitsSummary({
      from,
      to,
      userId,
      zoneId,
    });
  }

  @Get('visits/export')
  async exportVisits(
    @Query('from') from: string,
    @Query('to') to: string,
    @Res() res: Response,
  ) {
    const workbook = await this.reportsService.exportVisitsToExcel({
      from,
      to,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    res.setHeader('Content-Disposition', 'attachment; filename=visits.xlsx');

    await workbook.xlsx.write(res);
    res.end();
  }

  @Get('visits/export-pdf')
  async exportPDF(@Query() query, @Res() res: Response) {
    const doc = await this.reportsService.exportVisitsToPDF(query);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=visitas.pdf');

    doc.pipe(res);
    doc.end();
  }
  @Get('analytics')
  getAnalytics(@Query('from') from: string, @Query('to') to: string) {
    return this.reportsService.getAnalytics({ from, to });
  }

  @Get('company-dashboard')
  getCompanyDashboard() {
    return this.reportsService.getCompanyDashboard();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get('global')
  getGlobalMetrics() {
    return this.reportsService.getGlobalMetrics();
  }
}
