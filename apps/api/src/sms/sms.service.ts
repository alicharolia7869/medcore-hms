import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Optional Twilio SMS adapter. Without credentials, messages are logged so the
 * notification pipeline can be exercised end-to-end in development.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly sid: string;
  private readonly token: string;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.sid = this.config.get<string>('TWILIO_ACCOUNT_SID') || '';
    this.token = this.config.get<string>('TWILIO_AUTH_TOKEN') || '';
    this.from = this.config.get<string>('TWILIO_FROM_NUMBER') || '';
  }

  isConfigured() {
    return Boolean(this.sid && this.token && this.from);
  }

  async send(to: string, message: string): Promise<boolean> {
    if (!to) return false;
    if (!this.isConfigured()) {
      this.logger.log(`[sms:console] to=${to} message="${message.slice(0, 160)}"`);
      return false;
    }
    try {
      const body = new URLSearchParams({ To: to, From: this.from, Body: message });
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        },
      );
      if (!response.ok) {
        this.logger.warn(`Twilio rejected message (${response.status}): ${await response.text()}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn(`SMS delivery failed: ${(error as Error).message}`);
      return false;
    }
  }
}
