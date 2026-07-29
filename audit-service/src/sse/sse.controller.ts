import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Observable, map } from 'rxjs';
import { AuditEventsBus } from './audit-events.bus';

@ApiTags('audit-sse')
@Controller('events')
export class SseController {
  constructor(private readonly bus: AuditEventsBus) {}

  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return this.bus.stream$.pipe(map((event) => ({ data: event })));
  }
}
