import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from './dto/register.dto';
import { BadRequestException } from '@nestjs/common';
import { Role } from './roles.enum';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}
  async register(data: RegisterDto) {
    //  validar si ya existe
    const existing = await this.prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existing) {
      throw new BadRequestException('El usuario ya existe');
    }

    //  crear empresa
    const company = await this.prisma.company.create({
      data: {
        name: data.companyName,
      },
    });

    //  hash password
    const hashedPassword = await bcrypt.hash(data.password, 10);

    //  crear admin
    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        name: data.name,
        role: Role.ADMIN,
        companyId: company.id,
      },
    });

    //  token
    const payload = {
      sub: user.id,
      companyId: company.id,
      role: user.role,
    };
    console.log('LOGIN PAYLOAD:', payload);

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '1h',
    });

    const refreshToken = this.jwtService.sign(
      { sub: user.id, companyId: company.id, role: user.role },
      { expiresIn: '7d' },
    );

    return {
      accessToken,
      refreshToken,

      mustChangePassword: user.mustChangePassword,

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,

        workMode: user.workMode,

        companyId: user.companyId,

        companyName: company?.name || null,
      },
    };
  }

  async login(data: any) {
    const email = data?.email;
    const password = data?.password;

    //  Validación básica (evita errores 500)
    if (!email || !password) {
      throw new UnauthorizedException('Email y password requeridos');
    }

    //  Buscar usuario
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Usuario no existe');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Usuario desactivado');
    }

    const company = user.companyId
      ? await this.prisma.company.findUnique({
          where: {
            id: user.companyId,
          },
        })
      : null;

    if (company && !company.isActive) {
      throw new UnauthorizedException('Empresa suspendida');
    }

    //  Comparar password
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      throw new UnauthorizedException('Password incorrecto');
    }

    //  Payload
    const payload = {
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
    };

    console.log('LOGIN PAYLOAD:', payload);

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '1h',
    });

    const refreshToken = this.jwtService.sign(
      { sub: user.id, companyId: user.companyId, role: user.role },
      { expiresIn: '7d' },
    );

    return {
      accessToken,
      refreshToken,

      mustChangePassword: user.mustChangePassword,

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,

        workMode: user.workMode,

        companyId: user.companyId,

        companyName: company?.name || null,
      },
    };
  }

  async changePassword(userId: string, password: string) {
    const hashedPassword = await bcrypt.hash(password, 10);

    await this.prisma.user.update({
      where: {
        id: userId,
      },

      data: {
        password: hashedPassword,
        mustChangePassword: false,
      },
    });

    return {
      message: 'Password actualizado',
    };
  }
}
