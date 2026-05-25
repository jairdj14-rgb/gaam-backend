import { IsNumber } from 'class-validator';

export class CheckZoneDto {
  @IsNumber()
  lat: number;

  @IsNumber()
  lng: number;
}
