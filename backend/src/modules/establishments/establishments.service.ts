import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditPublisherService } from '../audit/audit-publisher.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CreateEstablishmentDto } from './dto/create-establishment.dto';
import { UpdateEstablishmentDto } from './dto/update-establishment.dto';

@Injectable()
export class EstablishmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditPublisherService,
  ) {}

  list() {
    return this.prisma.establishment.findMany({ orderBy: { name: 'asc' } });
  }

  async get(id: string) {
    const est = await this.prisma.establishment.findUnique({ where: { id } });
    if (!est) throw new NotFoundException('Establecimiento no encontrado');
    return est;
  }

  async create(actor: AuthUser | undefined, dto: CreateEstablishmentDto) {
    const est = await this.prisma.establishment.create({
      data: {
        name: dto.name,
        type: dto.type,
        lat: dto.lat,
        lng: dto.lng,
        address: dto.address,
        contactPhone: dto.contactPhone,
        contactEmail: dto.contactEmail,
        ownerUserId: actor?.userId,
      },
    });
    await this.audit.publish(
      'establishment',
      'created',
      { userId: actor?.userId, userEmail: actor?.email },
      { id: est.id, name: est.name, type: est.type, address: est.address },
    );
    return est;
  }

  async update(actor: AuthUser | undefined, id: string, dto: UpdateEstablishmentDto) {
    const before = await this.prisma.establishment.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Establecimiento no encontrado');
    const est = await this.prisma.establishment.update({ where: { id }, data: { ...dto } });
    await this.audit.publish(
      'establishment',
      'updated',
      { userId: actor?.userId, userEmail: actor?.email },
      {
        id: est.id,
        before: { name: before.name, address: before.address },
        after: { name: est.name, address: est.address },
      },
    );
    return est;
  }

  async remove(actor: AuthUser | undefined, id: string) {
    const before = await this.prisma.establishment.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Establecimiento no encontrado');
    await this.prisma.establishment.delete({ where: { id } });
    await this.audit.publish(
      'establishment',
      'deleted',
      { userId: actor?.userId, userEmail: actor?.email },
      { id: before.id, name: before.name },
    );
    return { ok: true, id };
  }
}
