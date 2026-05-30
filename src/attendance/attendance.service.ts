import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WorkMode, AttendanceSource } from '@prisma/client';

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService) {}

  async checkIn(user: any) {
    const dbUser = await this.prisma.user.findUnique({
      where: {
        id: user.sub,
      },
    });

    if (!dbUser) {
      throw new Error('Usuario no encontrado');
    }

    if (dbUser.workMode === WorkMode.FIELD) {
      throw new Error('Usuarios FIELD usan GPS automático');
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existing = await this.prisma.attendance.findFirst({
      where: {
        userId: user.sub,
        createdAt: {
          gte: today,
        },
      },
    });

    if (existing?.checkIn) {
      throw new Error('Ya hiciste check-in hoy');
    }

    return this.prisma.attendance.create({
      data: {
        userId: user.sub,
        checkIn: new Date(),
        source: AttendanceSource.MOBILE,
      },
    });
  }

  async checkOut(user: any) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const attendance = await this.prisma.attendance.findFirst({
      where: {
        userId: user.sub,
        createdAt: {
          gte: today,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!attendance) {
      throw new Error('No existe check-in');
    }

    if (attendance.checkOut) {
      throw new Error('Ya hiciste check-out');
    }

    return this.prisma.attendance.update({
      where: {
        id: attendance.id,
      },
      data: {
        checkOut: new Date(),
      },
    });
  }
}