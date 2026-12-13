import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/decorators/auth.decorators';
import { ApiKeyRole } from '../auth/entities/api-key.entity';
import { CreateWhatsappAccountDto, UpdateWhatsappAccountDto } from './dto/whatsapp-account.dto';
import { WhatsappAccountService } from './whatsapp-account.service';

@ApiTags('whatsapp-accounts')
@Controller('whatsapp-accounts')
export class WhatsappAccountController {
  constructor(private readonly accounts: WhatsappAccountService) {}

  @Get()
  @ApiOperation({ summary: 'List WhatsApp accounts in the authenticated tenant' })
  findAll() { return this.accounts.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'Get a WhatsApp account without exposing credentials' })
  findOne(@Param('id', ParseUUIDPipe) id: string) { return this.accounts.findOne(id); }

  @Post()
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Create a tenant WhatsApp account' })
  create(@Body() dto: CreateWhatsappAccountDto) { return this.accounts.create(dto); }

  @Patch(':id')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update status or session binding' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateWhatsappAccountDto) {
    return this.accounts.update(id, dto);
  }

  @Post(':id/test')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Test a WhatsApp provider connection without sending a message' })
  testConnection(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.testConnection(id);
  }
}
