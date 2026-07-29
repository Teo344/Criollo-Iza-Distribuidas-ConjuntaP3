import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { AuditEventPayload } from '../audit/audit-event.interface';

/**
 * Bus en memoria, local a este pod. Se alimenta de la cola de broadcast exclusiva
 * de RabbitMQ (una por pod), así que todos los pods reciben el 100% de los eventos
 * sin importar a cuál esté conectado el navegador vía SSE.
 */
@Injectable()
export class AuditEventsBus {
  private readonly subject = new Subject<AuditEventPayload>();
  readonly stream$ = this.subject.asObservable();

  emit(event: AuditEventPayload): void {
    this.subject.next(event);
  }
}
