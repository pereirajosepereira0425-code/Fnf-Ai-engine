import type {
  MultiplayerRoom,
  PublicRoomSummary,
  WsClientMessage,
  WsServerMessage,
} from './multiplayerTypes';

type RoomListener = (room: MultiplayerRoom | null) => void;
type ListListener = (rooms: PublicRoomSummary[]) => void;
type StatusListener = (status: 'disconnected' | 'connecting' | 'connected') => void;
type ErrorListener = (message: string) => void;
type EmoteListener = (payload: { playerId: string; emoteId: number; at: number }) => void;

export class BeatBattleClient {
  private ws: WebSocket | null = null;
  private status: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private playerId: string | null = null;
  private currentRoom: MultiplayerRoom | null = null;
  private roomsList: PublicRoomSummary[] = [];
  private queue: WsClientMessage[] = [];
  private reconnectTimer: number | null = null;
  private manuallyClosed = false;

  private roomListeners = new Set<RoomListener>();
  private listListeners = new Set<ListListener>();
  private statusListeners = new Set<StatusListener>();
  private errorListeners = new Set<ErrorListener>();
  private emoteListeners = new Set<EmoteListener>();

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manuallyClosed = false;
    this.setStatus('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const sock = new WebSocket(url);
    this.ws = sock;

    sock.onopen = () => {
      this.setStatus('connected');
      while (this.queue.length > 0) {
        const msg = this.queue.shift();
        if (msg) this.send(msg);
      }
      this.send({ type: 'list_rooms' });
    };

    sock.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as WsServerMessage;
        this.handleServerMessage(msg);
      } catch {
        // Ignore malformed packets
      }
    };

    sock.onclose = () => {
      this.ws = null;
      this.setStatus('disconnected');
      if (!this.manuallyClosed) {
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (!this.manuallyClosed) this.connect();
        }, 1800);
      }
    };

    sock.onerror = () => {
      // onclose handles state + retry
    };
  }

  disconnect(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.currentRoom = null;
    this.setStatus('disconnected');
  }

  send(msg: WsClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.queue.push(msg);
      if (!this.ws) this.connect();
      return;
    }
    this.ws.send(JSON.stringify(msg));
  }

  getPlayerId(): string | null {
    return this.playerId;
  }

  getStatus(): 'disconnected' | 'connecting' | 'connected' {
    return this.status;
  }

  getCurrentRoom(): MultiplayerRoom | null {
    return this.currentRoom;
  }

  getRoomsList(): PublicRoomSummary[] {
    return this.roomsList;
  }

  onRoomChange(cb: RoomListener): () => void {
    this.roomListeners.add(cb);
    cb(this.currentRoom);
    return () => this.roomListeners.delete(cb);
  }

  onRoomsList(cb: ListListener): () => void {
    this.listListeners.add(cb);
    cb(this.roomsList);
    return () => this.listListeners.delete(cb);
  }

  onStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => this.statusListeners.delete(cb);
  }

  onError(cb: ErrorListener): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }

  onEmote(cb: EmoteListener): () => void {
    this.emoteListeners.add(cb);
    return () => this.emoteListeners.delete(cb);
  }

  private setStatus(next: 'disconnected' | 'connecting' | 'connected') {
    this.status = next;
    for (const cb of this.statusListeners) cb(next);
  }

  private handleServerMessage(msg: WsServerMessage) {
    switch (msg.type) {
      case 'welcome':
        this.playerId = msg.playerId;
        break;
      case 'rooms_list':
        this.roomsList = msg.rooms;
        for (const cb of this.listListeners) cb(msg.rooms);
        break;
      case 'room_state':
        this.currentRoom = msg.room;
        for (const cb of this.roomListeners) cb(msg.room);
        break;
      case 'left_room':
        this.currentRoom = null;
        for (const cb of this.roomListeners) cb(null);
        break;
      case 'player_emote':
        for (const cb of this.emoteListeners) {
          cb({ playerId: msg.playerId, emoteId: msg.emoteId, at: msg.at });
        }
        break;
      case 'error':
        for (const cb of this.errorListeners) cb(msg.message);
        break;
    }
  }
}

export const beatBattleClient = new BeatBattleClient();
