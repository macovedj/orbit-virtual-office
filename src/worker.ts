import { signal, type Avatar, type ChatMessage } from './model';

type Scope = 'room' | 'nearby';

type Reaction = { emoji: string; time: number };

type ClientAttachment = {
  sessionId: string;
  avatar?: Avatar;
};

type ClientSession = {
  sessionId: string;
  avatar?: Avatar;
};

type IceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

type IncomingEvent =
  | { type: 'hello'; avatar: unknown }
  | { type: 'avatar'; avatar: unknown }
  | { type: 'chat'; text: unknown; scope: unknown }
  | { type: 'react'; emoji: unknown }
  | { type: 'signal'; target: unknown; data: unknown }
  | { type: 'ping' };

export interface Env {
  OFFICE_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  CF_TURN_KEY_ID?: string;
  CF_TURN_API_TOKEN?: string;
}

const DEFAULT_STUN: IceServer[] = [
  {
    urls: [
      'stun:stun.cloudflare.com:3478',
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
    ],
  },
];

function json(data: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(init?.headers ?? {}),
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asSafeString(value: unknown, max = 120): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function isFloor(value: unknown): value is Avatar['floor'] {
  return value === 'office' || value === 'rooftop' || value === 'hall';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateAvatar(value: unknown): Avatar | null {
  if (!isRecord(value)) return null;

  const id = asSafeString(value.id, 64);
  const name = asSafeString(value.name, 80);
  const role = asSafeString(value.role, 80);
  const color = asSafeString(value.color, 40);
  const emoji = asSafeString(value.emoji, 24);
  const status = asSafeString(value.status, 120);

  if (!id || !name || !role || !color || !emoji || !status) return null;
  if (!isFiniteNumber(value.x) || !isFiniteNumber(value.y)) return null;
  if (!isFloor(value.floor)) return null;
  if (typeof value.mic !== 'boolean') return null;
  if (typeof value.camera !== 'boolean') return null;
  if (typeof value.sharing !== 'boolean') return null;

  const avatar: Avatar = {
    id,
    name,
    role,
    color,
    emoji,
    status,
    x: value.x,
    y: value.y,
    floor: value.floor,
    mic: value.mic,
    camera: value.camera,
    sharing: value.sharing,
  };

  if (typeof value.demo === 'boolean') {
    avatar.demo = value.demo;
  }

  return avatar;
}

async function getRtcConfig(env: Env): Promise<{ iceServers: IceServer[]; hasTurn: boolean }> {
  const keyId = env.CF_TURN_KEY_ID?.trim();
  const apiToken = env.CF_TURN_API_TOKEN?.trim();
  if (!keyId || !apiToken) {
    return { iceServers: DEFAULT_STUN, hasTurn: false };
  }

  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: 3600 }),
      }
    );

    if (!res.ok) {
      return { iceServers: DEFAULT_STUN, hasTurn: false };
    }

    const data = (await res.json()) as { iceServers?: IceServer | IceServer[] };
    const rawExtra = data.iceServers
      ? Array.isArray(data.iceServers)
        ? data.iceServers
        : [data.iceServers]
      : [];

    const extra: IceServer[] = [];
    for (const server of rawExtra) {
      if (!server || typeof server !== 'object') continue;
      const rawUrls = Array.isArray(server.urls) ? server.urls : [server.urls];
      const filteredUrls = rawUrls.filter(
        (u): u is string => typeof u === 'string' && !/:53(?:$|\?)/i.test(u),
      );
      if (filteredUrls.length === 0) continue;
      extra.push({ ...server, urls: filteredUrls });
    }

    const hasTurn = extra.some((server) => {
      const list = Array.isArray(server.urls) ? server.urls : [server.urls];
      return list.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
    });

    if (!hasTurn) {
      return { iceServers: DEFAULT_STUN, hasTurn: false };
    }

    return {
      iceServers: [...DEFAULT_STUN, ...extra],
      hasTurn: true,
    };
  } catch {
    return { iceServers: DEFAULT_STUN, hasTurn: false };
  }
}

export class OfficeRoom {
  private readonly sessions = new Map<WebSocket, ClientSession>();
  private readonly peersById = new Map<string, WebSocket>();
  private readonly reactions: Record<string, Reaction> = {};
  private readonly messages: ChatMessage[] = [];

  constructor(private readonly state: DurableObjectState, private readonly env: Env) {
    for (const ws of this.state.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as ClientAttachment | null;
      const session: ClientSession = {
        sessionId: attachment?.sessionId ?? crypto.randomUUID(),
        avatar: attachment?.avatar,
      };
      this.sessions.set(ws, session);
      if (session.avatar) {
        this.peersById.set(session.avatar.id, ws);
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.endsWith('/health')) {
      return json({
        ok: true,
        roomPeers: this.peersById.size,
        sockets: this.sessions.size,
        time: Date.now(),
      });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected websocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    const session: ClientSession = { sessionId: crypto.randomUUID() };
    this.sessions.set(server, session);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ sessionId: session.sessionId } satisfies ClientAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let event: IncomingEvent;

    try {
      event = JSON.parse(text) as IncomingEvent;
    } catch {
      this.send(ws, { type: 'error', error: 'invalid_json' });
      return;
    }

    if (!isRecord(event) || typeof event.type !== 'string') {
      this.send(ws, { type: 'error', error: 'invalid_event' });
      return;
    }

    switch (event.type) {
      case 'hello': {
        const avatar = validateAvatar(event.avatar);
        if (!avatar) {
          this.send(ws, { type: 'error', error: 'invalid_avatar' });
          return;
        }
        this.upsertAvatar(ws, avatar);
        return;
      }

      case 'avatar': {
        const avatar = validateAvatar(event.avatar);
        if (!avatar) {
          this.send(ws, { type: 'error', error: 'invalid_avatar' });
          return;
        }
        this.updateAvatar(ws, avatar);
        return;
      }

      case 'chat': {
        this.handleChat(ws, event.text, event.scope);
        return;
      }

      case 'react': {
        this.handleReact(ws, event.emoji);
        return;
      }

      case 'signal': {
        this.handleSignal(ws, event.target, event.data);
        return;
      }

      case 'ping': {
        this.send(ws, { type: 'pong', time: Date.now() });
        return;
      }

      default: {
        this.send(ws, { type: 'error', error: 'unknown_event' });
      }
    }
  }

  webSocketClose(ws: WebSocket): void {
    this.dropSession(ws);
    if (ws.readyState === WebSocket.CLOSING) ws.close(1000, 'Closed');
  }

  webSocketError(ws: WebSocket): void {
    this.dropSession(ws);
  }

  private currentPeers(): Avatar[] {
    const peers: Avatar[] = [];
    for (const session of this.sessions.values()) {
      if (session.avatar) peers.push(session.avatar);
    }
    return peers;
  }

  private upsertAvatar(ws: WebSocket, avatar: Avatar): void {
    const session = this.sessions.get(ws);
    if (!session) return;

    if (session.avatar && session.avatar.id !== avatar.id) {
      this.peersById.delete(session.avatar.id);
    }

    const existingWs = this.peersById.get(avatar.id);
    if (existingWs && existingWs !== ws) {
      existingWs.close(4001, 'duplicate_session');
      this.dropSession(existingWs);
    }

    const wasKnown = !!session.avatar;
    session.avatar = avatar;
    this.peersById.set(avatar.id, ws);
    ws.serializeAttachment({ sessionId: session.sessionId, avatar } satisfies ClientAttachment);

    this.send(ws, {
      type: 'snapshot',
      peers: this.currentPeers(),
      messages: this.messages,
      reactions: this.reactions,
    });

    this.broadcast(
      ws,
      wasKnown ? { type: 'peer_updated', avatar } : { type: 'peer_joined', avatar }
    );
  }

  private updateAvatar(ws: WebSocket, avatar: Avatar): void {
    const session = this.sessions.get(ws);
    if (!session?.avatar) {
      this.send(ws, { type: 'error', error: 'hello_required' });
      return;
    }

    if (session.avatar.id !== avatar.id) {
      this.send(ws, { type: 'error', error: 'avatar_id_mismatch' });
      return;
    }

    session.avatar = avatar;
    ws.serializeAttachment({ sessionId: session.sessionId, avatar } satisfies ClientAttachment);
    this.broadcast(ws, { type: 'peer_updated', avatar });
  }

  private handleChat(ws: WebSocket, text: unknown, scope: unknown): void {
    const session = this.sessions.get(ws);
    if (!session?.avatar) {
      this.send(ws, { type: 'error', error: 'hello_required' });
      return;
    }

    const body = asSafeString(text, 500);
    if (!body) {
      this.send(ws, { type: 'error', error: 'invalid_chat' });
      return;
    }

    if (scope !== 'room' && scope !== 'nearby') {
      this.send(ws, { type: 'error', error: 'invalid_scope' });
      return;
    }

    const from = session.avatar;
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      sender: from.id,
      name: from.name,
      text: body,
      scope,
      floor: from.floor,
      time: Date.now(),
    };

    if (scope === 'room') {
      this.messages.push(message);
      if (this.messages.length > 100) this.messages.shift();
      this.broadcast(null, { type: 'chat', message });
      return;
    }

    this.send(ws, { type: 'chat', message });
    for (const [targetWs, targetSession] of Array.from(this.sessions.entries())) {
      if (targetWs === ws || !targetSession.avatar) continue;
      const strength = signal(from, targetSession.avatar);
      if (strength > 0) {
        this.send(targetWs, { type: 'chat', message });
      }
    }
  }

  private handleReact(ws: WebSocket, emoji: unknown): void {
    const session = this.sessions.get(ws);
    if (!session?.avatar) {
      this.send(ws, { type: 'error', error: 'hello_required' });
      return;
    }

    const value = asSafeString(emoji, 32);
    if (!value) {
      this.send(ws, { type: 'error', error: 'invalid_emoji' });
      return;
    }

    const reaction: Reaction = { emoji: value, time: Date.now() };
    this.reactions[session.avatar.id] = reaction;
    this.broadcast(null, { type: 'reaction', id: session.avatar.id, ...reaction });
  }

  private handleSignal(ws: WebSocket, target: unknown, data: unknown): void {
    const session = this.sessions.get(ws);
    if (!session?.avatar) {
      this.send(ws, { type: 'error', error: 'hello_required' });
      return;
    }

    const targetId = asSafeString(target, 64);
    if (!targetId) {
      this.send(ws, { type: 'error', error: 'invalid_target' });
      return;
    }

    const targetWs = this.peersById.get(targetId);
    if (!targetWs) return;

    this.send(targetWs, {
      type: 'signal',
      from: session.avatar.id,
      data,
    });
  }

  private dropSession(ws: WebSocket): void {
    const session = this.sessions.get(ws);
    if (!session) return;
    this.sessions.delete(ws);

    if (session.avatar) {
      this.peersById.delete(session.avatar.id);
      delete this.reactions[session.avatar.id];
      this.broadcast(ws, { type: 'peer_left', id: session.avatar.id });
    }
  }

  private send(ws: WebSocket, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      this.dropSession(ws);
    }
  }

  private broadcast(exclude: WebSocket | null, payload: unknown): void {
    for (const ws of Array.from(this.sessions.keys())) {
      if (exclude && ws === exclude) continue;
      this.send(ws, payload);
    }
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return json({ ok: true, service: 'orbit-office' });
    }

    if (request.method === 'GET' && url.pathname === '/rtc-config') {
      return json(await getRtcConfig(env), {
        headers: { 'cache-control': 'no-store' },
      });
    }

    const match = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,64})\/(ws|health)$/);
    if (!match) {
      return env.ASSETS.fetch(request);
    }

    const room = match[1];
    const endpoint = match[2];

    if (!room || room.length > 80) {
      return json({ ok: false, error: 'invalid_room' }, { status: 400 });
    }

    const id = env.OFFICE_ROOM.idFromName(room);
    const stub = env.OFFICE_ROOM.get(id);

    if (endpoint === 'health') {
      return stub.fetch(new Request('https://room.internal/health', { method: 'GET' }));
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected websocket upgrade', { status: 426 });
    }

    return stub.fetch(request);
  },
} satisfies ExportedHandler<Env>;
