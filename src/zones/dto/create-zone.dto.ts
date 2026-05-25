import { IsString, IsNumber, IsOptional, IsBoolean } from 'class-validator';

export class CreateZoneDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  centerLat: number;

  @IsNumber()
  centerLng: number;

  @IsNumber()
  radius: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
