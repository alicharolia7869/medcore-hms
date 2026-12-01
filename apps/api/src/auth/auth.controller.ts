import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, RequestMeta, ttlToMs } from './auth.service';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from './dto';
import { Public, CurrentUser } from '../common/decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthUser } from '../common/types';

function metaOf(req: Request): RequestMeta {
  const forwarded = req.headers['x-forwarded-for'];
  return {
    ip: (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.ip,
    userAgent: req.headers['user-agent'],
  };
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setRefreshCookie(res: Response, token: string, expiresAt: Date) {
    const secure = process.env.NODE_ENV === 'production';
    res.cookie(AuthService.cookieName, token, {
      httpOnly: true,
      secure,
      sameSite: secure ? 'none' : 'lax',
      path: '/',
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(res: Response) {
    const secure = process.env.NODE_ENV === 'production';
    res.clearCookie(AuthService.cookieName, {
      httpOnly: true,
      secure,
      sameSite: secure ? 'none' : 'lax',
      path: '/',
    });
  }

  @Public()
  @Throttle({ default: { limit: 6, ttl: 60 * 60 * 1000 } })
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, metaOf(req));
    if (result.refreshToken) this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return {
      user: result.user,
      accessToken: result.accessToken,
      message: result.message,
      ...('devVerificationCode' in result ? { devVerificationCode: result.devVerificationCode } : {}),
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @HttpCode(200)
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, metaOf(req));
    this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60 * 1000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = readCookie(req, AuthService.cookieName);
    const result = await this.auth.refresh(token, metaOf(req));
    this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return { user: result.user, accessToken: result.accessToken };
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user?: AuthUser,
  ) {
    const result = await this.auth.logout(
      readCookie(req, AuthService.cookieName),
      metaOf(req),
      user,
    );
    this.clearRefreshCookie(res);
    return result;
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Patch('me')
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: any,
  ) {
    return this.auth.updateProfile(user.id, dto);
  }

  @ApiBearerAuth()
  @HttpCode(200)
  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: any,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.changePassword(user, dto, metaOf(req));
    this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: any,
    @Req() req: Request,
  ) {
    return this.auth.forgotPassword(dto, metaOf(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(@Body(new ZodValidationPipe(resetPasswordSchema)) dto: any, @Req() req: Request) {
    return this.auth.resetPassword(dto, metaOf(req));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  @HttpCode(200)
  @Post('resend-verification')
  resend(@Body(new ZodValidationPipe(resendVerificationSchema)) dto: any, @Req() req: Request) {
    return this.auth.resendVerification(dto.email, metaOf(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @HttpCode(200)
  @Post('verify-email')
  verifyEmail(@Body(new ZodValidationPipe(verifyEmailSchema)) dto: any) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @HttpCode(200)
  @Post('verify-otp')
  verifyOtp(@Body(new ZodValidationPipe(verifyEmailSchema)) dto: any) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @Get('hospitals/public')
  publicHospitals() {
    return this.auth.publicHospitals();
  }
}

export const AUTH_REFRESH_TTL_MS = ttlToMs(process.env.JWT_REFRESH_TTL || '7d');
