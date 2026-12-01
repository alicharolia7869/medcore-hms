import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, JwtPayload } from '../common/types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_ACCESS_SECRET') as string,
    });
  }

  /**
   * The database is checked on every request so deactivated users and
   * suspended hospitals lose access immediately, even with a valid token.
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (payload.tokenType !== 'access') throw new UnauthorizedException('Invalid token');
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        hospital: true,
        patient: { select: { id: true } },
        doctor: { select: { id: true } },
      },
    });
    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException('Account is not active');
    }
    if (user.hospital && (user.hospital.status === 'SUSPENDED' || user.hospital.deletedAt)) {
      throw new UnauthorizedException('Hospital access is suspended');
    }
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      hospitalId: user.hospitalId,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      emailVerified: user.emailVerified,
      patientId: user.patient?.id ?? null,
      doctorId: user.doctor?.id ?? null,
      hospital: user.hospital
        ? {
            id: user.hospital.id,
            name: user.hospital.name,
            slug: user.hospital.slug,
            code: user.hospital.code,
            currency: user.hospital.currency,
            status: user.hospital.status,
          }
        : null,
    };
  }
}
