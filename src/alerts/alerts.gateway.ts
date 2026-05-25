import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class AlertsGateway {
  @WebSocketServer()
  server: Server;

  sendAlert(alert: any) {
    this.server.emit('alert', alert);
  }
}
