import { Body, Controller, Delete, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../../../common/decorators/current-user.decorator';
import { AdminCatalogService } from './admin-catalog.service';
import { CreateWineDto } from './dto/create-wine.dto';
import { UpdateWineDto } from './dto/update-wine.dto';
import { CreateEstablishmentDto } from './dto/create-establishment.dto';
import { UpdateEstablishmentDto } from './dto/update-establishment.dto';

@ApiTags('admin-catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly service: AdminCatalogService) {}

  @Post('wines')
  @ApiOperation({ summary: '[ADMIN] Crear un vino en el catálogo' })
  createWine(@CurrentUser() user: AuthUser, @Body() dto: CreateWineDto) {
    return this.service.createWine(dto, { userId: user.userId, email: user.email });
  }

  @Patch('wines/:id')
  @ApiOperation({ summary: '[ADMIN] Actualizar un vino' })
  updateWine(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateWineDto) {
    return this.service.updateWine(id, dto, { userId: user.userId, email: user.email });
  }

  @Delete('wines/:id')
  @ApiOperation({ summary: '[ADMIN] Eliminar un vino' })
  deleteWine(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteWine(id, { userId: user.userId, email: user.email });
  }

  @Post('establishments')
  @ApiOperation({ summary: '[ADMIN] Crear una tienda' })
  createEstablishment(@CurrentUser() user: AuthUser, @Body() dto: CreateEstablishmentDto) {
    return this.service.createEstablishment(dto, { userId: user.userId, email: user.email });
  }

  @Patch('establishments/:id')
  @ApiOperation({ summary: '[ADMIN] Actualizar una tienda' })
  updateEstablishment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateEstablishmentDto) {
    return this.service.updateEstablishment(id, dto, { userId: user.userId, email: user.email });
  }

  @Delete('establishments/:id')
  @ApiOperation({ summary: '[ADMIN] Eliminar una tienda' })
  deleteEstablishment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteEstablishment(id, { userId: user.userId, email: user.email });
  }
}
