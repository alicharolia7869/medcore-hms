import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { numericCode, randomToken, sha256 } from '../common/crypto';
import { generateCode } from '../common/utils';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
  VerifyEmailDto,
} from './dto';

const BCRYPT_ROUNDS = 12;
const DUMMY_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEe.z1j8m0l8Yo.A1nW0Q1s7o3sJ1Fy6b8u';
const REFRESH_COOKIE = 'medcore_rt';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export interface TokenBundle {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export function ttlToMs(ttl: string): number {
  const match = /^(\d+)\s*(s|m|h|d)?$/.exec(ttl.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2] || 's';
  const factor = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return value * factor;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
  ) {}

  static cookieName = REFRESH_COOKIE;

  private sanitizeUser(user: any) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      avatarUrl: user.avatarUrl,
      designation: user.designation,
      emailVerified: user.emailVerified,
      hospitalId: user.hospitalId,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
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
      patientId: user.patient?.id ?? null,
      doctorId: user.doctor?.id ?? null,
      specialization: user.doctor?.specialization ?? null,
      patientCode: user.patient?.patientCode ?? null,
    };
  }

  private async loadPublicUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        hospital: true,
        patient: { select: { id: true, patientCode: true } },
        doctor: { select: { id: true, specialization: true } },
      },
    });
  }

  private async signAccessToken(user: { id: string; role: Role; hospitalId: string | null }) {
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, hospitalId: user.hospitalId, tokenType: 'access' },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: (this.config.get<string>('JWT_ACCESS_TTL') || '15m') as any,
      },
    );
  }

  private async issueRefreshToken(
    userId: string,
    meta: RequestMeta,
    familyId?: string,
  ): Promise<{ token: string; expiresAt: Date; id: string }> {
    const token = randomToken(48);
    const expiresAt = new Date(
      Date.now() + ttlToMs(this.config.get<string>('JWT_REFRESH_TTL') || '7d'),
    );
    const record = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: sha256(token),
        familyId: familyId ?? randomUUID(),
        expiresAt,
        createdByIp: meta.ip,
        userAgent: meta.userAgent?.slice(0, 250),
      },
    });
    return { token, expiresAt, id: record.id };
  }

  private async issueTokens(user: any, meta: RequestMeta, familyId?: string): Promise<TokenBundle> {
    const accessToken = await this.signAccessToken(user);
    const refresh = await this.issueRefreshToken(user.id, meta, familyId);
    return { accessToken, refreshToken: refresh.token, refreshExpiresAt: refresh.expiresAt };
  }

  private async generateVerificationCode(userId: string) {
    const code = numericCode(6);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        emailVerificationCode: sha256(code),
        emailVerificationExpires: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    return code;
  }

  private slugify(value: string) {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'hospital';
  }

  async register(dto: RegisterDto, meta: RequestMeta) {
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findFirst({ where: { email }, select: { id: true } });
    if (existing) throw new BadRequestException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    if (dto.accountType === 'hospital') {
      const name = dto.hospitalName!.trim();
      let slug = this.slugify(name);
      const slugExists = await this.prisma.hospital.findUnique({ where: { slug } });
      if (slugExists) slug = `${slug}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4)}`;

      const hospitalCode = generateCode('H', 5).replace('-', '');
      const result = await this.prisma.$transaction(async (tx) => {
        const hospital = await tx.hospital.create({
          data: {
            name,
            slug,
            code: hospitalCode,
            email,
            phone: dto.phone,
            status: 'PENDING',
            settings: {},
            subscription: {
              create: { plan: 'TRIAL', status: 'TRIALING', priceMonthly: 0, seats: 10 },
            },
            departments: {
              create: [
                { name: 'General Medicine', code: 'GEN', description: 'Primary care and internal medicine' },
                { name: 'Cardiology', code: 'CARD', description: 'Heart and vascular care' },
                { name: 'Pediatrics', code: 'PED', description: 'Child healthcare' },
                { name: 'Laboratory', code: 'LAB', description: 'Diagnostics and pathology' },
              ],
            },
          },
        });
        const user = await tx.user.create({
          data: {
            hospitalId: hospital.id,
            email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone,
            role: 'HOSPITAL_ADMIN',
            designation: 'Hospital Administrator',
          },
          include: { hospital: true, patient: { select: { id: true, patientCode: true } }, doctor: { select: { id: true, specialization: true } } },
        });
        return { hospital, user };
      });

      const code = await this.generateVerificationCode(result.user.id);
      void this.mail.sendVerificationCode(email, dto.firstName, code);
      await this.audit.log({
        userId: result.user.id,
        hospitalId: result.hospital.id,
        action: 'CREATE',
        entity: 'Hospital',
        entityId: result.hospital.id,
        description: `Hospital ${name} registered`,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });

      const tokens = await this.issueTokens(result.user, meta);
      return {
        ...tokens,
        user: this.sanitizeUser(result.user),
        message: 'Hospital created. Verify your email to unlock every feature.',
        ...(process.env.NODE_ENV !== 'production' ? { devVerificationCode: code } : {}),
      };
    }

    // Patient self-registration against an existing verified hospital
    const hospital = await this.prisma.hospital.findFirst({
      where: { slug: dto.hospitalSlug!, status: 'VERIFIED', deletedAt: null },
    });
    if (!hospital) throw new BadRequestException('Selected hospital is not accepting registrations');

    const dob = new Date(dto.dateOfBirth!);
    if (Number.isNaN(dob.getTime())) throw new BadRequestException('Invalid date of birth');

    let patientUser: any;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        patientUser = await this.prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              hospitalId: hospital.id,
              email,
              passwordHash,
              firstName: dto.firstName,
              lastName: dto.lastName,
              phone: dto.phone,
              role: 'PATIENT',
            },
          });
          await tx.patient.create({
            data: {
              hospitalId: hospital.id,
              userId: user.id,
              patientCode: generateCode(`${hospital.code}-P`, 5),
              firstName: dto.firstName,
              lastName: dto.lastName,
              dateOfBirth: dob,
              gender: dto.gender!,
              phone: dto.phone,
              email,
            },
          });
          return tx.user.findUniqueOrThrow({
            where: { id: user.id },
            include: {
              hospital: true,
              patient: { select: { id: true, patientCode: true } },
              doctor: { select: { id: true, specialization: true } },
            },
          });
        });
        break;
      } catch (error: any) {
        if (error?.code === 'P2002' && attempt < 4) continue;
        throw error;
      }
    }

    const code = await this.generateVerificationCode(patientUser.id);
    void this.mail.sendVerificationCode(email, dto.firstName, code);
    await this.notifications.create({
      userId: patientUser.id,
      hospitalId: hospital.id,
      type: 'SYSTEM',
      severity: 'SUCCESS',
      title: 'Welcome to MedCore HMS',
      message: `Your patient portal at ${hospital.name} is ready.`,
      link: '/dashboard',
    });
    const tokens = await this.issueTokens(patientUser, meta);
    return {
      ...tokens,
      user: this.sanitizeUser(patientUser),
      message: 'Account created. Verify your email to secure your account.',
      ...(process.env.NODE_ENV !== 'production' ? { devVerificationCode: code } : {}),
    };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: {
        hospital: true,
        patient: { select: { id: true, patientCode: true } },
        doctor: { select: { id: true, specialization: true } },
      },
    });

    // Always compare to keep response timing stable for unknown accounts.
    const valid = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) {
      await this.audit.log({
        action: 'LOGIN',
        entity: 'User',
        description: `Failed sign-in attempt for ${email}`,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) throw new ForbiddenException('Your account has been deactivated');
    if (user.hospital && user.hospital.status === 'SUSPENDED') {
      throw new ForbiddenException('This hospital account is suspended. Contact support.');
    }
    if (user.hospital && user.hospital.deletedAt) {
      throw new ForbiddenException('This hospital is no longer available');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({
      userId: user.id,
      hospitalId: user.hospitalId,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      description: 'User signed in',
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueTokens(user, meta);
    return { ...tokens, user: this.sanitizeUser(user) };
  }

  async refresh(rawToken: string | undefined, meta: RequestMeta) {
    if (!rawToken) throw new UnauthorizedException('No refresh session');
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: {
        user: {
          include: {
            hospital: true,
            patient: { select: { id: true, patientCode: true } },
            doctor: { select: { id: true, specialization: true } },
          },
        },
      },
    });
    if (!record) throw new UnauthorizedException('Session expired. Please sign in again.');

    // Refresh token reuse detection: revoke the entire family.
    if (record.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: record.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log({
        userId: record.userId,
        hospitalId: record.user.hospitalId,
        action: 'LOGOUT',
        entity: 'RefreshToken',
        description: 'Refresh token reuse detected - session family revoked',
        ipAddress: meta.ip,
      });
      throw new UnauthorizedException('Session reuse detected. Please sign in again.');
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
    const user = record.user;
    if (!user.isActive || user.deletedAt) throw new UnauthorizedException('Account is not active');
    if (user.hospital && (user.hospital.status === 'SUSPENDED' || user.hospital.deletedAt)) {
      throw new UnauthorizedException('Hospital access is suspended');
    }

    const accessToken = await this.signAccessToken(user);
    const plain = randomToken(48);
    const refreshTtl = ttlToMs(this.config.get<string>('JWT_REFRESH_TTL') || '7d');
    const newRefresh = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(plain),
          familyId: record.familyId,
          expiresAt: new Date(Date.now() + refreshTtl),
          createdByIp: meta.ip,
          userAgent: meta.userAgent?.slice(0, 250),
        },
      });
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date(), replacedByTokenId: created.id },
      });
      return created;
    });

    return {
      accessToken,
      refreshToken: plain,
      refreshExpiresAt: newRefresh.expiresAt,
      user: this.sanitizeUser(user),
    };
  }

  async logout(rawToken: string | undefined, meta: RequestMeta, user?: any) {
    if (rawToken) {
      const record = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: sha256(rawToken) },
      });
      if (record && !record.revokedAt) {
        await this.prisma.refreshToken.update({
          where: { id: record.id },
          data: { revokedAt: new Date() },
        });
      }
      const userId = record?.userId ?? user?.id;
      if (userId) {
        await this.audit.log({
          userId,
          hospitalId: record?.userId === user?.id ? user?.hospitalId : undefined,
          action: 'LOGOUT',
          entity: 'User',
          entityId: userId,
          description: 'User signed out',
          ipAddress: meta.ip,
        });
      }
    }
    return { success: true };
  }

  async me(userId: string) {
    const user = await this.loadPublicUser(userId);
    if (!user) throw new UnauthorizedException('Account not found');
    const unread = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { user: this.sanitizeUser(user), unreadNotifications: unread };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      },
      include: {
        hospital: true,
        patient: { select: { id: true, patientCode: true } },
        doctor: { select: { id: true, specialization: true } },
      },
    });
    return { user: this.sanitizeUser(user) };
  }

  async changePassword(user: any, dto: ChangePasswordDto, meta: RequestMeta) {
    const record = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const valid = await bcrypt.compare(dto.currentPassword, record.passwordHash);
    if (!valid) throw new BadRequestException('Current password is incorrect');
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId: user.id,
      hospitalId: user.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: user.id,
      description: 'Password changed',
      ipAddress: meta.ip,
    });
    const full = await this.loadPublicUser(user.id);
    const tokens = await this.issueTokens(full, meta);
    return { success: true, ...tokens, user: this.sanitizeUser(full) };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMeta) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
    });
    const generic = {
      message: 'If an account exists for that email, a reset link has been sent.',
    };
    if (!user) return generic;

    const token = randomToken(32);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: sha256(token),
        passwordResetExpires: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
    const url = `${this.config.get('APP_URL')}/reset-password?token=${token}`;
    void this.mail.sendPasswordReset(user.email, user.firstName, url);
    await this.audit.log({
      userId: user.id,
      hospitalId: user.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: user.id,
      description: 'Password reset requested',
      ipAddress: meta.ip,
    });
    return {
      ...generic,
      ...(process.env.NODE_ENV !== 'production' ? { devResetToken: token } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta) {
    const record = await this.prisma.user.findUnique({
      where: { passwordResetToken: sha256(dto.token) },
    });
    if (!record || !record.passwordResetExpires || record.passwordResetExpires.getTime() < Date.now()) {
      throw new BadRequestException('This reset link is invalid or has expired');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.id },
        data: {
          passwordHash,
          passwordResetToken: null,
          passwordResetExpires: null,
          emailVerified: true,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      userId: record.id,
      hospitalId: record.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: record.id,
      description: 'Password reset completed',
      ipAddress: meta.ip,
    });
    return { success: true, message: 'Password updated. You can now sign in.' };
  }

  async resendVerification(email: string, _meta: RequestMeta) {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null },
    });
    const generic = { message: 'If verification is pending, a new code has been sent.' };
    if (!user || user.emailVerified) return generic;
    const code = await this.generateVerificationCode(user.id);
    void this.mail.sendVerificationCode(user.email, user.firstName, code);
    return {
      ...generic,
      ...(process.env.NODE_ENV !== 'production' ? { devVerificationCode: code } : {}),
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
    });
    if (!user) throw new BadRequestException('Verification code is invalid or expired');
    if (user.emailVerified) return { success: true, message: 'Email already verified' };
    if (
      !user.emailVerificationCode ||
      user.emailVerificationCode !== sha256(dto.code) ||
      !user.emailVerificationExpires ||
      user.emailVerificationExpires.getTime() < Date.now()
    ) {
      throw new BadRequestException('Verification code is invalid or expired');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationCode: null,
        emailVerificationExpires: null,
      },
    });
    await this.audit.log({
      userId: user.id,
      hospitalId: user.hospitalId,
      action: 'UPDATE',
      entity: 'User',
      entityId: user.id,
      description: 'Email verified',
    });
    return { success: true, message: 'Email verified successfully' };
  }

  /** Public list of verified hospitals for patient registration. */
  async publicHospitals() {
    return this.prisma.hospital.findMany({
      where: { status: 'VERIFIED', deletedAt: null },
      select: { id: true, name: true, slug: true, city: true, state: true, logoUrl: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Used by admin "create staff" flows. */
  async hashPassword(plain: string) {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
  }
}
