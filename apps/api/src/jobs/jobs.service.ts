import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppointmentStatus, LabOrderStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { SmsService } from '../sms/sms.service';

const REMINDER_WINDOW_MINUTES = 120;
const RUN_INTERVAL_MS = 10 * 60 * 1000;
const INVENTORY_SCAN_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Background worker. Uses BullMQ + Redis when REDIS_URL is configured, and an
 * in-process scheduler otherwise so local development needs no extra services.
 */
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private timer?: NodeJS.Timeout;
  private queue: any;
  private worker: any;
  private lastInventoryScan = 0;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const redisUrl = this.config.get<string>('REDIS_URL');
    const enabled = this.config.get<boolean>('REDIS_ENABLED');

    if (redisUrl && enabled) {
      try {
        const { Queue, Worker } = await import('bullmq');
        const connection = { url: redisUrl };
        this.queue = new Queue('medcore-jobs', { connection });
        this.worker = new Worker(
          'medcore-jobs',
          async (job: { name: string }) => {
            if (job.name === 'reminders') await this.runAll();
            if (job.name === 'inventory') await this.scanInventory();
          },
          { connection },
        );
        await this.queue.add('reminders', {}, { repeat: { every: RUN_INTERVAL_MS }, jobId: 'reminders' });
        this.logger.log('Background jobs running through BullMQ/Redis');
      } catch (error) {
        this.logger.warn(`BullMQ unavailable, using in-process scheduler: ${(error as Error).message}`);
        this.startInProcess();
      }
    } else {
      this.startInProcess();
    }

    // Warm up asynchronously so API boot is never blocked by scanning.
    setTimeout(() => {
      void this.runAll();
    }, 4000);
  }

  private startInProcess() {
    this.timer = setInterval(() => {
      void this.runAll();
    }, RUN_INTERVAL_MS);
    this.timer.unref?.();
    this.logger.log('Background jobs running in-process');
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    try {
      await this.worker?.close();
      await this.queue?.close();
    } catch {
      // ignore shutdown errors
    }
  }

  async runAll() {
    if (this.running) return;
    this.running = true;
    try {
      await this.sendAppointmentReminders();
      if (Date.now() - this.lastInventoryScan > INVENTORY_SCAN_INTERVAL_MS) {
        this.lastInventoryScan = Date.now();
        await this.scanInventory();
      }
      await this.expireStaleLabOrders();
    } catch (error) {
      this.logger.warn(`Job run failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async alreadyNotified(userId: string, type: string, link: string) {
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const existing = await this.prisma.notification.findFirst({
      where: { userId, type: type as any, link, createdAt: { gte: since } },
      select: { id: true },
    });
    return Boolean(existing);
  }

  async sendAppointmentReminders() {
    const now = new Date();
    const until = new Date(now.getTime() + REMINDER_WINDOW_MINUTES * 60 * 1000);
    const appointments = await this.prisma.appointment.findMany({
      where: {
        scheduledAt: { gte: now, lte: until },
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
      },
      include: {
        patient: { include: { user: { select: { id: true, email: true } } } },
        doctor: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
      },
      take: 200,
    });

    for (const appointment of appointments) {
      const link = `/appointments?focus=${appointment.id}`;
      const patientUserId = appointment.patient.userId;
      const doctorName = `Dr. ${appointment.doctor.user.firstName} ${appointment.doctor.user.lastName}`;
      if (patientUserId && !(await this.alreadyNotified(patientUserId, 'APPOINTMENT_REMINDER', link))) {
        await this.notifications.create({
          userId: patientUserId,
          hospitalId: appointment.hospitalId,
          type: 'APPOINTMENT_REMINDER',
          severity: 'INFO',
          title: 'Upcoming appointment',
          message: `You have an appointment with ${doctorName} on ${appointment.scheduledAt.toLocaleString()}.`,
          link,
        });
        if (appointment.patient.email) {
          await this.mail.sendAppointment(
            appointment.patient.email,
            `${appointment.patient.firstName}`,
            `Reminder: your appointment is scheduled for <strong>${appointment.scheduledAt.toLocaleString()}</strong>.`,
          );
        }
        if (appointment.patient.phone) {
          await this.sms.send(
            appointment.patient.phone,
            `MedCore: reminder for your appointment on ${appointment.scheduledAt.toLocaleString()}.`,
          );
        }
      }
    }
    if (appointments.length) this.logger.log(`Appointment reminder run processed ${appointments.length} appointment(s)`);
  }

  async scanInventory() {
    const hospitals = await this.prisma.hospital.findMany({
      where: { status: 'VERIFIED', deletedAt: null },
      select: { id: true, settings: true },
    });

    for (const hospital of hospitals) {
      const medicines = await this.prisma.medicine.findMany({
        where: { hospitalId: hospital.id, isActive: true, deletedAt: null },
        include: { batches: { where: { isActive: true } } },
      });
      const now = new Date();
      const alertWindow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const lowStock: string[] = [];
      const expiring: string[] = [];

      for (const medicine of medicines) {
        const stock = medicine.batches
          .filter((b) => b.expiryDate > now)
          .reduce((sum, b) => sum + b.quantity, 0);
        if (stock <= medicine.reorderLevel) {
          lowStock.push(`${medicine.name} (${stock} ${medicine.unit} left, reorder at ${medicine.reorderLevel})`);
          await this.notifications.notifyRoles(hospital.id, [Role.HOSPITAL_ADMIN, Role.PHARMACIST], {
            type: 'LOW_STOCK',
            severity: 'WARNING',
            title: 'Low stock alert',
            message: `${medicine.name} is below its reorder level (${stock} in stock).`,
            link: `/pharmacy?tab=inventory&medicine=${medicine.id}`,
          });
        }
        for (const batch of medicine.batches) {
          if (batch.quantity > 0 && batch.expiryDate <= alertWindow) {
            expiring.push(`${medicine.name} batch ${batch.batchNumber}`);
            await this.notifications.notifyRoles(hospital.id, [Role.HOSPITAL_ADMIN, Role.PHARMACIST], {
              type: 'EXPIRY_ALERT',
              severity: 'CRITICAL',
              title: 'Medicine expiring soon',
              message: `${medicine.name} batch ${batch.batchNumber} expires on ${batch.expiryDate.toLocaleDateString()}.`,
              link: `/pharmacy?tab=batches&medicine=${medicine.id}`,
            });
          }
        }
      }
      if (lowStock.length || expiring.length) {
        this.logger.log(
          `Inventory scan ${hospital.id}: ${lowStock.length} low-stock, ${expiring.length} expiring`,
        );
      }
    }
  }

  /** Escalate lab orders stuck in processing for more than 48 hours. */
  private async expireStaleLabOrders() {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const stale = await this.prisma.labOrder.findMany({
      where: {
        status: { in: [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED, LabOrderStatus.PROCESSING] },
        orderedAt: { lte: cutoff },
      },
      select: { id: true, hospitalId: true, orderCode: true },
      take: 50,
    });
    for (const order of stale) {
      await this.notifications.notifyRoles(order.hospitalId, [Role.LAB_TECHNICIAN, Role.HOSPITAL_ADMIN], {
        type: 'SYSTEM',
        severity: 'WARNING',
        title: 'Lab order overdue',
        message: `Order ${order.orderCode} has been pending for over 48 hours.`,
        link: `/laboratory?order=${order.id}`,
      });
    }
  }
}
