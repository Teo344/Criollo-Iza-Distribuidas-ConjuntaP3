import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthService, HealthStatus } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Estado del servicio y conexión a la base de datos' })
  async check(): Promise<HealthStatus> {
    const result = await this.healthService.check();
    // 503 si la BD no responde: así sirve como readinessProbe real en Kubernetes,
    // no solo como "el proceso está vivo".
    if (result.status === 'degraded') throw new ServiceUnavailableException(result);
    return result;
  }
}
