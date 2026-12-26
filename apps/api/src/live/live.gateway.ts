import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { type OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { TokensService } from '../auth/tokens.service.js';
import type { SeatStatus } from '../generated/prisma/client.js';
import { ChangeListener, type LibraryChange } from './change-listener.js';

const BATCH_MS = 200;

/**
 * Tells browsers what changed. Seat statuses are public. Everything else is only a hint to
 * load the data again, through endpoints that check roles.
 *
 * - `seats`    [id, status][]  to screens: displays, kiosks and the staff panel
 * - `queue`    (no data)       to screens: the waitlist or the calls changed
 * - `sessions` (no data)       to staff
 * - `me`       (no data)       to one student: their session or place changed
 * - `refresh`  (no data)       to everyone: updates may have been missed, load everything again
 *
 * Thousands of students can have the app open, so their phones get only what is about them.
 */
@WebSocketGateway()
export class LiveGateway implements OnGatewayConnection, OnApplicationBootstrap, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Server;

  private readonly seats = new Map<number, SeatStatus>();
  private readonly students = new Set<string>();
  private queueChanged = false;
  private sessionsChanged = false;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly tokens: TokensService,
    private readonly listener: ChangeListener,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.listener.start({
      onChange: (change) => this.collect(change),
      onGap: () => this.server.emit('refresh'),
    });
  }

  onModuleDestroy(): void {
    clearTimeout(this.timer);
  }

  /** Displays and kiosks connect without a token and get only the public events. */
  async handleConnection(socket: Socket): Promise<void> {
    const user = await this.tokens.read(socket.handshake.auth.token as string | undefined);
    if (user?.role === 'student') await socket.join(`student:${user.id}`);
    else await socket.join(user ? ['screens', 'staff'] : ['screens']);
    socket.emit('ready');
  }

  /** A rush of taps becomes a few messages a second instead of hundreds. */
  private collect(change: LibraryChange): void {
    if (change.kind === 'seat') {
      this.seats.set(change.id, change.status);
    } else {
      this.students.add(change.studentId);
      if (change.kind === 'session') this.sessionsChanged = true;
      else this.queueChanged = true;
    }
    this.timer ??= setTimeout(() => this.flush(), BATCH_MS);
  }

  private flush(): void {
    this.timer = undefined;
    if (this.seats.size > 0) this.server.to('screens').emit('seats', [...this.seats]);
    if (this.queueChanged) this.server.to('screens').emit('queue');
    if (this.sessionsChanged) this.server.to('staff').emit('sessions');
    for (const id of this.students) this.server.to(`student:${id}`).emit('me');
    this.seats.clear();
    this.students.clear();
    this.queueChanged = this.sessionsChanged = false;
  }
}
