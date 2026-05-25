import {
  Controller,
  Post,
  Body,
  UnauthorizedException,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from './guards/jwt.guard';
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private jwtService: JwtService,
    private prisma: PrismaService, //
  ) {}

  @Post('login')
  login(@Body() body: any) {
    return this.authService.login(body);
  }

  // @Post('register')
  // register(@Body() body: RegisterDto) {
  //  return this.authService.register(body);
  // }

  @Post('refresh')
  async refresh(@Body() body: { refreshToken: string }) {
    try {
      const payload = this.jwtService.verify(body.refreshToken);

      const user = await this.prisma.user.findUnique({
        where: {
          id: payload.sub,
        },
      });

      if (!user) {
        throw new UnauthorizedException('Usuario no existe');
      }

      const tokenPayload = {
        sub: user.id,
        companyId: user.companyId,
        role: user.role,
      };

      const newAccessToken = this.jwtService.sign(tokenPayload, {
        expiresIn: '1h',
      });

      const newRefreshToken = this.jwtService.sign(tokenPayload, {
        expiresIn: '7d',
      });

      const company = user.companyId
        ? await this.prisma.company.findUnique({
            where: {
              id: user.companyId,
            },
          })
        : null;

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,

        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,

          companyId: user.companyId,

          companyName: company?.name || null,
        },
      };
    } catch (err) {
      console.log('❌ REFRESH ERROR:', err.message);

      throw new UnauthorizedException('Refresh token inválido');
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(@Req() req: any, @Body() body: any) {
    return this.authService.changePassword(req.user.sub, body.password);
  }
}
