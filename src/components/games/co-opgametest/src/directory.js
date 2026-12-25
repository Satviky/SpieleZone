import { joinRoom } from 'https://esm.run/trystero@0.27.0';
import { APP_ID, DIRECTORY_ROOM_ID } from '../config.js';

/**
 * Best-effort public lobby board. It is intentionally marked experimental:
 * browsers in this directory room form a P2P discovery mesh. This is fine for
 * a tiny prototype, but should be replaced by a lightweight directory service
 * before a public launch with many concurrent users.
 */
export class PublicDirectory {
  constructor() {
    this.room = null;
    this.action = null;
    this.rooms = new Map();
    this.listeners = new Set();
    this.timer = null;
  }
  async connect() {
    if (this.room) return;
    this.room = joinRoom({ appId: APP_ID, maxUsers: 30 }, DIRECTORY_ROOM_ID);
    await this.room.getSelf();
    this.action = this.room.makeAction('public-room');
    this.action.onMessage((entry) => {
      if (!entry?.roomCode) return;
      if (entry.closed) { this.rooms.delete(entry.roomCode); this.emit(); return; }
      if (!entry.hostId || !entry.name) return;
      if (Date.now() - Number(entry.updatedAt || 0) > 30000) return;
      this.rooms.set(entry.roomCode, entry);
      this.emit();
    });
    this.timer = setInterval(() => this.prune(), 5000);
  }
  async announce(entry) {
    if (!this.room) await this.connect();
    const safe = {
      roomCode: entry.roomCode,
      hostId: entry.hostId,
      name: String(entry.name || 'A traveller').slice(0, 20),
      players: Math.min(2, Math.max(1, Number(entry.players) || 1)),
      updatedAt: Date.now()
    };
    this.rooms.set(safe.roomCode, safe);
    await this.action.send(safe);
    this.emit();
  }
  async remove(roomCode) {
    if (!this.room || !this.action) return;
    await this.action.send({ roomCode, closed: true, updatedAt: Date.now() });
    this.rooms.delete(roomCode);
    this.emit();
  }
  prune() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.updatedAt > 30000 || room.closed || room.players >= 2) this.rooms.delete(code);
    }
    this.emit();
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn([...this.rooms.values()].filter((r) => !r.closed && r.players < 2)); }
  async leave() {
    clearInterval(this.timer);
    try { await this.room?.leave(); } catch { /* ignore */ }
    this.room = null;
    this.action = null;
  }
}
