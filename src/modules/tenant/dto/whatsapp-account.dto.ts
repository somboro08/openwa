import { IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateWhatsappAccountDto {
  @IsIn(['openwa', 'meta_cloud'])
  provider: string;

  @IsString()
  @MaxLength(255)
  providerAccountId: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  providerPhoneId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  displayName?: string;

  @IsString()
  @MaxLength(255)
  credentialsReference: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class UpdateWhatsappAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  displayName?: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
