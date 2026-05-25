import {
  Controller,
  Post,
  Get,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { EvidenceService } from './evidence.service';
import { diskStorage } from 'multer';
import { extname } from 'path';

@Controller('evidence')
@UseGuards(JwtAuthGuard)
export class EvidenceController {
  constructor(private evidenceService: EvidenceService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1e9);

          const extension = extname(file.originalname);

          callback(null, `${uniqueName}${extension}`);
        },
      }),
    }),
  )
  uploadEvidence(
    @UploadedFile() file: Express.Multer.File,
    @Body('lat') lat: number,
    @Body('lng') lng: number,
    @Body('capturedAt') capturedAt?: string,
  ) {
    return this.evidenceService.saveEvidence(file, lat, lng, capturedAt);
  }
  @Get()
  getAll() {
    return this.evidenceService.getAll();
  }
}
