import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    await this.auth.requireOwner(context.switchToHttp().getRequest<Request>());
    return true;
  }
}
