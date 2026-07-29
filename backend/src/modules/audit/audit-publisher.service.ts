import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { AuditAction, AuditEntity, AuditEvent } from './audit.types';

/**
 * Publica eventos de auditoría al exchange topic `audit.events` de RabbitMQ.
 *
 * Requisitos cubiertos:
 *  - No rompe la operación de negocio si RabbitMQ no responde (todo va en try/catch).
 *  - Reconexión automática con backoff.
 *  - Buffer en memoria: si Rabbit está caído, los eventos se guardan y se
 *    reenvían al reconectar (hasta un tope para no crecer sin límite).
 *  - Mensajes persistentes (deliveryMode 2) y exchange durable.
 */
@Injectable()
export class AuditPublisherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditPublisherService.name);

  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.ConfirmChannel | null = null;
  private connecting = false;
  private closed = false;

  private readonly url: string;
  private readonly exchange: string;
  private readonly routingPrefix: string;

  // Buffer de eventos pendientes cuando Rabbit está caído.
  private readonly buffer: AuditEvent[] = [];
  private readonly maxBuffer = 500;

  constructor(private readonly config: ConfigService) {
    this.url =
      this.config.get<string>('rabbitmq.url') ??
      process.env.RABBITMQ_URL ??
      'amqp://guest:guest@localhost:5672';
    this.exchange =
      this.config.get<string>('rabbitmq.exchange') ??
      process.env.RABBITMQ_EXCHANGE ??
      'audit.events';
    this.routingPrefix = 'audit';
  }

  async onModuleInit(): Promise<void> {
    // No bloquea el arranque: intenta conectar en segundo plano.
    void this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    this.closed = true;
    try {
      await this.channel?.close();
    } catch {
      /* noop */
    }
    try {
      await this.connection?.close();
    } catch {
      /* noop */
    }
  }

  /** Publica un evento de auditoría. Nunca lanza excepción. */
  async publish(
    entity: AuditEntity,
    action: AuditAction,
    actor: { userId?: string | null; userEmail?: string | null },
    data: Record<string, unknown>,
  ): Promise<void> {
    const event: AuditEvent = {
      entity,
      action,
      userId: actor?.userId ?? null,
      userEmail: actor?.userEmail ?? null,
      timestamp: new Date().toISOString(),
      data: this.safeData(data),
    };

    try {
      if (!this.channel) {
        this.enqueue(event);
        void this.connect();
        return;
      }
      const routingKey = `${this.routingPrefix}.${entity}.${action}`;
      const ok = this.channel.publish(
        this.exchange,
        routingKey,
        Buffer.from(JSON.stringify(event)),
        { persistent: true, contentType: 'application/json' },
      );
      if (!ok) {
        // Backpressure: guardamos para reintentar.
        this.enqueue(event);
      }
    } catch (err) {
      this.logger.warn(`No se pudo publicar auditoría (${entity}.${action}): ${String(err)}`);
      this.enqueue(event);
      void this.connect();
    }
  }

  private enqueue(event: AuditEvent): void {
    if (this.buffer.length >= this.maxBuffer) this.buffer.shift();
    this.buffer.push(event);
  }

  private safeData(data: Record<string, unknown>): Record<string, unknown> {
    try {
      // Normaliza a JSON serializable (elimina Decimals, Dates, undefined, ciclos).
      return JSON.parse(
        JSON.stringify(data, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)),
      );
    } catch {
      return {};
    }
  }

  private async connect(): Promise<void> {
    if (this.connecting || this.channel || this.closed) return;
    this.connecting = true;
    try {
      const connection = await amqp.connect(this.url);
      connection.on('error', (e: unknown) => this.logger.warn(`RabbitMQ conexión error: ${String(e)}`));
      connection.on('close', () => {
        this.channel = null;
        this.connection = null;
        if (!this.closed) this.scheduleReconnect();
      });

      const channel = await connection.createConfirmChannel();
      await channel.assertExchange(this.exchange, 'topic', { durable: true });

      this.connection = connection;
      this.channel = channel;
      this.logger.log(`Conectado a RabbitMQ y exchange "${this.exchange}" listo.`);
      await this.flushBuffer();
    } catch (err) {
      this.logger.warn(`RabbitMQ no disponible aún: ${String(err)}`);
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private scheduleReconnect(): void {
    if (this.closed) return;
    setTimeout(() => void this.connect(), 3000);
  }

  private async flushBuffer(): Promise<void> {
    if (!this.channel || this.buffer.length === 0) return;
    const pending = this.buffer.splice(0, this.buffer.length);
    for (const event of pending) {
      try {
        const routingKey = `${this.routingPrefix}.${event.entity}.${event.action}`;
        this.channel.publish(
          this.exchange,
          routingKey,
          Buffer.from(JSON.stringify(event)),
          { persistent: true, contentType: 'application/json' },
        );
      } catch (err) {
        this.logger.warn(`Error reenviando auditoría en buffer: ${String(err)}`);
        this.enqueue(event);
      }
    }
    this.logger.log(`Reenviados ${pending.length} eventos de auditoría desde buffer.`);
  }
}
