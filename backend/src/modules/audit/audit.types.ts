// Contrato único del evento de auditoría publicado a RabbitMQ.
// Todos los productores del backend usan esta forma.

export type AuditEntity =
  | 'wine'
  | 'establishment'
  | 'user'
  | 'reservation'
  | 'payment';

export type AuditAction = 'created' | 'updated' | 'deleted';

export interface AuditActor {
  userId?: string | null;
  userEmail?: string | null;
}

export interface AuditEvent {
  entity: AuditEntity;
  action: AuditAction;
  userId: string | null;
  userEmail: string | null;
  timestamp: string; // ISO-8601
  // data: snapshot relevante. En updates puede incluir { before, after }.
  data: Record<string, unknown>;
}
