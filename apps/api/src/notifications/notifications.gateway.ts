import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtPayload } from '../common/types';

@WebSocketGateway({
  namespace: 'notifications',
  cors: { origin: true, credentials: true },
  transports: ['websocket', 'polling'],
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  private readonly connections = new Map<string, number>();

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const raw =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers.authorization as string | undefined);
      const token = raw?.startsWith('Bearer ') ? raw.slice(7) : raw;
      if (!token) throw new Error('Missing token');
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      });
      if (payload.tokenType !== 'access') throw new Error('Invalid token type');
      await client.join(`user:${payload.sub}`);
      client.data.userId = payload.sub;
      this.connections.set(payload.sub, (this.connections.get(payload.sub) ?? 0) + 1);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data?.userId as string | undefined;
    if (!userId) return;
    const remaining = (this.connections.get(userId) ?? 1) - 1;
    if (remaining <= 0) this.connections.delete(userId);
    else this.connections.set(userId, remaining);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    try {
      this.server?.to(`user:${userId}`).emit(event, payload);
    } catch (error) {
      this.logger.warn(`Socket emit failed: ${(error as Error).message}`);
    }
  }
}
