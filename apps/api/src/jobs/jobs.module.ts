import { Global, Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [NotificationsModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
