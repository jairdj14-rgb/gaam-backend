import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCompanyDto } from './dto/create-company.dto';

import * as bcrypt from 'bcrypt';

import { Role } from '@prisma/client';

@Injectable()
export class CompanyService {
  constructor(private prisma: PrismaService) {}

  async createCompany(data: CreateCompanyDto) {
    const existing = await this.prisma.user.findUnique({
      where: {
        email: data.adminEmail,
      },
    });

    if (existing) {
      throw new BadRequestException('Email ya registrado');
    }

    const company = await this.prisma.company.create({
      data: {
        name: data.companyName,
      },
    });

    const password = await bcrypt.hash(data.adminPassword, 10);

    const admin = await this.prisma.user.create({
      data: {
        name: data.adminName,
        email: data.adminEmail,
        password,
        role: Role.ADMIN,
        companyId: company.id,
      },
    });

    return {
      company,
      admin,
    };
  }

  async findAll() {
    return this.prisma.company.findMany({
      include: {
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async toggleActive(id: string) {
    const company = await this.prisma.company.findUnique({
      where: {
        id,
      },
    });

    if (!company) {
      throw new Error('Empresa no encontrada');
    }

    return this.prisma.company.update({
      where: {
        id,
      },
      data: {
        isActive: !company.isActive,
      },
    });
  }
}
