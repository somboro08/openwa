import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  source?: string;

  @IsOptional()
  @IsIn(['new', 'contacted', 'qualified', 'negotiation', 'customer', 'lost'])
  leadStatus?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  leadScore?: number;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(['active', 'inactive', 'blocked'])
  status?: string;

  @IsOptional()
  @IsIn(['new', 'contacted', 'qualified', 'negotiation', 'customer', 'lost'])
  leadStatus?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  leadScore?: number;
}
