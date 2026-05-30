import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestContext } from '../common/request-context';

@Injectable()
export class CompanySettingsService {
  constructor(private prisma: PrismaService) {}

  async createSettings(data: {
    workStart: string;
    workEnd: string;
    maxSpeed: number;
    maxIdleTime: number;
    timezone: string;
  }) {
    const user = RequestContext.getUser();

    return this.prisma.companySettings.upsert({
      where: {
        companyId: user.companyId,
      },
      update: data,
      create: {
        ...data,
        companyId: user.companyId,
      },
    });
  }

  async getSettings() {
    const user = RequestContext.getUser();

    return this.prisma.companySettings.findUnique({
      where: {
        companyId: user.companyId,
      },
    });
  }
}
