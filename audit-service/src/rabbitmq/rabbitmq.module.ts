import { Global, Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SseModule } from '../sse/sse.module';
import { RabbitMqConsumerService } from './rabbitmq-consumer.service';

@Global()
@Module({
  imports: [AuditModule, SseModule],
  providers: [RabbitMqConsumerService],
  exports: [RabbitMqConsumerService],
})
export class RabbitMqModule {}
