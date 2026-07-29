import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { SseModule } from './sse/sse.module';
import { RabbitMqModule } from './rabbitmq/rabbitmq.module';
import { AuditModule } from './audit/audit.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    PrismaModule,
    SseModule,
    AuditModule,
    RabbitMqModule,
    HealthModule,
  ],
})
export class AppModule {}
