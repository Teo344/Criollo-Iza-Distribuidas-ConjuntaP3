export interface AuditEventPayload {
  entity: string;
  action: 'create' | 'update' | 'delete';
  userId: string | null;
  userEmail: string | null;
  timestamp: string;
  data: unknown;
}
