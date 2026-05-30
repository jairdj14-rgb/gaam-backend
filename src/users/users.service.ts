import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { RequestContext } from '../common/request-context';
import { Role } from '../auth/roles.enum';
import { AuditService } from '../audit/audit.service';
import { WorkMode } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  async create(data: any, currentUser: any) {
    //console.log(' USER DATA:', data);

    if (!data.password) {
  throw new BadRequestException('Password requerido');
}

    if (data.password.length < 8) {
     throw new BadRequestException(
  'La contraseña debe tener al menos 8 caracteres',
);
    }

    if (!Object.values(Role).includes(data.role)) {
  throw new BadRequestException('Rol inválido');
}

 if (!Object.values(WorkMode).includes(data.workMode)) {
  throw new BadRequestException('Modo de trabajo inválido');
}

    const existing = await this.prisma.user.findUnique({
      where: {
        email: data.email,
      },
    });

    if (existing) {
  throw new BadRequestException('El email ya está registrado');
}

    if (
      currentUser.role !== Role.SUPER_ADMIN &&
      data.role === Role.SUPER_ADMIN
    ) {
throw new BadRequestException('No permitido');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);
    console.log(data);
    return this.prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        name: data.name,
        role: data.role as Role,
        workMode: data.workMode,
        companyId: currentUser.companyId,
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
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        workMode: true,
      },
    });
  }

  async delete(id: string, currentUser: any) {
    const userToDelete = await this.prisma.user.findFirst({
      where: {
        id,
        companyId: currentUser.companyId,
      },
    });

    if (!userToDelete) {
      throw new Error('Usuario no existe');
    }

    //  contar admins de la empresa
    const adminCount = await this.prisma.user.count({
      where: {
        companyId: currentUser.companyId,
        role: Role.ADMIN,
      },
    });

    //  si es el último admin → bloquear
    if (userToDelete.role === Role.ADMIN && adminCount <= 1) {
      throw new Error('No puedes eliminar el último ADMIN');
    }

    const updatedUser = await this.prisma.user.update({
      where: {
        id,
      },
      data: {
        isActive: false,
      },
    });

    await this.auditService.log({
      actorId: currentUser.id,
      companyId: currentUser.companyId,

      action: 'DEACTIVATE_USER',

      targetType: 'USER',
      targetId: userToDelete.id,
    });

    return updatedUser;
  }

  async updateRole(id: string, role: Role, currentUser: any) {
    if (id === currentUser.id) {
      throw new Error('No puedes cambiar tu propio rol');
    }

    const target = await this.prisma.user.findFirst({
      where: {
        id,
        companyId: currentUser.companyId,
      },
    });

    if (!target) {
      throw new Error('Usuario no encontrado');
    }

    if (currentUser.role !== Role.SUPER_ADMIN && role === Role.SUPER_ADMIN) {
      throw new Error('No permitido');
    }
    const updatedUser = await this.prisma.user.update({
      where: {
        id,
      },
      data: {
        role,
      },
    });

    await this.auditService.log({
      actorId: currentUser.id,
      companyId: currentUser.companyId,

      action: 'UPDATE_ROLE',

      targetType: 'USER',
      targetId: target.id,

      metadata: {
        role,
      },
    });

    return updatedUser;
  }

  async updateWorkMode(
  id: string,
  workMode: WorkMode,
  currentUser: any,
) {
  const target = await this.prisma.user.findFirst({
    where:
      currentUser.role === Role.SUPER_ADMIN
        ? { id }
        : {
            id,
            companyId: currentUser.companyId,
          },
  });

  if (!target) {
    throw new Error('Usuario no encontrado');
  }

  if (!Object.values(WorkMode).includes(workMode)) {
    throw new Error('Modo de trabajo inválido');
  }

  const updatedUser = await this.prisma.user.update({
    where: {
      id,
    },
    data: {
      workMode,
    },
  });

  await this.auditService.log({
    actorId: currentUser.id,
    companyId: currentUser.companyId,

    action: 'UPDATE_WORK_MODE',

    targetType: 'USER',
    targetId: target.id,

    metadata: {
      workMode,
    },
  });

  return updatedUser;
}

  async toggleActive(id: string, currentUser: any) {
    const user = await this.prisma.user.findFirst({
      where:
        currentUser.role === Role.SUPER_ADMIN
          ? { id }
          : {
              id,
              companyId: currentUser.companyId,
            },
    });

    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    // evitar desactivarse a sí mismo
    if (user.id === currentUser.id) {
      throw new Error('No puedes desactivar tu propia cuenta');
    }

    const updatedUser = await this.prisma.user.update({
      where: {
        id,
      },
      data: {
        isActive: !user.isActive,
      },
    });

    await this.auditService.log({
      actorId: currentUser.id,
      companyId: currentUser.companyId,

      action: 'TOGGLE_USER',

      targetType: 'USER',
      targetId: user.id,

      metadata: {
        isActive: updatedUser.isActive,
      },
    });

    return updatedUser;
  }

  async resetPassword(id: string, currentUser: any) {
    const user = await this.prisma.user.findFirst({
      where:
        currentUser.role === Role.SUPER_ADMIN
          ? { id }
          : {
              id,
              companyId: currentUser.companyId,
            },
    });

    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    const temporaryPassword = 'Temp123*';

    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

    await this.prisma.user.update({
      where: {
        id,
      },
      data: {
        password: hashedPassword,
        mustChangePassword: true,
      },
    });
    await this.auditService.log({
      actorId: currentUser.id,
      companyId: currentUser.companyId,

      action: 'RESET_PASSWORD',

      targetType: 'USER',
      targetId: user.id,
    });

    return {
      message: 'Password reseteado',
      temporaryPassword,
    };
  }

  async findGlobalAdmins() {
    return this.prisma.user.findMany({
      where: {
        role: {
          in: ['ADMIN', 'SUPER_ADMIN'],
        },
      },

      include: {
        company: true,
      },

      orderBy: {
        createdAt: 'desc',
      },
    });
  }
  async updateUser(
  id: string,
  data: {
    name: string;
    email: string;
  },
  currentUser: any,
) {
  const user = await this.prisma.user.findFirst({
    where: {
      id,
      companyId: currentUser.companyId,
    },
  });

  if (!user) {
    throw new BadRequestException('Usuario no encontrado');
  }

  const existing = await this.prisma.user.findFirst({
    where: {
      email: data.email,
      NOT: {
        id,
      },
    },
  });

  if (existing) {
    throw new BadRequestException('Ese email ya está registrado');
  }

  return this.prisma.user.update({
    where: {
      id,
    },
    data: {
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
    },
  });
}
}
