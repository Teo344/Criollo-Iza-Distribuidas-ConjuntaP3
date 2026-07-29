import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { QueryAuditDto } from './dto/query-audit.dto';

/**
 * Rutas montadas en la raíz a propósito: el Ingress reescribe "/api/audit/..." a "/..."
 * antes de reenviar al pod (ver k8s/40-ingress.yaml), así que aquí no se repite el prefijo.
 */
@ApiTags('audit')
@Controller()
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'Lista paginada de auditorías (filtros: entity, action, userId, dateFrom, dateTo)' })
  list(@Query() query: QueryAuditDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle completo de un registro de auditoría' })
  get(@Param('id') id: string) {
    return this.service.get(id);
  }
}
