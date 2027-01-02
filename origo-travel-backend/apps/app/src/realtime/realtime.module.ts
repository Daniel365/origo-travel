import { Module } from '@nestjs/common';
import { REALTIME_PUSH, RealtimeService } from './realtime.service';

@Module({
  providers: [RealtimeService, { provide: REALTIME_PUSH, useExisting: RealtimeService }],
  exports: [RealtimeService, REALTIME_PUSH],
})
export class RealtimeModule {}
