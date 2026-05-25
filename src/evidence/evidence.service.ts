import { Inject, forwardRef, Injectable } from '@nestjs/common';
import { TrackingGateway } from '../tracking/tracking.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { RequestContext } from '../common/request-context';

@Injectable()
export class EvidenceService {
  constructor(
    private prisma: PrismaService,

    @Inject(forwardRef(() => TrackingGateway))
    private trackingGateway: TrackingGateway,
  ) {}

  private calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000;

    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  async saveEvidence(
    file: Express.Multer.File,
    lat: number,
    lng: number,
    capturedAt?: string,
  ) {
    const user = RequestContext.getUser();

    const imageUrl = `/uploads/${file.filename}`;

    //  detectar zona automáticamente
    const zones = await this.prisma.zone.findMany({
      where: {
        companyId: user.companyId,
        isActive: true,
      },
    });

    let detectedZoneId: string | null = null;

    for (const zone of zones) {
      const distance = this.calculateDistance(
        zone.centerLat,
        zone.centerLng,
        lat,
        lng,
      );

      if (distance <= zone.radius) {
        detectedZoneId = zone.id;
        break;
      }
    }

    if (!detectedZoneId) {
      console.log('⚠️ evidencia fuera de zona');
      return null;
    }

    const evidence = await this.prisma.visitEvidence.create({
      data: {
        userId: user.sub,
        zoneId: detectedZoneId,
        imageUrl,

        capturedAt:
          capturedAt && !isNaN(new Date(capturedAt).getTime())
            ? new Date(capturedAt)
            : new Date(),
      },

      include: {
        zone: true,
      },
    });

    this.trackingGateway.server
      .to(`company_${user.companyId}`)
      .emit('evidence_uploaded', {
        userId: user.sub,

        createdAt: evidence.createdAt,

        imageUrl: evidence.imageUrl,

        zone: evidence.zone,
      });

    return evidence;
  }
  async getAll() {
    const user = RequestContext.getUser();

    return this.prisma.visitEvidence.findMany({
      where: {
        userId: {
          in: await this.prisma.user
            .findMany({
              where: { companyId: user.companyId },
              select: { id: true },
            })
            .then((users) => users.map((u) => u.id)),
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
