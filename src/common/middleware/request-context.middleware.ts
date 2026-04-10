import { Injectable, NestMiddleware } from '@nestjs/common';
import { asyncLocalStorage } from '../request-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: any, res: any, next: () => void) {
    asyncLocalStorage.run({}, () => {
      next();
    });
  }
}
