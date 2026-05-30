import { Inject, forwardRef, Injectable } from '@nestjs/common';
import { ZonesService } from '../zones/zones.service';
import { RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { TrackingGateway } from './tracking.gateway';
import { AlertType } from '@prisma/client';

const userCache = new Map<string, { name: string }>(); // TODO: mover a Redis/LRU cache enterprise

// FUNCIÓN ANTIFRAUDE
function getDistanceInMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
) {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function getLocalTime(timezone: string) {
  return new Date(
    new Date().toLocaleString('en-US', {
      timeZone: timezone,
    }),
  );
}

function isWithinWorkHours(current: Date, start: string, end: string) {
  const [startH, startM] = start.split(':').map(Number);
  const [endH, endM] = end.split(':').map(Number);

  const startDate = new Date(current);
  startDate.setHours(startH, startM, 0);

  const endDate = new Date(current);
  endDate.setHours(endH, endM, 0);

  return current >= startDate && current <= endDate;
}

@Injectable()
export class TrackingService {
  constructor(
    private zonesService: ZonesService,
    private prisma: PrismaService,

    @Inject(forwardRef(() => TrackingGateway))
    private trackingGateway: TrackingGateway,
  ) {
    // setInterval(() => {
    // this.checkOfflineUsers();
    // }, 30000);
  }

  async handleHeartbeat(user: any) {
    if (!user?.sub) return;

    const dbUser = await this.prisma.user.findFirst({
      where: {
        id: user.sub,
        companyId: user.companyId,
        isActive: true,
      },
    });

    if (!dbUser) return;

    const settings = await this.prisma.companySettings.findUnique({
      where: {
        companyId: user.companyId,
      },
    });

    const safeSettings = settings ?? {
  workStart: '00:00',
  workEnd: '23:59',
  timezone: 'America/Mexico_City',
};

    const now = getLocalTime(
  safeSettings.timezone || 'America/Mexico_City',
);

    console.log('SETTINGS HEARTBEAT:', settings);
console.log('LOCAL TIME:', now);

    const withinHours = isWithinWorkHours(
      now,
      safeSettings.workStart,
      safeSettings.workEnd,
    );

    if (!withinHours) {
      await this.prisma.deviceStatus.upsert({
        where: {
          userId: user.sub,
        },
        update: {
          isOnline: false,
        },
        create: {
          userId: user.sub,
          isOnline: false,
          lastHeartbeat: new Date(),
        },
      });

      this.trackingGateway.updateUserStatus(
        user.companyId,
        user.sub,
        'OFF_SHIFT',
      );

      this.trackingGateway.sendLocationUpdate(user.companyId, {
        userId: user.sub,
        lat: null,
        lng: null,
        status: 'OFF_SHIFT',
        isOnline: false,
      });

      return;
    }

    await this.prisma.deviceStatus.upsert({
      where: { userId: user.sub },
      update: {
        lastHeartbeat: new Date(),
        isOnline: true,
      },
      create: {
        userId: user.sub,
        lastHeartbeat: new Date(),
        isOnline: true,
      },
    });
  }

  /*

  async checkOfflineUsers() {
    const now = Date.now();

    const users = await this.prisma.deviceStatus.findMany({
      where: { isOnline: true },
      include: {
        user: true,
      },
    });
    for (const user of users) {
      const diff = now - new Date(user.lastHeartbeat).getTime();

      if (diff > 60000) {
        await this.prisma.deviceStatus.update({
          where: { userId: user.userId },
          data: { isOnline: false },
        });

        console.log('🔴 OFFLINE:', user.userId);

        this.trackingGateway.server
          .to(`company_${user.user.companyId}`)
          .emit('user_offline', {
            userId: user.userId,
          });

        continue;
      }

      if (diff > 20000) {
        console.log('🟡 INACTIVE:', user.userId);

        this.trackingGateway.server
          .to(`company_${user.user.companyId}`)
          .emit('user_status', {
            userId: user.userId,
            status: 'INACTIVE',
          });
      }
    }
  }

  */

  async handleLocationWithUser(lat: number, lng: number, user: any) {
    RequestContext.setUser(user);

    return this.handleLocation(lat, lng);
  }

  /**
   *  Procesa la ubicación del usuario
   *
   * Flujo:
   * 1. Obtiene usuario del contexto (JWT)
   * 2. Guarda ubicación (histórico)
   * 3. Actualiza heartbeat (online status)
   * 4. Ejecuta geofencing (zonas)
   */
  //  Validación básica (defensiva)

  async handleLocation(lat: number, lng: number) {
    try {
      const user = RequestContext.getUser();

      if (lat == null || lng == null) {
        return { message: 'Lat/Lng requeridos' };
      }

      if (lat < -90 || lat > 90) {
        return {
          message: 'Lat inválida',
        };
      }

      if (lng < -180 || lng > 180) {
        return {
          message: 'Lng inválida',
        };
      }

      if (!user?.sub || !user?.companyId) {
        return { message: 'Usuario inválido' };
      }

      const dbUser = await this.prisma.user.findFirst({
        where: {
          id: user.sub,
          companyId: user.companyId,
          isActive: true,
        },
      });

      if (!dbUser) {
        return {
          message: 'Usuario desactivado',
        };
      }

      const company = await this.prisma.company.findFirst({
        where: {
          id: user.companyId,
          isActive: true,
        },
      });

      if (!company) {
        return {
          message: 'Empresa suspendida',
        };
      }

      // 🔧 settings
      const settings = await this.prisma.companySettings.findUnique({
        where: {
          companyId: user.companyId,
        },
      });
      const safeSettings = settings ?? {
  maxSpeed: 80,
  maxIdleTime: 10,
  workStart: '00:00',
  workEnd: '23:59',
  timezone: 'America/Mexico_City',
};

const now = getLocalTime(
  safeSettings.timezone || 'America/Mexico_City',
);

      console.log('SETTINGS LOCATION:', settings);
console.log('LOCAL TIME:', now);

      const withinHours = isWithinWorkHours(
        now,
        safeSettings.workStart,
        safeSettings.workEnd,
      );

      //  última ubicación
      const lastLocation = await this.prisma.userLocation.findFirst({
        where: {
          userId: user.sub,
        },
        orderBy: {
          timestamp: 'desc',
        },
      });

      let alertType: any = null;
      let message = '';
      let status: 'NORMAL' | 'INACTIVE' | 'FRAUD' | 'OFF_SHIFT' = 'NORMAL';

      let distance = 0;
      let speed = 0;
      let timeDiff = 0;

      if (lastLocation) {
        distance = this.zonesService.calculateDistance(
          lastLocation.lat,
          lastLocation.lng,
          lat,
          lng,
        );

        timeDiff =
          (new Date().getTime() - new Date(lastLocation.timestamp).getTime()) /
          1000;

        if (timeDiff > 0) {
          speed = distance / timeDiff;
        }
      }

      // =====================
      //  ANTIFRAUDE DINÁMICO
      // =====================
      if (speed > 0) {
        const maxSpeedMs = safeSettings.maxSpeed / 3.6;

        if (speed > maxSpeedMs * 1.8) {
          alertType = 'FRAUD_EXTREME';
          message = 'Movimiento imposible detectado';
          status = 'FRAUD';
        } else if (speed > maxSpeedMs * 1.4) {
          alertType = 'FRAUD_HIGH';
          message = 'Velocidad muy alta';
          status = 'FRAUD';
        } else if (speed > maxSpeedMs) {
          alertType = 'FRAUD_MEDIUM';
          message = 'Velocidad sospechosa';
          status = 'FRAUD';
        }
      }

      let cachedUser = userCache.get(user.sub);

      if (!cachedUser) {
        const dbUser = await this.prisma.user.findFirst({
          where: { id: user.sub },
          select: { name: true },
        });

        cachedUser = {
          name: dbUser?.name || 'Sin nombre',
        };

        userCache.set(user.sub, cachedUser);
      }

      if (!withinHours) {
        console.log('⏰ Usuario fuera de horario');

        await this.prisma.deviceStatus.upsert({
          where: {
            userId: user.sub,
          },
          update: {
            isOnline: false,
          },
          create: {
            userId: user.sub,
            isOnline: false,
            lastHeartbeat: new Date(),
          },
        });

        this.trackingGateway.updateUserStatus(
          user.companyId,
          user.sub,
          'OFF_SHIFT',
        );

        this.trackingGateway.sendLocationUpdate(user.companyId, {
          userId: user.sub,
          name: cachedUser.name,
          lat: null,
          lng: null,
          status: 'OFF_SHIFT',
          isOnline: false,
        });

        return {
          message: 'Fuera de horario laboral',
        };
      }

      // =====================
      //  INACTIVIDAD INTELIGENTE
      // =====================

      if (lastLocation) {
        const isMoving = distance > 10;

        const idleTime =
          (new Date().getTime() - new Date(lastLocation.timestamp).getTime()) /
          1000 /
          60;

        if (!isMoving && withinHours) {
          if (idleTime > safeSettings.maxIdleTime) {
            const existing = await this.prisma.alert.findFirst({
              where: {
                userId: user.sub,
                type: 'INACTIVE',
                createdAt: {
                  gte: new Date(Date.now() - 5 * 60 * 1000),
                },
              },
            });

            if (!existing) {
              await this.prisma.alert.create({
                data: {
                  userId: user.sub,
                  type: 'INACTIVE',
                  message: `Sin movimiento por ${Math.floor(idleTime)} minutos`,
                },
              });
            }

            if (status !== 'FRAUD') {
              status = 'INACTIVE';
            }
          }
        }
      }

      // =====================
      //  CREAR ALERTA FRAUDE
      // =====================
      if (alertType) {
        const existingAlert = await this.prisma.alert.findFirst({
          where: {
            userId: user.sub,
            type: alertType,
            createdAt: {
              gte: new Date(Date.now() - 60 * 1000),
            },
          },
        });

        if (!existingAlert) {
          await this.prisma.alert.create({
            data: {
              userId: user.sub,
              type: alertType,
              message,
            },
          });

          this.trackingGateway.server
            .to(`company_${user.companyId}`)
            .emit('alert_created', {
              userId: user.sub,
              type: alertType,
              message,
              createdAt: new Date(),
            });

          await this.trackingGateway.emitIncident(
            user.companyId,
            user.sub,
            alertType,
            message,
          );

          console.log('🚨 FRAUD INCIDENT EMITTED');
        }
      }

      // =====================
      //  GUARDAR UBICACIÓN
      // =====================
      await this.prisma.userLocation.create({
        data: {
          lat,
          lng,
          timestamp: new Date(),

          user: {
            connect: {
              id: user.sub,
            },
          },

          companyId: user.companyId,
        },
      });

      //  HEARTBEAT
      await this.prisma.deviceStatus.upsert({
        where: {
          userId: user.sub,
        },
        update: {
          lastHeartbeat: new Date(),
          isOnline: true,
        },
        create: {
          userId: user.sub,
          lastHeartbeat: new Date(),
          isOnline: true,
        },
      });

      if (alertType && alertType.startsWith('FRAUD')) {
        status = 'FRAUD';
      }

      //  GEOFENCING
      const results = await this.zonesService.checkPointInZones(lat, lng);

      const assignedResults = results.filter((z) =>
        z.users?.some((u) => u.id === user.sub),
      );

      // =====================
      //  EVENTOS ENTER / EXIT
      // =====================
      const currentZones = new Set<string>(
        assignedResults
          .filter((z) => z.isInside)
          .map((z) => z.zoneId as string),
      );
      const lastEvents = await this.prisma.zoneEvent.findMany({
        where: {
          userId: user.sub,
        },
        orderBy: {
          createdAt: 'desc',
        },
take: 20,
      });

      const previousZones = new Set<string>();

      for (const event of lastEvents.reverse()) {
        if (event.type === 'ENTER') {
          previousZones.add(event.zoneId);
        }

        if (event.type === 'EXIT') {
          previousZones.delete(event.zoneId);
        }
      }

      // ENTER
      for (const zoneId of currentZones as Set<string>) {
        if (!previousZones.has(zoneId)) {
          try {
            const saved = await this.prisma.zoneEvent.create({
              data: {
                userId: user.sub,
                zoneId,
                type: 'ENTER',
              },
            });
          } catch (err) {
            console.log('❌ ERROR SAVING ENTER:', err);
          }

          this.trackingGateway.server.to(user.sub).emit('zone_reminder', {
            zoneId,
            message: 'Llegaste a zona asignada. Puedes enviar evidencia.',
          });

          console.log(
            '📡 SOCKETS:',
            this.trackingGateway.server.sockets.adapter.rooms,
          );

          this.trackingGateway.server
            .to(`company_${user.companyId}`)
            .emit('zone_event', {
              type: 'ENTER',
              userId: user.sub,
              zoneId,
              createdAt: new Date(),
            });
        }
      }

      // EXIT
      for (const zoneId of previousZones) {
        if (!currentZones.has(zoneId)) {
          console.log('🔴 EXIT:', zoneId);

          try {
            const saved = await this.prisma.zoneEvent.create({
              data: {
                userId: user.sub,
                zoneId,
                type: 'EXIT',
              },
            });
          } catch (err) {
            console.log('❌ ERROR SAVING EXIT:', err);
          }

          // buscar evidencia reciente
          const recentEvidence = await this.prisma.visitEvidence.findFirst({
            where: {
              userId: user.sub,
              zoneId,
              createdAt: {
                gte: new Date(Date.now() - 1000 * 60 * 15),
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          });

          if (!recentEvidence) {
            console.log('🚨 EXIT WITHOUT EVIDENCE');

            await this.prisma.alert.create({
              data: {
                userId: user.sub,
                type: AlertType.FRAUD_HIGH,
                message: 'Salida de zona sin evidencia',
              },
            });

            this.trackingGateway.server
              .to(`company_${user.companyId}`)
              .emit('fraud_detected', {
                userId: user.sub,
                zoneId,
                type: 'EXIT_WITHOUT_EVIDENCE',
                createdAt: new Date(),
              });
          }

          this.trackingGateway.server
            .to(`company_${user.companyId}`)
            .emit('zone_event', {
              type: 'EXIT',
              userId: user.sub,
              zoneId,
              createdAt: new Date(),
            });
        }
      }

      this.trackingGateway.refreshUserPresence(user.companyId, user.sub, {
        lat,
        lng,
      });

      // guardar estado actual

      this.trackingGateway.updateUserStatus(user.companyId, user.sub, status);

      //  EMIT
      this.trackingGateway.sendLocationUpdate(user.companyId, {
        userId: user.sub,
        name: cachedUser.name,
        lat,
        lng,
        status,
      });

      return {
        message: 'Location processed',
        zones: results,
      };
    } catch (error) {
      console.error('❌ handleLocation error:', error);

      throw error;
    }
  }

  /**
   *  Obtiene última ubicación por usuario (para mapa en vivo)
   */
  async getLatestLocations() {
    const user = RequestContext.getUser();

    //  Multi-tenant: solo su empresa
    const companyId = user.companyId;

    //  1. obtener último timestamp por usuario
    const latest = await this.prisma.userLocation.groupBy({
      by: ['userId'],
      where: {
        companyId,
      },
      _max: {
        timestamp: true,
      },
    });

    //  2. obtener los registros completos
    const locations = await Promise.all(
      latest.map((item) =>
        this.prisma.userLocation.findFirst({
          where: {
            userId: item.userId,
            timestamp: item._max.timestamp!,
          },
        }),
      ),
    );

    return locations;
  }

  async getUserTimeline(userId: string) {
    const currentUser = RequestContext.getUser();

    const targetUser = await this.prisma.user.findFirst({
      where: {
        id: userId,
        companyId: currentUser.companyId,
      },
    });

    if (!targetUser) {
      throw new Error('Usuario no encontrado');
    }
    const locations = await this.prisma.userLocation.findMany({
      where: { userId },
      orderBy: {
        timestamp: 'desc',
      },
      take: 100,
    });

    const alerts = await this.prisma.alert.findMany({
      where: { userId },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
    });

    const zoneEvents = await this.prisma.zoneEvent.findMany({
      where: { userId },
      include: {
        zone: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
    });

    const evidences = await this.prisma.visitEvidence.findMany({
      where: { userId },
      include: {
        zone: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
    });

    const formattedAlerts = alerts.map((alert) => ({
      type: alert.type,
      timestamp: alert.createdAt,
      message: alert.message,
    }));

    const formattedZoneEvents = zoneEvents.map((event) => ({
      type: event.type,
      timestamp: event.createdAt,
      message:
        event.type === 'ENTER'
          ? `Entró a ${event.zone?.name || 'zona'}`
          : `Salió de ${event.zone?.name || 'zona'}`,
      zone: event.zone,
    }));

    const formattedEvidences = evidences.map((evidence) => ({
      type: 'EVIDENCE',
      timestamp: evidence.createdAt,
      message: 'Evidencia subida',
      imageUrl: evidence.imageUrl,
      zone: evidence.zone,
    }));

    const timeline = [
      ...formattedAlerts,
      ...formattedZoneEvents,
      ...formattedEvidences,
    ].sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return timeline;
  }
 async createIncident(data: {
  companyId: string;
  userId: string;
  type: string;
  severity: string;
  message: string;
}) {
  try {

    console.log('INCIDENT DATA:', data);

    const user = await this.prisma.user.findUnique({
      where: {
        id: data.userId,
      },
    });

    console.log('INCIDENT DB USER:', user);

    return await this.prisma.incident.create({
      data: {
        companyId: data.companyId,
        type: data.type,
        severity: data.severity,
        message: data.message,

        user: {
          connect: {
            id: data.userId,
          },
        },
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

  } catch (err) {
    console.log('INCIDENT CREATE ERROR:', err);
    throw err;
  }
}
}
