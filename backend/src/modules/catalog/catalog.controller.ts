import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { CatalogService } from './catalog.service';
import { ListWinesQueryDto } from './dto/list-wines-query.dto';
import { CreateWineDto } from './dto/create-wine.dto';
import { UpdateWineDto } from './dto/update-wine.dto';

@ApiTags('catalog')
@Controller('wines')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  @ApiOperation({ summary: 'Catálogo paginado de vinos (filtros, orden, agregado de reseñas)' })
  list(@Query() query: ListWinesQueryDto) {
    return this.catalogService.listWines(query);
  }

  @Get('facets')
  @ApiOperation({ summary: 'Conteos por tipo, país y cepa para filtros' })
  facets() {
    return this.catalogService.facets();
  }

  @Get('bestsellers')
  @ApiOperation({ summary: 'Top de vinos por puntaje de crítica' })
  bestsellers() {
    return this.catalogService.bestsellers(10);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ficha de un vino con precios por tienda y referencias' })
  get(@Param('id') id: string) {
    return this.catalogService.getWine(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear un vino (emite evento de auditoría)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateWineDto) {
    return this.catalogService.createWine(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar un vino (emite evento de auditoría)' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateWineDto) {
    return this.catalogService.updateWine(user, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar un vino (emite evento de auditoría)' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalogService.deleteWine(user, id);
  }
}
