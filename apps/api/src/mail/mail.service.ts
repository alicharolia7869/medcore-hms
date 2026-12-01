import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Transactional email adapter. SMTP is optional: when it is not configured,
 * messages are logged (development) so the product remains fully usable.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;
  private readonly configured: boolean;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST') || '';
    this.from = this.config.get<string>('MAIL_FROM') || 'MedCore HMS <no-reply@medcore.local>';
    this.configured = Boolean(host);
    if (this.configured) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.config.get<number>('SMTP_PORT') || 587,
        secure: this.config.get<boolean>('SMTP_SECURE') || false,
        auth: this.config.get<string>('SMTP_USER')
          ? {
              user: this.config.get<string>('SMTP_USER'),
              pass: this.config.get<string>('SMTP_PASSWORD'),
            }
          : undefined,
      });
    }
  }

  isConfigured() {
    return this.configured;
  }

  private layout(title: string, body: string) {
    return `<!doctype html>
<html><body style="margin:0;background:#F5F7FB;font-family:Segoe UI,Arial,sans-serif;color:#172B4D">
  <div style="max-width:560px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E4E9F2">
    <div style="background:#173B70;padding:24px 28px;color:#fff">
      <div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;opacity:.75">MedCore HMS</div>
      <div style="font-size:21px;font-weight:600;margin-top:4px">${title}</div>
    </div>
    <div style="padding:28px;font-size:14px;line-height:1.65">${body}</div>
    <div style="padding:16px 28px;background:#F8FAFC;color:#64748B;font-size:12px">
      This is an automated message from MedCore HMS. Please do not reply.
    </div>
  </div>
</body></html>`;
  }

  async send(options: MailOptions): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(`[mail:console] to=${options.to} subject="${options.subject}"`);
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(options.text || options.html.replace(/<[^>]+>/g, ' ').slice(0, 400));
      }
      return false;
    }
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });
      return true;
    } catch (error) {
      this.logger.warn(`Email delivery failed: ${(error as Error).message}`);
      return false;
    }
  }

  async sendVerificationCode(to: string, name: string, code: string) {
    await this.send({
      to,
      subject: 'Your MedCore verification code',
      html: this.layout(
        'Verify your email',
        `<p>Hello ${name},</p><p>Your verification code is:</p>
         <div style="font-size:30px;letter-spacing:10px;font-weight:700;color:#173B70;padding:12px 0">${code}</div>
         <p>The code expires in 15 minutes. If you did not create this account you can ignore this email.</p>`,
      ),
    });
  }

  async sendPasswordReset(to: string, name: string, url: string) {
    await this.send({
      to,
      subject: 'Reset your MedCore HMS password',
      html: this.layout(
        'Password reset request',
        `<p>Hello ${name},</p><p>We received a request to reset your password.</p>
         <p><a href="${url}" style="display:inline-block;background:#2563EB;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Reset password</a></p>
         <p>This link expires in 30 minutes. If you did not request a reset, no action is required.</p>`,
      ),
    });
  }

  async sendAppointment(to: string, name: string, details: string) {
    await this.send({
      to,
      subject: 'Appointment update - MedCore HMS',
      html: this.layout('Appointment update', `<p>Hello ${name},</p><p>${details}</p>`),
    });
  }

  async sendAccountCreated(to: string, name: string, role: string, temporaryPassword?: string) {
    await this.send({
      to,
      subject: 'Your MedCore HMS account is ready',
      html: this.layout(
        'Welcome to MedCore HMS',
        `<p>Hello ${name},</p><p>An account has been created for you with the role <strong>${role}</strong>.</p>
         ${temporaryPassword ? `<p>Temporary password: <code style="background:#F1F5F9;padding:2px 6px;border-radius:4px">${temporaryPassword}</code></p><p>Please change it after signing in.</p>` : ''}`,
      ),
    });
  }
}
