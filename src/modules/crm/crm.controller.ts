import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/decorators/auth.decorators';
import { ApiKeyRole } from '../auth/entities/api-key.entity';
import { CrmService } from './crm.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';

@ApiTags('crm')
@Controller('customers')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Get()
  @ApiOperation({ summary: 'List customers in the authenticated tenant' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'leadStatus', required: false })
  async findAll(@Query('search') search?: string, @Query('leadStatus') leadStatus?: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.crm.findAll({
      search,
      leadStatus,
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one customer in the authenticated tenant' })
  findOne(@Param('id') id: string) { return this.crm.findOne(id); }

  @Post()
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Create a customer in the authenticated tenant' })
  create(@Body() dto: CreateCustomerDto) { return this.crm.create(dto); }

  @Patch(':id')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update a customer in the authenticated tenant' })
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) { return this.crm.update(id, dto); }
}
