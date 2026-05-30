import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateZoneDto } from './dto/create-zone.dto';
import { RequestContext } from '../common/request-context';
import { UpdateZoneDto } from './dto/update-zone.dto';
import { AlertsGateway } from 'src/alerts/alerts.gateway';

@Injectable()
export class ZonesService {
  constructor(
    private prisma: PrismaService,
    private alertsGateway: AlertsGateway,
  ) {}

  async create(createZoneDto: CreateZoneDto) {
    const user = RequestContext.getUser();

    return this.prisma.zone.create({
      data: {
        ...createZoneDto,
        companyId: user.companyId,
      },
    });
  }
  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  public calculateDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const R = 6371000; // radio de la tierra en metros

    const dLat = this.toRadians(lat2 - lat1);
    const dLng = this.toRadians(lng2 - lng1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // distancia en metros
  }
  async findAll() {
    const user = RequestContext.getUser();

    console.log('ZONE USER:', user);

    return this.prisma.zone.findMany({
      where: {
        companyId: user.companyId,
        isActive: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        users: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }
  async update(id: string, data: any) {
    const user = RequestContext.getUser();

    const zone = await this.prisma.zone.findFirst({
      where: {
        id,
        companyId: user.companyId,
        isActive: true,
      },
    });

    if (!zone) {
      throw new Error('Zona no encontrada');
    }

    if (data.users?.length) {
      const validUsers = await this.prisma.user.findMany({
        where: {
          id: {
            in: data.users.map((u) => u.id),
          },

          companyId: user.companyId,
          isActive: true,
        },
      });

      data.users = validUsers;
    }

    return this.prisma.zone.update({
      where: { id },
      data: {
        name: data.name,
        centerLat: data.centerLat,
        centerLng: data.centerLng,
        radius: data.radius,

        users: data.users
          ? {
              set: data.users.map((u) => ({
                id: u.id,
              })),
            }
          : undefined,
      },
      include: {
        users: true,
      },
    });
  }
  async remove(id: string) {
    const user = RequestContext.getUser();

    const zone = await this.prisma.zone.findFirst({
      where: {
        id,
        companyId: user.companyId,
        isActive: true,
      },
    });

    if (!zone) {
      throw new Error('Zona no encontrada');
    }

    return this.prisma.zone.update({
      where: {
        id,
      },
      data: {
        isActive: false,
      },
    });
  }
  async checkPointInZones(lat: number, lng: number) {
    const user = RequestContext.getUser();

    const zones = await this.prisma.zone.findMany({
      where: {
        companyId: user.companyId,
        isActive: true,
      },
      include: {
        users: true,
      },
    });
    const results = zones.map((zone) => {
      const distance = this.calculateDistance(
        zone.centerLat,
        zone.centerLng,
        lat,
        lng,
      );

      const isInside = distance <= zone.radius;

      return {
        zoneId: zone.id,
        zoneName: zone.name,
        distance,
        radius: zone.radius,
        isInside,
        users: zone.users,
      };
    });

    return results;
  }
}
