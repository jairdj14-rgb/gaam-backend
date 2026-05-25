import { IsEmail, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  name: string;

  @IsEmail(
    {},
    {
      message: 'Correo inválido',
    },
  )
  email: string;

  @MinLength(8, {
    message: 'La contraseña debe tener mínimo 8 caracteres',
  })
  password: string;

  @IsString()
  companyName: string;
}
