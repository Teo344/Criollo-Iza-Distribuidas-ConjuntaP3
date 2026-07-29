import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqp-connection-manager';
import type { ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel } from 'amqplib';

export type AuditAction = 'create' | 'update' | 'delete';

export type AuditEntity = 'User' | 'Wine' | 'Establishment' | 'Reservation' | 'Payment' | 'Review';

export interface AuditEvent {
  entity: AuditEntity;
  action: AuditAction;
  userId?: string | null;
  userEmail?: string | null;
  data: unknown;
}

export const AUDIT_EXCHANGE = 'audit.events';

/**
 * Publica eventos de auditoría en RabbitMQ. Nunca debe bloquear ni romper el flujo de negocio
 * que lo invoca: si el broker no responde, amqp-connection-manager reintenta la conexión y
 * bufferea los mensajes en memoria hasta reconectar.
 */
@Injectable()
export class AuditPublisherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditPublisherService.name);
  private connection?: amqp.AmqpConnectionManager;
  private channel?: ChannelWrapper;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const url = this.config.get<string>('rabbitmq.url') ?? 'amqp://guest:guest@localhost:5672';
    try {
      this.connection = amqp.connect([url], { heartbeatIntervalInSeconds: 10 });
      this.connection.on('connect', () => this.logger.log('Conectado a RabbitMQ'));
      this.connection.on('disconnect', (params) =>
        this.logger.warn(`Desconectado de RabbitMQ, reintentando: ${params?.err?.message ?? ''}`),
      );

      this.channel = this.connection.createChannel({
        json: false,
        setup: (ch: ConfirmChannel) => ch.assertExchange(AUDIT_EXCHANGE, 'topic', { durable: true }),
      });
    } catch (err) {
      this.logger.error(`No se pudo inicializar el publisher de auditoría: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // best-effort en el shutdown
    }
  }

  /** Fire-and-forget: no se debe hacer `await` de esto en el camino crítico del request. */
  publish(event: AuditEvent): void {
    if (!this.channel) return;

    const routingKey = `${event.entity.toLowerCase()}.${event.action}`;
    const payload = {
      entity: event.entity,
      action: event.action,
      userId: event.userId ?? null,
      userEmail: event.userEmail ?? null,
      timestamp: new Date().toISOString(),
      data: event.data,
    };

    try {
      this.channel
        .publish(AUDIT_EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
          persistent: true,
          contentType: 'application/json',
        })
        .catch((err: Error) => {
          this.logger.warn(`No se pudo publicar evento de auditoría (${routingKey}): ${err.message}`);
        });
    } catch (err) {
      this.logger.warn(`Error inesperado publicando evento de auditoría (${routingKey}): ${(err as Error).message}`);
    }
  }
}
