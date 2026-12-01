import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * Defence-in-depth CSRF protection for cookie-authenticated state changes.
 * Requests carrying an Origin header must come from the configured allow-list.
 * Server-to-server webhooks send no Origin header and are unaffected.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed: string[];

  constructor() {
    this.allowed = [
      ...(process.env.CORS_ORIGINS || '').split(','),
      process.env.APP_URL || '',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean);
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    const origin = request.headers.origin as string | undefined;
    if (!origin) return true;
    const normalized = origin.replace(/\/$/, '');
    if (this.allowed.includes(normalized)) return true;
    throw new ForbiddenException('Request origin is not allowed');
  }
}
