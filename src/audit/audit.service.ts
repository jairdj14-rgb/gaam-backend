import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(data: {
    actorId?: string;
    companyId?: string;

    action: string;

    targetType?: string;
    targetId?: string;

    metadata?: any;
  }) {
    return this.prisma.auditLog.create({
      data,
    });
  }
  async findAll(currentUser: any) {
    return this.prisma.auditLog.findMany({
      where:
        currentUser.role === 'SUPER_ADMIN'
          ? {}
          : {
              companyId: currentUser.companyId,
            },

      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },

      orderBy: {
        createdAt: 'desc',
      },

      take: 200,
    });
  }
}
