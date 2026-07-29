import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditPublisherService } from '../../audit-publisher/audit-publisher.service';
import { CreateWineDto } from './dto/create-wine.dto';
import { UpdateWineDto } from './dto/update-wine.dto';
import { CreateEstablishmentDto } from './dto/create-establishment.dto';
import { UpdateEstablishmentDto } from './dto/update-establishment.dto';

interface Actor {
  userId: string;
  email: string;
}

@Injectable()
export class AdminCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditPublisherService,
  ) {}

  async createWine(dto: CreateWineDto, actor: Actor) {
    const wine = await this.prisma.wine.create({ data: dto as any });
    this.audit.publish({
      entity: 'Wine', action: 'create', userId: actor.userId, userEmail: actor.email,
      data: { after: wine },
    });
    return wine;
  }

  async updateWine(id: string, dto: UpdateWineDto, actor: Actor) {
    const before = await this.prisma.wine.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Vino no encontrado.');
    const after = await this.prisma.wine.update({ where: { id }, data: dto as any });
    this.audit.publish({
      entity: 'Wine', action: 'update', userId: actor.userId, userEmail: actor.email,
      data: { before, after },
    });
    return after;
  }

  async deleteWine(id: string, actor: Actor) {
    const before = await this.prisma.wine.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Vino no encontrado.');
    await this.prisma.wine.delete({ where: { id } });
    this.audit.publish({
      entity: 'Wine', action: 'delete', userId: actor.userId, userEmail: actor.email,
      data: { before },
    });
    return { ok: true };
  }

  async createEstablishment(dto: CreateEstablishmentDto, actor: Actor) {
    const establishment = await this.prisma.establishment.create({ data: dto as any });
    this.audit.publish({
      entity: 'Establishment', action: 'create', userId: actor.userId, userEmail: actor.email,
      data: { after: establishment },
    });
    return establishment;
  }

  async updateEstablishment(id: string, dto: UpdateEstablishmentDto, actor: Actor) {
    const before = await this.prisma.establishment.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Tienda no encontrada.');
    const after = await this.prisma.establishment.update({ where: { id }, data: dto as any });
    this.audit.publish({
      entity: 'Establishment', action: 'update', userId: actor.userId, userEmail: actor.email,
      data: { before, after },
    });
    return after;
  }

  async deleteEstablishment(id: string, actor: Actor) {
    const before = await this.prisma.establishment.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Tienda no encontrada.');
    await this.prisma.establishment.delete({ where: { id } });
    this.audit.publish({
      entity: 'Establishment', action: 'delete', userId: actor.userId, userEmail: actor.email,
      data: { before },
    });
    return { ok: true };
  }
}
