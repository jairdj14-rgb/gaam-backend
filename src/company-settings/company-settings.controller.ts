import { Controller, Post, Body, Get, UseGuards } from '@nestjs/common';
import { CompanySettingsService } from './company-settings.service';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';

@Controller('company-settings')
@UseGuards(JwtAuthGuard)
export class CompanySettingsController {
  constructor(private service: CompanySettingsService) {}

  @Post()
  create(@Body() body: any) {
    return this.service.createSettings(body);
  }

  @Get()
  get() {
    return this.service.getSettings();
  }
}
