import { joinRoom } from 'https://esm.run/trystero@0.27.0';
import { APP_ID, MAX_PLAYERS, randomName } from '../config.js';

/**
 * One Trystero room per game. Trystero's default Nostr strategy is the
 * signalling layer; gameplay, chat and voice use the direct WebRTC link.
 */
export class GameRoom {
  constructor({ roomCode, isHost, name, password = '' }) {
    this.roomCode = roomCode.toUpperCase();
    this.isHost = isHost;
    this.name = name || randomName();
    this.password = password;
    this.room = null;
    this.self = null;
    this.profile = null;
    this.game = null;
    this.actions = {};
    this.listeners = new Set();
    this.peerStreamHandler = null;
    this.closed = false;
  }

  async connect() {
    const config = {
      appId: APP_ID,
      maxUsers: MAX_PLAYERS,
      ...(this.password ? { password: this.password } : {})
    };
    this.room = joinRoom(config, this.roomCode);
    this.self = await this.room.getSelf();
    this.profile = this.room.makeUserState('profile', {
      name: this.name,
      ready: true,
      joinedAt: Date.now()
    });
    await this.profile.set({ name: this.name, ready: true, joinedAt: Date.now() });
    this.game = this.room.makeState('game', null);

    this.actions.chat = this.room.makeAction('chat');
    this.actions.input = this.room.makeAction('input');
    this.actions.system = this.room.makeAction('system');

    if (this.isHost && !this.game.get()) {
      await this.game.set({
        hostId: this.self.userId,
        hostName: this.name,
        started: false,
        level: 1,
        blindUserId: null,
        completedLevels: [],
        positions: { [this.self.userId]: 0 },
        updatedAt: Date.now()
      });
    }

    this.room.onUserJoin(() => this.emit());
    this.room.onUserLeave(() => this.emit());
    this.profile.onChange(() => this.emit());
    this.game.onChange(() => this.emit());
    this.room.onError((error) => {
      this.lastError = error;
      this.emit();
    });
    this.actions.chat.onMessage((message, context) => {
      this.emit('chat', { ...message, userId: context.userId });
    });
    this.actions.system.onMessage((message, context) => {
      this.emit('system', { ...message, userId: context.userId });
    });
    this.actions.input.onMessage((message, context) => {
      // The host is the only peer that applies guest input to authoritative state.
      if (this.isHost && message?.type === 'move' && context.userId !== this.self.userId) {
        this.applyMovement(context.userId, message.delta);
      }
      if (this.isHost && message?.type === 'return-lobby') this.stopGame();
    });
    this.room.onPeerStream((stream, context) => {
      this.emit('peer-stream', { stream, ...context });
    });

    this.emit();
    return this;
  }

  get hostId() { return this.game?.get()?.hostId || null; }
  get isRoomHost() { return !!this.self && this.hostId === this.self.userId; }
  get players() {
    const all = this.profile?.getAll?.() || {};
    return Object.entries(all).map(([userId, profile]) => ({
      userId,
      name: profile?.name || 'Unknown traveller',
      ready: !!profile?.ready,
      isHost: userId === this.hostId,
      connected: userId === this.self?.userId || !!this.room?.getUsers?.()[userId]
    }));
  }
  get gameState() { return this.game?.get?.() || null; }

  onChange(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  emit(type = 'change', payload = null) {
    for (const listener of this.listeners) listener(type, payload, this);
  }

  async rename(name) {
    const clean = String(name || '').trim().slice(0, 20) || randomName();
    this.name = clean;
    await this.profile.set((old) => ({ ...old, name: clean }));
  }

  async sendChat(text) {
    const clean = String(text || '').trim().slice(0, 400);
    if (!clean) return;
    await this.actions.chat.send({ text: clean, name: this.name, sentAt: Date.now() });
    this.emit('chat', { text: clean, name: this.name, userId: this.self.userId, sentAt: Date.now(), local: true });
  }

  async setBlindPlayer(userId) {
    if (!this.isRoomHost || !this.gameState) return false;
    await this.game.set((old) => ({ ...old, blindUserId: userId, updatedAt: Date.now() }));
    return true;
  }

  async startGame(level = 1) {
    if (!this.isRoomHost || this.players.length < 2 || !this.gameState?.blindUserId || level !== 1) return false;
    await this.game.set((old) => ({ ...old, started: true, level: 1, startedAt: Date.now(), updatedAt: Date.now() }));
    return true;
  }

  async applyMovement(userId, delta) {
    if (!this.isRoomHost || !this.gameState?.started || userId !== this.gameState.blindUserId) return;
    const safeDelta = Math.max(-1, Math.min(1, Number(delta) || 0));
    await this.game.set((old) => ({
      ...old,
      positions: { ...(old.positions || {}), [userId]: Math.max(0, Math.min(100, (old.positions?.[userId] || 0) + safeDelta)) },
      updatedAt: Date.now()
    }));
  }

  async move(delta) {
    if (!this.gameState?.started || this.self.userId !== this.gameState.blindUserId) return;
    if (this.isRoomHost) return this.applyMovement(this.self.userId, delta);
    await this.actions.input.send({ type: 'move', delta });
  }

  async completeLevel() {
    if (!this.isRoomHost || !this.gameState?.started) return;
    const completed = [...new Set([...(this.gameState.completedLevels || []), 1])];
    await this.game.set((old) => ({ ...old, completedLevels: completed, started: false, updatedAt: Date.now() }));
  }

  async stopGame() {
    if (!this.gameState?.started) return;
    if (this.isRoomHost) return this.game.set((old) => ({ ...old, started: false, updatedAt: Date.now() }));
    return this.actions.input.send({ type: 'return-lobby' });
  }

  async leave() {
    if (this.closed) return;
    this.closed = true;
    try { await this.profile?.clear?.(); } catch { /* room may already be gone */ }
    try { await this.room?.leave?.(); } catch { /* ignore teardown errors */ }
    this.listeners.clear();
  }
}
