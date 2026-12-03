import { Controller, Get, Header, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../common/decorators';

/**
 * Health-check endpoints for load balancers, orchestrators (ECS/Kubernetes),
 * and uptime monitors.
 *
 * - `GET /api/v1/health`        liveness  — process is up (no dependencies touched)
 * - `GET /api/v1/health/ready`  readiness — dependencies (PostgreSQL) reachable
 *
 * Both are public (no auth) and excluded from rate limiting concerns by being
 * cheap, read-only, and idempotent.
 */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'no-store')
  liveness() {
    return {
      status: 'ok',
      service: 'medcore-api',
      version: process.env.npm_package_version || '1.0.0',
      env: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async readiness(@Res({ passthrough: true }) res: Response) {
    const started = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return res.status(HttpStatus.OK).json({
        status: 'ok',
        checks: {
          database: { status: 'up', latencyMs: Date.now() - started },
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        status: 'error',
        checks: {
          database: { status: 'down', error: (error as Error).message },
        },
        timestamp: new Date().toISOString(),
      });
    }
  }
}