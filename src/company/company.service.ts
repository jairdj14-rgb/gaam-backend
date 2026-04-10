import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class CompanyService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.CompanyCreateInput) {
    return this.prisma.company.create({ data });
  }

  async findAll() {
    return this.prisma.company.findMany({
      include: {
        users: true,
      },
    });
  }
}
