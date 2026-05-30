import { IsEmail, IsEnum, IsString } from 'class-validator';
import { Role } from '../../auth/roles.enum';
import { WorkMode } from '@prisma/client';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsEnum(Role)
  role: Role;

  @IsEnum(WorkMode)
  workMode: WorkMode;
}