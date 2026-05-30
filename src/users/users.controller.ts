import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
  Delete,
  Patch,
  Param,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Role } from '../auth/roles.enum';
import { WorkMode } from '@prisma/client';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  create(@Body() body: CreateUserDto, @Req() req: any) {
    return this.usersService.create(body, req.user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get()
  findAll(@Req() req: any) {
    // console.log('ROLE:', user.role);
    return this.usersService.findAll();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get('global-admins')
  findGlobalAdmins() {
    return this.usersService.findGlobalAdmins();
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  remove(@Param('id') id: string, @Req() req: any) {
    return this.usersService.delete(id, req.user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  updateRole(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.usersService.updateRole(id, body.role, req.user);
  }

  @Patch(':id/work-mode')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
updateWorkMode(
  @Param('id') id: string,
  @Body() body: any,
  @Req() req: any,
) {
  return this.usersService.updateWorkMode(
    id,
    body.workMode as WorkMode,
    req.user,
  );
}

  @Patch(':id/toggle-active')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  toggleActive(@Param('id') id: string, @Req() req: any) {
    return this.usersService.toggleActive(id, req.user);
  }

  @Patch(':id/profile')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
updateUser(
  @Param('id') id: string,
  @Body() body: any,
  @Req() req: any,
) {
  return this.usersService.updateUser(id, body, req.user);
}

  @Patch(':id/reset-password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  resetPassword(@Param('id') id: string, @Req() req: any) {
    return this.usersService.resetPassword(id, req.user);
  }
}
