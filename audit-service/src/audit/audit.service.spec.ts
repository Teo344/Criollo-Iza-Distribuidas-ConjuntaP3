import { AuditService } from './audit.service';

describe('AuditService.record', () => {
  const prisma = { auditLog: { create: jest.fn() } } as any;
  const svc = new AuditService(prisma);

  beforeEach(() => jest.clearAllMocks());

  it('persiste el evento con los campos del mensaje', async () => {
    prisma.auditLog.create.mockResolvedValue({ id: 'a1' });
    await svc.record({
      entity: 'Reservation', action: 'create', userId: 'u1', userEmail: 'ana@example.com',
      timestamp: '2026-07-29T10:00:00.000Z', data: { after: { id: 'r1' } },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entity: 'Reservation', action: 'create', userId: 'u1', userEmail: 'ana@example.com',
        data: { after: { id: 'r1' } },
      }),
    });
  });
});

describe('AuditService.list', () => {
  const prisma = {
    auditLog: { findMany: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(),
  } as any;
  const svc = new AuditService(prisma);

  beforeEach(() => jest.clearAllMocks());

  it('aplica filtros y paginación por defecto', async () => {
    prisma.$transaction.mockResolvedValue([[{ id: 'a1' }], 1]);
    const out = await svc.list({ entity: 'Wine', action: 'create' } as any);
    expect(out).toEqual({ items: [{ id: 'a1' }], total: 1, page: 1, pageSize: 20 });
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
