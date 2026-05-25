import { IsNumber } from 'class-validator';

export class SendLocationDto {
  @IsNumber()
  lat: number;

  @IsNumber()
  lng: number;
}
