import { Global, Module } from '@nestjs/common';
import { SseController } from './sse.controller';
import { AuditEventsBus } from './audit-events.bus';

@Global()
@Module({
  controllers: [SseController],
  providers: [AuditEventsBus],
  exports: [AuditEventsBus],
})
export class SseModule {}
