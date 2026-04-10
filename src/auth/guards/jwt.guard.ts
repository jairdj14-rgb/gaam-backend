import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { asyncLocalStorage } from '../../common/request-context';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('Token no proporcionado');
    }

    try {
      console.log(request.headers.authorization);
      const payload = await this.jwtService.verifyAsync(token);
      console.log(payload);

      // 🔥 Aquí adjuntamos el usuario al request
      request['user'] = payload;

      const store = asyncLocalStorage.getStore();
      if (store) {
        store.user = payload;
      }
      console.log('PAYLOAD:', payload);
    } catch (error) {
      throw new UnauthorizedException('Token inválido');
    }

    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const authHeader = request.headers.authorization;

    if (!authHeader) return undefined;

    const [type, token] = authHeader.split(' ');

    if (type !== 'Bearer') return undefined;

    return token;
  }
}
