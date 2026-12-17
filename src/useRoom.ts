import { useCallback, useEffect, useRef, useState } from 'react';
import type { Avatar, ChatMessage } from './model';

type Mode = 'preview' | 'connecting' | 'live';

type Scope = 'room' | 'nearby';
type Reaction = { emoji: string; time: number };

type RoomState = {
  mode: Mode;
  peers: Avatar[];
  messages: ChatMessage[];
  reactions: Record<string, Reaction>;
  chat: (text: string, scope: Scope) => void;
  react: (emoji: string) => void;
  sendSignal: (target: string, data: unknown) => void;
  subscribeSignal: (listener: (from: string, data: unknown) => void) => () => void;
};

type IncomingEvent =
  | { type: 'snapshot'; peers: Avatar[]; messages: ChatMessage[]; reactions: Record<string, Reaction> }
  | { type: 'peer_joined'; avatar: Avatar }
  | { type: 'peer_updated'; avatar: Avatar }
  | { type: 'peer_left'; id: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'reaction'; id: string; emoji: string; time: number }
  | { type: 'signal'; from: string; data: unknown }
  | { type: 'pong'; time: number }
  | { type: 'error'; error: string };

function wsEndpoint(room: string): string {
  const envBase = (import.meta as { env?: Record<string, string> }).env?.VITE_ROOM_ENDPOINT;
  const base = envBase && envBase.trim().length > 0 ? envBase : window.location.origin;
  const url = new URL(base);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = `/room/${encodeURIComponent(room)}/ws`;
  return url.toString();
}

function isScope(value: string): value is Scope {
  return value === 'room' || value === 'nearby';
}

export function useRoom(room: string, local: Avatar): RoomState {
  const [mode, setMode] = useState<Mode>(room ? 'connecting' : 'preview');
  const [peers, setPeers] = useState<Avatar[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<Record<string, Reaction>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const roomRef = useRef(room);
  const localRef = useRef(local);
  const retriesRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const listenersRef = useRef(new Set<(from: string, data: unknown) => void>());
  const connectRef = useRef<(nextRoom: string) => void>(() => {});

  roomRef.current = room;
  localRef.current = local;

  const clearReconnect = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const sendRaw = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const scheduleReconnect = useCallback(() => {
    clearReconnect();
    retriesRef.current += 1;
    const delay = Math.min(1000 * 2 ** Math.min(retriesRef.current, 5), 12000);
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      const currentRoom = roomRef.current;
      if (!currentRoom) return;
      connectRef.current(currentRoom);
    }, delay);
  }, [clearReconnect]);

  const onIncoming = useCallback((event: IncomingEvent) => {
    switch (event.type) {
      case 'snapshot': {
        const nextPeers = (event.peers ?? []).filter((peer) => peer.id !== localRef.current.id);
        setPeers(nextPeers);
        setMessages(Array.isArray(event.messages) ? event.messages.slice(-200) : []);
        setReactions(event.reactions ?? {});
        setMode('live');
        return;
      }
      case 'peer_joined':
      case 'peer_updated': {
        if (event.avatar.id === localRef.current.id) return;
        setPeers((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          map.set(event.avatar.id, event.avatar);
          return [...map.values()];
        });
        return;
      }
      case 'peer_left': {
        setPeers((prev) => prev.filter((peer) => peer.id !== event.id));
        setReactions((prev) => {
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        return;
      }
      case 'chat': {
        setMessages((prev) => [...prev.slice(-199), event.message]);
        return;
      }
      case 'reaction': {
        setReactions((prev) => ({ ...prev, [event.id]: { emoji: event.emoji, time: event.time } }));
        return;
      }
      case 'signal': {
        for (const listener of listenersRef.current) {
          listener(event.from, event.data);
        }
        return;
      }
      default:
        return;
    }
  }, []);

  const connect = useCallback(
    (nextRoom: string) => {
      if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
        setMode('preview');
        return;
      }

      try {
        const ws = new WebSocket(wsEndpoint(nextRoom));
        wsRef.current = ws;
        setMode('connecting');

        ws.onopen = () => {
          retriesRef.current = 0;
          sendRaw({ type: 'hello', avatar: localRef.current });
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(String(event.data)) as IncomingEvent;
            onIncoming(parsed);
          } catch {
            // ignore malformed server frames
          }
        };

        ws.onclose = () => {
          if (wsRef.current !== ws) return;
          wsRef.current = null;
          setPeers([]);
          setMode('preview');
          if (roomRef.current) scheduleReconnect();
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setMode('preview');
      }
    },
    [onIncoming, scheduleReconnect, sendRaw]
  );

  connectRef.current = connect;

  useEffect(() => {
    clearReconnect();

    if (!room) {
      wsRef.current?.close();
      wsRef.current = null;
      setMode('preview');
      setPeers([]);
      setMessages([]);
      setReactions({});
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3500);
    let disposed = false;
    const probe = async () => {
      try {
        const health = new URL(wsEndpoint(room));
        health.protocol = health.protocol === 'wss:' ? 'https:' : 'http:';
        health.pathname = '/health';
        health.search = '';
        const response = await fetch(health, { signal: controller.signal, cache: 'no-store' });
        if (response.ok && response.headers.get('content-type')?.includes('application/json') && (await response.json()).service === 'orbit-office') {
          if (!disposed) connect(room);
          return;
        }
      } catch {
        // Vite and static hosts do not provide a room service.
      } finally {
        window.clearTimeout(timeout);
      }
      if (!disposed) setMode('preview');
    };
    void probe();

    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(timeout);
      clearReconnect();
      const ws = wsRef.current;
      wsRef.current = null;
      ws?.close();
    };
  }, [room, clearReconnect, connect]);

  const lastSent = useRef(0);
  const pendingAvatar = useRef<number | null>(null);
  useEffect(() => {
    if (mode !== 'live' || pendingAvatar.current !== null) return;
    const publish = () => {
      pendingAvatar.current = null;
      if (sendRaw({ type: 'avatar', avatar: localRef.current })) lastSent.current = performance.now();
    };
    const delay = Math.max(0, 65 - (performance.now() - lastSent.current));
    if (delay) pendingAvatar.current = window.setTimeout(publish, delay);
    else publish();
  }, [local, mode, sendRaw]);
  useEffect(() => () => {
    if (pendingAvatar.current !== null) window.clearTimeout(pendingAvatar.current);
    pendingAvatar.current = null;
  }, [room, mode]);

  const chat = useCallback(
    (text: string, scope: Scope) => {
      const body = text.trim();
      if (!body || !isScope(scope)) return;

      const sent = sendRaw({ type: 'chat', text: body, scope });
      if (sent) return;

      const fallback: ChatMessage = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        sender: localRef.current.id,
        name: localRef.current.name,
        text: body,
        scope,
        floor: localRef.current.floor,
        time: Date.now(),
      };
      setMessages((prev) => [...prev.slice(-199), fallback]);
    },
    [sendRaw]
  );

  const react = useCallback(
    (emoji: string) => {
      const value = emoji.trim();
      if (!value) return;

      const sent = sendRaw({ type: 'react', emoji: value });
      if (sent) return;

      setReactions((prev) => ({
        ...prev,
        [localRef.current.id]: { emoji: value, time: Date.now() },
      }));
    },
    [sendRaw]
  );

  const sendSignal = useCallback(
    (target: string, data: unknown) => {
      const targetId = target.trim();
      if (!targetId) return;
      sendRaw({ type: 'signal', target: targetId, data });
    },
    [sendRaw]
  );

  const subscribeSignal = useCallback((listener: (from: string, data: unknown) => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  return {
    mode,
    peers,
    messages,
    reactions,
    chat,
    react,
    sendSignal,
    subscribeSignal,
  };
}
