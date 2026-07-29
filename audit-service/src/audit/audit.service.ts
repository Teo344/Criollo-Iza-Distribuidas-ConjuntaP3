import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryAuditDto } from './dto/query-audit.dto';
import { AuditEventPayload } from './audit-event.interface';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Persiste un evento consumido de RabbitMQ. Idempotente a nivel de "una fila por mensaje". */
  async record(event: AuditEventPayload) {
    return this.prisma.auditLog.create({
      data: {
        entity: event.entity,
        action: event.action,
        userId: event.userId ?? null,
        userEmail: event.userEmail ?? null,
        data: (event.data ?? {}) as Prisma.InputJsonValue,
        createdAt: event.timestamp ? new Date(event.timestamp) : undefined,
      },
    });
  }

  async list(query: QueryAuditDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const where: Prisma.AuditLogWhereInput = {};
    if (query.entity) where.entity = query.entity;
    if (query.action) where.action = query.action;
    if (query.userId) where.userId = query.userId;
    if (query.dateFrom || query.dateTo) {
      where.createdAt = {
        ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
        ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
      };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async get(id: string) {
    const item = await this.prisma.auditLog.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Registro de auditoría no encontrado.');
    return item;
  }
}
