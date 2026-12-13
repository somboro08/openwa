import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateConversationDto {
  @IsOptional()
  @IsIn(['open', 'pending', 'resolved', 'spam'])
  status?: string;

  @IsOptional()
  @IsIn(['low', 'normal', 'high', 'urgent'])
  priority?: string;
}

export class AssignConversationDto {
  @IsOptional()
  @IsString()
  assignedUserId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reason?: string;
}

export class CreateInternalNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body: string;
}
