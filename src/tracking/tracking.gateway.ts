import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { TrackingService } from './tracking.service';
import { Inject, forwardRef } from '@nestjs/common';

const getIncidentSeverity = (type: string) => {
  switch (type) {
    case 'FRAUD_EXTREME':
      return 'CRITICAL';

    case 'FRAUD_HIGH':
      return 'HIGH';

    case 'GPS_DISABLED':
      return 'HIGH';

    case 'PERMISSIONS_REVOKED':
      return 'HIGH';

    case 'OFFLINE':
      return 'MEDIUM';

    case 'INACTIVE':
      return 'LOW';

    default:
      return 'MEDIUM';
  }
};

const getUserStatus = (lastSeenAt: number) => {
  const diff = Date.now() - lastSeenAt;

  if (diff < 180000) return 'ONLINE'; // 3 min

  if (diff < 600000) return 'INACTIVE'; // 10 min

  return 'OFFLINE';
};

const activeUsers = new Map<string, Map<string, any>>();

const recentIncidents = new Map<string, number>();

interface SocketUser {
  sub: string;
  companyId: string;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class TrackingGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    private jwtService: JwtService,

    @Inject(forwardRef(() => TrackingService))
    private trackingService: TrackingService,
  ) {}

  public async emitIncident(
    companyId: string,
    userId: string,
    type: string,
    message: string,
  ) {

     console.log('EMIT INCIDENT:', {
    companyId,
    userId,
    type,
    message,
  });
    const severity = getIncidentSeverity(type);


    const incident = await this.trackingService.createIncident({
      companyId,
      userId,
      type,
      severity,
      message,
    });

    this.server.to(`company_${companyId}`).emit('incident_created', incident);
  }

  afterInit() {
    console.log('🧠 Gateway inicializado');

    setInterval(() => {
      if (!this.server) return;

      activeUsers.forEach((companyUsers, companyId) => {
        companyUsers.forEach(async (user, userId) => {
          const status = getUserStatus(user.lastSeenAt);
          const health = user.deviceHealth;

          const effectiveStatus =
            user.status === 'FRAUD'
              ? 'FRAUD'
              : user.status === 'OFF_SHIFT'
                ? 'OFF_SHIFT'
                : status;

          if (user.status !== 'OFF_SHIFT' && effectiveStatus !== user.status) {
            user.status = effectiveStatus;

            this.server.to(`company_${companyId}`).emit('user_status', {
              userId,
              status: effectiveStatus,
            });

            if (effectiveStatus === 'OFFLINE') {
              this.server.to(`company_${companyId}`).emit('user_offline', {
                userId,
              });

              await this.emitIncident(
                companyId,
                userId,
                'OFFLINE',
                'Usuario sin conexión',
              );
            }
          }

          if (health && !health.gpsEnabled) {
            const incidentKey = `${userId}_GPS_DISABLED`;

            const lastIncident = recentIncidents.get(incidentKey);

            if (!lastIncident || Date.now() - lastIncident > 5 * 60 * 1000) {
              recentIncidents.set(incidentKey, Date.now());

              await this.emitIncident(
                companyId,
                userId,
                'GPS_DISABLED',
                'GPS desactivado',
              );
            }
          }

          if (
            health &&
            (!health.foregroundPermission || !health.backgroundPermission)
          ) {
            const incidentKey = `${userId}_PERMISSIONS_REVOKED`;

            const lastIncident = recentIncidents.get(incidentKey);

            if (!lastIncident || Date.now() - lastIncident > 5 * 60 * 1000) {
              recentIncidents.set(incidentKey, Date.now());

              await this.emitIncident(
                companyId,
                userId,
                'PERMISSIONS_REVOKED',
                'Permisos de ubicación removidos',
              );
            }
          }
        });
      });
    }, 10000);
  }

  /**
   * JOIN COMPANY
   */
  @SubscribeMessage('join_company')
  handleJoinCompany(
    @MessageBody() data: { companyId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const user = client.data.user as SocketUser;

    if (!user || user.companyId !== data.companyId) {
      console.log('❌ Intento de acceso inválido');
      return;
    }

    const room = `company_${data.companyId}`;
    client.join(room);

    const companyUsers = activeUsers.get(data.companyId);

    if (companyUsers) {
      const usersArray = Array.from(companyUsers.values()).map((user) => ({
        ...user,
        status: getUserStatus(user.lastSeenAt),
      }));

      client.emit('users_snapshot', usersArray);
    }
  }

  /**
   * SEND LOCATION
   */
  @SubscribeMessage('send_location')
  async handleIncomingLocation(
    @MessageBody() data: { lat: number; lng: number },
    @ConnectedSocket() client: Socket,
  ) {
    const user = client.data.user as SocketUser;

    if (!user) {
      console.log('❌ Usuario no autenticado');
      return;
    }

    const { sub: userId, companyId } = user;

    const companyUsers = activeUsers.get(companyId);

    if (companyUsers) {
      const existing = companyUsers.get(userId) || {};

      const updatedUser = {
        ...existing,
        userId,
        lat: data.lat,
        lng: data.lng,
        lastSeenAt: Date.now(),
      };

      updatedUser.status =
        existing.status === 'FRAUD'
          ? 'FRAUD'
          : getUserStatus(updatedUser.lastSeenAt);

      companyUsers.set(userId, updatedUser);
    }

    await this.trackingService.handleLocationWithUser(data.lat, data.lng, user);
  }

  @SubscribeMessage('device_health')
  handleDeviceHealth(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket,
  ) {
    const user = client.data.user as SocketUser;

    if (!user) return;

    const { sub: userId, companyId } = user;

    const companyUsers = activeUsers.get(companyId);

    if (!companyUsers) return;

    const existing = companyUsers.get(userId);

    if (!existing) return;

    const updated = {
      ...existing,

      deviceHealth: {
        ...data,

        updatedAt: Date.now(),
      },
    };

    companyUsers.set(userId, updated);

    this.server.to(`company_${companyId}`).emit('device_health_update', {
      userId,
      deviceHealth: updated.deviceHealth,
    });
  }

  sendLocationUpdate(companyId: string, data: any) {
    this.server.to(`company_${companyId}`).emit('location_update_v2', data);
  }

  updateUserStatus(companyId: string, userId: string, status: string) {
    const companyUsers = activeUsers.get(companyId);

    if (!companyUsers) return;

    const existing = companyUsers.get(userId);

    if (!existing) return;

    companyUsers.set(userId, {
      ...existing,
      status,
    });
  }

  refreshUserPresence(
    companyId: string,
    userId: string,
    location?: {
      lat?: number;
      lng?: number;
    },
  ) {
    const companyUsers = activeUsers.get(companyId);

    if (!companyUsers) return;

    const existing = companyUsers.get(userId);

    if (!existing) return;

    //  NO REVIVIR usuarios fuera de turno
    if (existing.status === 'OFF_SHIFT') {
      return;
    }

    companyUsers.set(userId, {
      ...existing,

      ...(location || {}),

      lastSeenAt: Date.now(),

      isOnline: true,

      status: existing.status === 'FRAUD' ? 'FRAUD' : 'ONLINE',
    });

    this.server.to(`company_${companyId}`).emit('user_status', {
      userId,

      status: existing.status === 'FRAUD' ? 'FRAUD' : 'ONLINE',
    });
  }

  handleConnection(client: Socket) {
    console.log(' NUEVA CONEXIÓN SOCKET');
    try {
      const token = client.handshake.auth?.token;

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);

      client.data.user = payload;

      const { sub: userId, companyId } = payload;

      client.join(`company_${companyId}`);

      if (!activeUsers.has(companyId)) {
        activeUsers.set(companyId, new Map());
      }

      const companyUsers = activeUsers.get(companyId)!;

      const existing = companyUsers.get(userId);

      companyUsers.set(userId, {
        ...existing,

        userId,

        socketId: client.id,

        isOnline: true,

        lastSeenAt: Date.now(),

        status: existing?.status === 'FRAUD' ? 'FRAUD' : 'ONLINE',
      });

      this.server.to(`company_${companyId}`).emit('user_online', {
        userId,
      });
    } catch (err) {
      console.log('❌ SOCKET AUTH FAIL:', err.message);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const user = client.data.user;

    if (!user) return;

    const { sub: userId, companyId } = user;

    const companyUsers = activeUsers.get(companyId);

    if (companyUsers) {
      const existing = companyUsers.get(userId);

      if (existing?.socketId === client.id) {
        companyUsers.set(userId, {
          ...existing,

          isOnline: false,

          status: 'INACTIVE',

          lastSeenAt: Date.now(),
        });

        // this.server.to(`company_${companyId}`).emit('user_offline', {
        //   userId,
        // });
      }
    }
  }
}
