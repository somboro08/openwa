import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/decorators/auth.decorators';
import { ApiKeyRole } from '../auth/entities/api-key.entity';
import { InboxService } from './inbox.service';
import { AssignConversationDto, CreateInternalNoteDto, UpdateConversationDto } from './dto';

@ApiTags('inbox')
@Controller('conversations')
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  @ApiOperation({ summary: 'List conversations in the authenticated tenant' })
  findAll(@Query('status') status?: string) { return this.inbox.findAll(status); }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.inbox.findOne(id); }

  @Patch(':id')
  @RequireRole(ApiKeyRole.OPERATOR)
  update(@Param('id') id: string, @Body() dto: UpdateConversationDto) { return this.inbox.update(id, dto); }

  @Post(':id/assign')
  @RequireRole(ApiKeyRole.OPERATOR)
  assign(@Param('id') id: string, @Body() dto: AssignConversationDto) { return this.inbox.assign(id, dto); }

  @Get(':id/notes')
  listNotes(@Param('id') id: string) { return this.inbox.listNotes(id); }

  @Post(':id/notes')
  @RequireRole(ApiKeyRole.OPERATOR)
  addNote(@Param('id') id: string, @Body() dto: CreateInternalNoteDto) { return this.inbox.addNote(id, dto); }
}
