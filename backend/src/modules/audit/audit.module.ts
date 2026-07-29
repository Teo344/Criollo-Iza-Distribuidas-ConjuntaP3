import { Global, Module } from '@nestjs/common';
import { AuditPublisherService } from './audit-publisher.service';

/**
 * Módulo global: expone AuditPublisherService a todos los servicios
 * sin necesidad de importarlo en cada módulo de negocio.
 */
@Global()
@Module({
  providers: [AuditPublisherService],
  exports: [AuditPublisherService],
})
export class AuditModule {}
