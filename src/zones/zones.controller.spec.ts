import { Test, TestingModule } from '@nestjs/testing';
import { ZonesController } from './zones.controller';
import { CheckZoneDto } from './dto/check-zone.dto';

describe('ZonesController', () => {
  let controller: ZonesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ZonesController],
    }).compile();

    controller = module.get<ZonesController>(ZonesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
