import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));

  const corsOrigins = config.get<string[]>('corsOrigins') ?? ['*'];
  app.enableCors({ origin: corsOrigins.includes('*') ? true : corsOrigins });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('CavaLocal — Audit Service')
    .setDescription('Microservicio de auditoría: consume RabbitMQ, persiste y expone REST + SSE')
    .setVersion('0.1.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = config.get<number>('port') ?? 4000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`audit-service en http://localhost:${port} — Swagger en /docs`);
}
bootstrap();
