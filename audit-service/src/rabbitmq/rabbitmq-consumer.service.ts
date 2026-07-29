import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqp-connection-manager';
import type { ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { hostname } from 'os';
import { AuditService } from '../audit/audit.service';
import { AuditEventsBus } from '../sse/audit-events.bus';
import { AuditEventPayload } from '../audit/audit-event.interface';

export const AUDIT_EXCHANGE = 'audit.events';
export const PERSIST_QUEUE = 'audit.persist';

/**
 * Dos suscripciones sobre el mismo exchange topic:
 *  - "persist": cola compartida y durable, consumo competitivo con ack manual.
 *    Con N réplicas, cada mensaje se procesa y persiste UNA sola vez entre todas.
 *  - "broadcast": cola exclusive/auto-delete por pod, ack automático. Cada réplica
 *    recibe TODOS los eventos para alimentar su propio stream SSE local — si solo
 *    existiera la cola competitiva, un cliente SSE conectado a un pod se perdería
 *    los eventos que procesó el otro pod.
 */
@Injectable()
export class RabbitMqConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqConsumerService.name);
  private connection?: amqp.AmqpConnectionManager;
  private persistChannel?: ChannelWrapper;
  private broadcastChannel?: ChannelWrapper;
  private connected = false;

  constructor(
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
    private readonly eventsBus: AuditEventsBus,
  ) {}

  isConnected(): boolean {
    return this.connected;
  }

  onModuleInit() {
    const url = this.config.get<string>('rabbitmq.url') ?? 'amqp://guest:guest@localhost:5672';
    this.connection = amqp.connect([url], { heartbeatIntervalInSeconds: 10 });
    this.connection.on('connect', () => {
      this.connected = true;
      this.logger.log('Conectado a RabbitMQ');
    });
    this.connection.on('disconnect', (params) => {
      this.connected = false;
      this.logger.warn(`Desconectado de RabbitMQ, reintentando: ${params?.err?.message ?? ''}`);
    });

    this.setupPersistChannel();
    this.setupBroadcastChannel();
  }

  private setupPersistChannel() {
    this.persistChannel = this.connection!.createChannel({
      json: false,
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(AUDIT_EXCHANGE, 'topic', { durable: true });
        await channel.assertQueue(PERSIST_QUEUE, { durable: true });
        await channel.bindQueue(PERSIST_QUEUE, AUDIT_EXCHANGE, '#');
        await channel.prefetch(20);
        await channel.consume(PERSIST_QUEUE, (msg) => this.handlePersistMessage(channel, msg), {
          noAck: false,
        });
      },
    });
  }

  private setupBroadcastChannel() {
    const queueName = `audit.broadcast.${hostname()}.${process.pid}`;
    this.broadcastChannel = this.connection!.createChannel({
      json: false,
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(AUDIT_EXCHANGE, 'topic', { durable: true });
        const q = await channel.assertQueue(queueName, { exclusive: true, autoDelete: true, durable: false });
        await channel.bindQueue(q.queue, AUDIT_EXCHANGE, '#');
        await channel.consume(q.queue, (msg) => this.handleBroadcastMessage(msg), { noAck: true });
      },
    });
  }

  private async handlePersistMessage(channel: ConfirmChannel, msg: ConsumeMessage | null) {
    if (!msg) return;
    try {
      const event = JSON.parse(msg.content.toString()) as AuditEventPayload;
      await this.auditService.record(event);
      channel.ack(msg);
    } catch (err) {
      this.logger.error(`No se pudo persistir el evento de auditoría: ${(err as Error).message}`);
      // No reencolar en bucle infinito ante un mensaje corrupto: se descarta tras el primer fallo.
      channel.nack(msg, false, false);
    }
  }

  private handleBroadcastMessage(msg: ConsumeMessage | null) {
    if (!msg) return;
    try {
      const event = JSON.parse(msg.content.toString()) as AuditEventPayload;
      this.eventsBus.emit(event);
    } catch (err) {
      this.logger.warn(`Mensaje de broadcast inválido: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.persistChannel?.close();
      await this.broadcastChannel?.close();
      await this.connection?.close();
    } catch {
      // best-effort en el shutdown
    }
  }
}
