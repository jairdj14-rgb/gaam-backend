import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { RequestContext } from '../common/request-context';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(data: any) {
    //console.log('🔥 USER DATA:', data);

    if (!data.password) {
      throw new Error('Password requerido');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);
    console.log(data);
    return this.prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        name: data.name,
        role: data.role,
        companyId: data.companyId,
      },
    });
  }

  async findAll() {
    const user = RequestContext.getUser();

    if (!user) {
      throw new Error('User not found in request context');
    }

    return this.prisma.user.findMany({
      where: {
        companyId: user.companyId,
      },
    });
  }
}
