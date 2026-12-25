import { GameRoom } from '../network/room.js';
import { PublicDirectory } from '../network/directory.js';
import { VoiceChat } from '../network/voice.js';
import { LevelOne } from '../game/level1.js';
import { LEVELS, randomName, randomRoomCode } from '../config.js';

const $ = (selector, root = document) => root.querySelector(selector);
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class App {
  constructor(root) {
    this.root = root;
    this.name = localStorage.getItem('wayfarer-name') || randomName();
    this.discord = localStorage.getItem('wayfarer-discord') || '';
    this.volume = Number(localStorage.getItem('wayfarer-volume') ?? 0.85);
    this.room = null;
    this.voice = null;
    this.directory = null;
    this.directoryOff = null;
    this.directoryHeartbeat = null;
    this.roomOff = null;
    this.level = null;
    this.screen = 'home';
    this.chatMessages = [];
    this.publicRooms = [];
    this.joining = false;
    this.statusMessage = '';
    this.lastGameState = null;
    this.keyboardTimer = null;
  }

  mount() {
    const invite = this.readInvite();
    this.renderHome();
    if (invite?.roomCode) this.joinGame(invite.roomCode, { password: invite.password || '' });
  }

  readInvite() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return null;
    const params = new URLSearchParams(raw);
    return params.get('join') ? { roomCode: params.get('join'), password: params.get('pw') || '' } : null;
  }

  clearInvite() { history.replaceState(null, '', `${location.pathname}${location.search}`); }

  shell(content, active = 'home') {
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <button class="brand" data-action="home" aria-label="Wayfarer home"><span class="brand-mark">W</span><span>WAYFARER<span class="brand-sub">A CO-OP ROAD GAME</span></span></button>
          <div class="topbar-right"><span class="network-pill"><i></i> PEER-TO-PEER</span><button class="icon-button" data-action="settings" title="Settings">⚙</button></div>
        </header>
        <main>${content}</main>
        <footer class="footer"><span>PROTOTYPE 0.2 · LEVEL 01</span><span>MADE FOR TWO TRAVELLERS</span></footer>
      </div>`;
    this.root.querySelectorAll('[data-action="home"]').forEach((el) => el.addEventListener('click', () => this.goHome()));
    this.root.querySelectorAll('[data-action="settings"]').forEach((el) => el.addEventListener('click', () => this.renderSettings()));
  }

  renderHome() {
    this.screen = 'home';
    this.shell(`
      <section class="hero-grid">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-line"></span> TWO PLAYERS. ONE ROAD. TRUST EACH OTHER.</div>
          <h1>THE ROAD<br><em>IS YOURS.</em></h1>
          <p class="hero-description">A cooperative journey where one traveller sees the way, and the other must trust their voice.</p>
          <div class="home-actions">
            <button class="primary-button" id="create-room">CREATE ROOM <span>↗</span></button>
            <button class="secondary-button" id="join-room">JOIN ROOM <span>→</span></button>
            <button class="text-button" id="browse-public">BROWSE PUBLIC ROOMS</button>
          </div>
          <div class="hero-note"><span class="note-dot"></span> NO ACCOUNT REQUIRED · VOICE IS OPTIONAL</div>
        </div>
        <div class="hero-art" aria-label="A road winding through a forest">
          <div class="art-sun"></div><div class="art-mist mist-one"></div><div class="art-mist mist-two"></div>
          <div class="art-tree tree-a"></div><div class="art-tree tree-b"></div><div class="art-tree tree-c"></div>
          <div class="art-road"><span></span><span></span><span></span></div>
          <div class="art-caption"><span>01 / 10</span><b>THE LONG ROAD</b><small>THE JOURNEY BEGINS HERE</small></div>
        </div>
      </section>
      <section class="home-bottom"><div><span class="mini-label">CURRENT BUILD</span><b>LEVEL 01 — THE LONG ROAD</b></div><div><span class="mini-label">PARTY SIZE</span><b>02 TRAVELLERS</b></div><div><span class="mini-label">CONNECTION</span><b>DIRECT WEBRTC</b></div></section>
      <section class="discord-strip"><div><span class="mini-label">LOOKING FOR A TRAVEL PARTNER?</span><b>Find someone to play with in our community.</b></div><a id="discord-link" href="#" target="_blank" rel="noreferrer">JOIN OUR DISCORD ↗</a></section>
    `);
    $('#create-room').addEventListener('click', () => this.renderCreateRoom());
    $('#join-room').addEventListener('click', () => this.renderJoinRoom());
    $('#browse-public').addEventListener('click', () => this.renderPublicRooms());
    const discord = $('#discord-link');
    if (this.discord) discord.href = this.discord;
    else { discord.classList.add('disabled-link'); discord.addEventListener('click', (e) => { e.preventDefault(); this.toast('Add your Discord invite in Settings first.'); }); }
  }

  renderCreateRoom() {
    this.screen = 'create';
    this.shell(`
      <section class="form-page"><button class="back-link" id="back-home">← BACK</button><div class="eyebrow">START A NEW JOURNEY</div><h2>CREATE A <em>ROOM.</em></h2>
        <p class="muted-copy">Choose who can find your room. You will be the host and control the journey.</p>
        <div class="form-card">
          <label class="field-label">ROOM VISIBILITY</label>
          <div class="choice-row"><label class="choice-card selected"><input type="radio" name="visibility" value="private" checked><span class="choice-icon">⌑</span><b>PRIVATE</b><small>Only people with your room code can join.</small></label><label class="choice-card"><input type="radio" name="visibility" value="public"><span class="choice-icon">◎</span><b>PUBLIC</b><small>Show your room in the live public room browser.</small></label></div>
          <label class="field-label" for="host-name">YOUR DISPLAY NAME</label><input class="text-input" id="host-name" maxlength="20" value="${escapeHtml(this.name)}">
          <div id="password-field"><label class="field-label" for="room-password">OPTIONAL ROOM PASSWORD</label><input class="text-input" id="room-password" type="password" maxlength="40" placeholder="Leave blank for no password"><p class="field-hint">Players will need this password as well as the room code.</p></div>
          <button class="primary-button full-button" id="confirm-create">CREATE ROOM <span>↗</span></button>
        </div>
      </section>`);
    $('#back-home').addEventListener('click', () => this.renderHome());
    this.root.querySelectorAll('.choice-card').forEach((card) => card.addEventListener('click', () => {
      this.root.querySelectorAll('.choice-card').forEach((item) => item.classList.remove('selected'));
      card.classList.add('selected');
      card.querySelector('input').checked = true;
      const passwordField = $('#password-field');
      if (passwordField) passwordField.style.display = card.querySelector('input').value === 'public' ? 'none' : 'block';
    }));
    $('#confirm-create').addEventListener('click', () => {
      const visibility = $('input[name="visibility"]:checked').value;
      this.name = $('#host-name').value.trim() || randomName();
      this.password = $('#room-password').value;
      localStorage.setItem('wayfarer-name', this.name);
      this.createGame({ visibility, password: this.password });
    });
  }

  renderJoinRoom() {
    this.screen = 'join';
    this.shell(`
      <section class="form-page"><button class="back-link" id="back-home">← BACK</button><div class="eyebrow">MEET YOUR TRAVEL PARTNER</div><h2>JOIN A <em>ROOM.</em></h2>
        <p class="muted-copy">Enter the six-character room code shared by the host.</p>
        <div class="form-card">
          <label class="field-label" for="room-code">ROOM CODE</label><input class="text-input code-input" id="room-code" maxlength="6" placeholder="A7K2PX" autocomplete="off" spellcheck="false">
          <label class="field-label" for="join-password">ROOM PASSWORD</label><input class="text-input" id="join-password" type="password" placeholder="Only if the host set one">
          <label class="field-label" for="guest-name">YOUR DISPLAY NAME</label><input class="text-input" id="guest-name" maxlength="20" value="${escapeHtml(this.name)}">
          <button class="primary-button full-button" id="confirm-join">JOIN ROOM <span>→</span></button>
          <p class="field-hint">You can also open a full invite link sent by the host.</p>
        </div>
      </section>`);
    $('#back-home').addEventListener('click', () => this.renderHome());
    $('#room-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
    $('#confirm-join').addEventListener('click', () => {
      this.name = $('#guest-name').value.trim() || randomName();
      localStorage.setItem('wayfarer-name', this.name);
      this.joinGame($('#room-code').value.trim(), { password: $('#join-password').value });
    });
  }

  async renderPublicRooms() {
    this.screen = 'public';
    this.shell(`<section class="form-page wide-page"><button class="back-link" id="back-home">← BACK</button><div class="eyebrow">OPEN ROOMS</div><h2>FIND A <em>TRAVELLER.</em></h2><p class="muted-copy">Live public rooms looking for one more player.</p><div class="public-list" id="public-list"><div class="empty-state">Connecting to the public room directory…</div></div><p class="field-hint public-warning">Public room discovery is experimental and best-effort in this prototype. Room listings expire when the host disconnects.</p></section>`);
    $('#back-home').addEventListener('click', async () => { await this.directory?.leave().catch(() => {}); this.directory = null; this.renderHome(); });
    try {
      this.directory ||= new PublicDirectory();
      await this.directory.connect();
      this.directoryOff?.();
      this.directoryOff = this.directory.onChange((rooms) => { this.publicRooms = rooms; this.updatePublicList(); });
      this.publicRooms = [...this.directory.rooms.values()].filter((room) => !room.closed && room.players < 2);
      this.updatePublicList();
    } catch (error) {
      $('#public-list').innerHTML = `<div class="empty-state">Could not reach the public directory. ${escapeHtml(error.message)}</div>`;
    }
  }

  updatePublicList() {
    const list = $('#public-list');
    if (!list || this.screen !== 'public') return;
    const rooms = this.publicRooms;
    list.innerHTML = rooms.length ? rooms.map((room) => `
      <div class="public-room-row"><div class="player-avatar">${escapeHtml((room.name || 'T')[0].toUpperCase())}</div><div class="public-room-info"><b>${escapeHtml(room.name)}'s room</b><small>${escapeHtml(room.roomCode)} · ${room.players}/2 PLAYERS · LEVEL 01</small></div><button class="small-button" data-public-join="${escapeHtml(room.roomCode)}">JOIN →</button></div>`).join('') : '<div class="empty-state"><span class="empty-icon">⌁</span><b>No open rooms right now.</b><small>Create a public room or try again in a moment.</small></div>';
    list.querySelectorAll('[data-public-join]').forEach((button) => button.addEventListener('click', () => this.joinGame(button.dataset.publicJoin)));
  }

  async createGame({ visibility = 'private', password = '' } = {}) {
    const code = randomRoomCode();
    await this.enterRoom(code, { isHost: true, password, visibility });
  }

  async joinGame(code, { password = '' } = {}) {
    const roomCode = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(roomCode)) { this.toast('Enter a valid six-character room code.'); return; }
    await this.enterRoom(roomCode, { isHost: false, password, visibility: 'private' });
  }

  async enterRoom(roomCode, { isHost, password = '', visibility = 'private' }) {
    if (this.joining) return;
    this.joining = true;
    this.statusMessage = 'Connecting to your room…';
    this.renderConnecting();
    try {
      if (this.directory && !isHost) { await this.directory.leave(); this.directory = null; }
      await this.room?.leave();
      this.room = new GameRoom({ roomCode, isHost, name: this.name, password });
      await this.room.connect();
      this.visibility = visibility;
      this.voice = new VoiceChat(this.room);
      this.chatMessages = [];
      this.roomOff = this.room.onChange((type, payload) => this.handleRoomEvent(type, payload));
      if (isHost && visibility === 'public') {
        this.directory ||= new PublicDirectory();
        await this.directory.connect();
        await this.publishPublicRoom();
        this.directoryHeartbeat = setInterval(() => this.publishPublicRoom(), 9000);
      }
      this.clearInvite();
      this.joining = false;
      this.renderLobby();
    } catch (error) {
      this.joining = false;
      this.statusMessage = error?.message || 'Could not connect to that room.';
      this.renderConnectError(this.statusMessage);
    }
  }

  async publishPublicRoom() {
    if (!this.room?.isRoomHost || this.visibility !== 'public' || !this.directory) return;
    const game = this.room.gameState;
    if (game?.started || this.room.players.length >= 2) {
      await this.directory.remove(this.room.roomCode);
      clearInterval(this.directoryHeartbeat);
      this.directoryHeartbeat = null;
      await this.directory.leave();
      this.directory = null;
      return;
    }
    await this.directory.announce({ roomCode: this.room.roomCode, hostId: this.room.self.userId, name: this.room.name, players: this.room.players.length });
  }

  renderConnecting() {
    this.screen = 'connecting';
    this.shell(`<section class="connecting-page"><div class="loader-ring"></div><div class="eyebrow">ESTABLISHING PEER CONNECTION</div><h2>FINDING THE <em>OTHER SIDE.</em></h2><p class="muted-copy">${escapeHtml(this.statusMessage)}</p><button class="text-button" id="cancel-connect">CANCEL</button></section>`);
    $('#cancel-connect').addEventListener('click', () => { this.joining = false; this.renderHome(); });
  }

  renderConnectError(message) {
    this.screen = 'connect-error';
    this.shell(`<section class="connecting-page"><div class="error-symbol">!</div><div class="eyebrow">CONNECTION INTERRUPTED</div><h2>COULDN'T <em>CONNECT.</em></h2><p class="muted-copy">${escapeHtml(message)}</p><button class="primary-button" id="try-again">BACK TO MENU</button><p class="field-hint">If the room is password-protected, check the password. Both players need an internet connection.</p></section>`);
    $('#try-again').addEventListener('click', () => this.renderHome());
  }

  handleRoomEvent(type, payload) {
    if (type === 'chat') {
      this.chatMessages.push(payload);
      if (this.chatMessages.length > 80) this.chatMessages.shift();
      this.updateChat();
    } else if (type === 'peer-stream') {
      this.voice?.attachRemote(payload.stream);
    } else if (type === 'system') {
      this.toast(payload.text || 'Room update');
    }
    if (type === 'change') {
      if (this.room?.lastError) { const err = this.room.lastError; this.room.lastError = null; this.toast(err.message || `Network issue: ${err.code || 'unknown error'}`); }
      if (this.room?.isRoomHost && this.visibility === 'public') this.publishPublicRoom().catch(() => {});
      if (this.screen === 'lobby') this.updateLobby();
      if (this.screen === 'game') this.updateGameState();
      const state = this.room?.gameState;
      if (state?.started && this.screen === 'lobby') this.renderGame();
      if (state && !state.started && this.screen === 'game') this.renderLobby();
      if (state?.completedLevels?.includes(1)) localStorage.setItem('wayfarer-completed-levels', JSON.stringify(state.completedLevels));
    }
  }

  renderLobby() {
    this.screen = 'lobby';
    const game = this.room.gameState || {};
    const players = this.room.players;
    const host = this.room.isRoomHost;
    const invite = `${location.origin}${location.pathname}#join=${this.room.roomCode}${this.room.password ? `&pw=${encodeURIComponent(this.room.password)}` : ''}`;
    let localCompleted = [];
    try { localCompleted = JSON.parse(localStorage.getItem('wayfarer-completed-levels') || '[]'); } catch { localCompleted = []; }
    const levelCards = LEVELS.map((level) => {
      const completed = (game.completedLevels || []).includes(1) || localCompleted.includes(1);
      const unlocked = level.id === 1 || (level.id === 2 && completed);
      return `<div class="level-tile ${unlocked ? 'unlocked' : 'locked'} ${level.id === 1 ? 'active' : ''}"><span>0${level.id}</span><b>${escapeHtml(level.name)}</b><small>${level.id === 1 ? 'PLAYABLE NOW' : unlocked ? 'UNLOCKED · COMING SOON' : 'LOCKED'}</small></div>`;
    }).join('');
    this.shell(`
      <section class="lobby-page">
        <div class="lobby-heading"><div><div class="eyebrow">ROOM LOBBY · ${host ? 'YOU ARE THE HOST' : 'YOU ARE A GUEST'}</div><h2>THE <em>WAITING ROOM.</em></h2></div><button class="leave-button" id="leave-room">LEAVE ROOM ×</button></div>
        <div class="lobby-grid">
          <div class="lobby-main">
            <div class="panel room-panel"><div class="panel-heading"><div><span class="mini-label">ROOM CODE</span><h3>${escapeHtml(this.room.roomCode)}</h3></div><span class="status-tag"><i></i> LIVE</span></div><div class="invite-row"><input id="invite-link" readonly value="${escapeHtml(invite)}"><button class="small-button" id="copy-invite">COPY INVITE</button></div><p class="field-hint">Share the invite link or six-character code. ${this.password ? 'This room is password-protected.' : 'Anyone with the code can try to join.'}</p></div>
            <div class="panel"><div class="panel-heading"><div><span class="mini-label">YOUR PARTY</span><h3>TRAVELLERS <span class="count-pill">${players.length}/2</span></h3></div><span class="muted-small">${players.length >= 2 ? 'PARTY READY' : 'WAITING FOR ONE MORE'}</span></div><div class="player-list" id="player-list"></div></div>
            <div class="panel"><div class="panel-heading"><div><span class="mini-label">ROOM CHAT</span><h3>MESSAGES</h3></div><span class="muted-small">TEXT CHAT</span></div><div class="chat-log" id="chat-log"><div class="chat-empty">Say hello while you wait.</div></div><form class="chat-form" id="chat-form"><input id="chat-input" maxlength="400" placeholder="Write a message…" autocomplete="off"><button type="submit" aria-label="Send message">↗</button></form></div>
          </div>
          <aside class="lobby-side">
            <div class="panel voice-panel"><div class="panel-heading"><div><span class="mini-label">COMMUNICATION</span><h3>VOICE CHAT</h3></div><span class="voice-indicator">●</span></div><p class="field-hint">Talk directly with your partner. Your browser will ask for microphone permission.</p><button class="secondary-button full-button" id="enable-voice">ENABLE MICROPHONE</button><button class="text-button full-text" id="mute-voice" disabled>MICROPHONE OFF</button><div class="volume-row"><label for="voice-volume">PARTNER VOLUME</label><input id="voice-volume" type="range" min="0" max="1" step="0.05" value="${this.volume}"></div><div class="voice-status" id="voice-status">Microphone not enabled</div></div>
            <div class="panel level-panel"><div class="panel-heading"><div><span class="mini-label">HOST SELECTION</span><h3>CHOOSE A LEVEL</h3></div><span class="muted-small">01 / 10</span></div><div class="level-grid">${levelCards}</div><p class="field-hint">Level 1 is playable. Completing it unlocks Level 2. More levels will arrive later.</p></div>
            <div class="panel blind-panel"><div class="mini-label">THE ROLE</div><h3>WHO WILL BE <em>BLIND?</em></h3><p class="field-hint">The blind traveller won't see the road. Their partner must guide them using voice.</p>${host ? `<select class="text-input" id="blind-player"><option value="">Choose a traveller…</option>${players.map((p) => `<option value="${escapeHtml(p.userId)}" ${game.blindUserId === p.userId ? 'selected' : ''}>${escapeHtml(p.name)}${p.isHost ? ' (HOST)' : ''}</option>`).join('')}</select><button class="primary-button full-button" id="start-game" ${players.length < 2 || !game.blindUserId ? 'disabled' : ''}>START JOURNEY <span>↗</span></button>` : `<div class="guest-wait">Waiting for the host to assign roles and start…</div>`}</div>
          </aside>
        </div>
      </section>`);
    $('#leave-room').addEventListener('click', () => this.leaveRoom());
    $('#copy-invite').addEventListener('click', () => this.copyText(invite, 'Invite link copied.'));
    $('#chat-form').addEventListener('submit', (event) => { event.preventDefault(); const input = $('#chat-input'); this.room.sendChat(input.value).catch(() => {}); input.value = ''; });
    $('#enable-voice').addEventListener('click', () => this.enableVoice());
    $('#mute-voice').addEventListener('click', () => this.toggleMute());
    $('#voice-volume').addEventListener('input', (event) => { this.volume = Number(event.target.value); this.voice?.setVolume(this.volume); });
    if (host) {
      $('#blind-player').addEventListener('change', (event) => this.room.setBlindPlayer(event.target.value));
      $('#start-game').addEventListener('click', () => this.room.startGame(1));
    }
    this.updateLobby();
    this.updateChat();
  }

  updateLobby() {
    if (this.screen !== 'lobby' || !this.room) return;
    const list = $('#player-list');
    if (!list) return;
    const players = this.room.players;
    list.innerHTML = players.map((player, index) => `<div class="player-row"><div class="player-avatar avatar-${index}">${escapeHtml(player.name.slice(0, 1).toUpperCase())}</div><div class="player-meta"><b>${escapeHtml(player.name)} ${player.userId === this.room.self.userId ? '<span class="you-tag">YOU</span>' : ''}</b><small>${player.isHost ? 'ROOM HOST' : 'TRAVELLER'} · CONNECTED</small></div>${player.userId === this.room.self.userId ? '<button class="rename-button" id="rename-self">EDIT</button>' : player.isHost ? '<span class="host-crown">♛</span>' : '<span class="connected-dot"></span>'}</div>`).join('');
    $('#rename-self')?.addEventListener('click', async () => { const next = window.prompt('Choose your display name (up to 20 characters):', this.name); if (next !== null) { this.name = next.trim().slice(0, 20) || randomName(); localStorage.setItem('wayfarer-name', this.name); await this.room.rename(this.name); } });
    if (players.length < 2) list.innerHTML += '<div class="waiting-player"><span class="waiting-avatar">+</span><span><b>Waiting for a partner</b><small>Share your room invite to begin.</small></span></div>';
    const count = $('.count-pill'); if (count) count.textContent = `${players.length}/2`;
    const blind = $('#blind-player');
    if (blind && document.activeElement !== blind) {
      const selected = this.room.gameState?.blindUserId || '';
      blind.innerHTML = `<option value="">Choose a traveller…</option>${players.map((p) => `<option value="${escapeHtml(p.userId)}" ${selected === p.userId ? 'selected' : ''}>${escapeHtml(p.name)}${p.isHost ? ' (HOST)' : ''}</option>`).join('')}`;
    }
    const start = $('#start-game'); if (start) start.disabled = players.length < 2 || !this.room.gameState?.blindUserId;
    const mic = $('#mute-voice'); if (mic && this.voice?.localStream) { mic.disabled = false; mic.textContent = this.voice.muted ? 'TURN MICROPHONE ON' : 'MUTE MICROPHONE'; }
  }

  updateChat() {
    const logs = [$('#chat-log'), $('#game-chat-log')].filter(Boolean);
    if (!logs.length) return;
    const markup = this.chatMessages.length ? this.chatMessages.map((message) => `<div class="chat-message ${message.local ? 'own-message' : ''}"><b>${escapeHtml(message.name || 'Traveller')}</b><span>${escapeHtml(message.text || '')}</span></div>`).join('') : '<div class="chat-empty">Say hello while you wait.</div>';
    for (const log of logs) { log.innerHTML = markup; log.scrollTop = log.scrollHeight; }
  }

  async enableVoice() {
    const status = $('#voice-status');
    try {
      status.textContent = 'Requesting microphone permission…';
      await this.voice.enable();
      status.textContent = 'Microphone connected';
      $('#mute-voice').disabled = false;
      $('#mute-voice').textContent = 'MUTE MICROPHONE';
      $('#enable-voice').textContent = 'MICROPHONE ENABLED';
    } catch (error) {
      status.textContent = error.message;
      this.toast(error.message);
    }
  }

  toggleMute() {
    const muted = this.voice.toggleMute();
    $('#mute-voice').textContent = muted ? 'TURN MICROPHONE ON' : 'MUTE MICROPHONE';
    $('#voice-status').textContent = muted ? 'Microphone muted' : 'Microphone connected';
  }

  renderGame() {
    this.screen = 'game';
    const state = this.room.gameState;
    const blind = state.blindUserId === this.room.self.userId;
    this.shell(`
      <section class="game-page"><div class="game-topline"><div><div class="eyebrow">LEVEL 01 · THE LONG ROAD</div><h2>STAY <em>TOGETHER.</em></h2></div><div class="game-status"><span class="status-tag"><i></i> IN GAME</span><button class="leave-button" id="return-lobby">END JOURNEY</button></div></div>
        <div class="game-layout"><div class="game-view-wrap"><div id="game-canvas" class="game-canvas"></div><div class="game-hud"><span>THE LONG ROAD</span><span id="progress-label">0% COMPLETE</span></div>${blind ? '<div class="blind-overlay"><div class="blind-mark">◌</div><div class="eyebrow">YOU ARE THE BLIND TRAVELLER</div><h3>TRUST THEIR <em>VOICE.</em></h3><p>Your partner can see the road. Listen carefully and keep moving together.</p><span class="blind-hint">YOUR SCREEN IS INTENTIONALLY DARK</span></div>' : ''}</div>
          <aside class="game-controls"><div class="panel"><span class="mini-label">YOUR ROLE</span><h3>${blind ? 'THE BLIND ONE' : 'THE GUIDE'}</h3><p class="field-hint">${blind ? 'You cannot see the road. Your partner will guide you.' : 'You can see the road. Guide your partner with clear voice directions.'}</p></div><div class="panel"><span class="mini-label">MOVEMENT</span><h3>WALK THE ROAD</h3><p class="field-hint">${blind ? 'Hold W or ↑, or use the button below. Your movement is synchronised by the host.' : 'Your partner is the one moving. Use voice chat to guide them.'}</p><button class="move-button" id="move-forward" ${blind ? '' : 'disabled'}>${blind ? 'WALK FORWARD ↑' : 'YOUR PARTNER MOVES'}</button><button class="secondary-button full-button" id="move-back" ${blind ? '' : 'disabled'}>STEP BACK ↓</button><div class="progress-track"><span id="progress-bar"></span></div></div><div class="panel"><span class="mini-label">VOICE</span><button class="secondary-button full-button" id="game-mic">${this.voice?.localStream ? (this.voice.muted ? 'UNMUTE MIC' : 'MUTE MIC') : 'ENABLE MIC'}</button></div><div class="panel game-chat-panel"><span class="mini-label">QUICK CHAT</span><div class="chat-log game-chat-log" id="game-chat-log"><div class="chat-empty">Messages appear here.</div></div><form class="chat-form" id="game-chat-form"><input id="game-chat-input" maxlength="400" placeholder="Message partner…"><button type="submit" aria-label="Send message">↗</button></form></div>${this.room.isRoomHost ? '<button class="primary-button full-button" id="finish-level">FINISH LEVEL</button>' : '<p class="field-hint">The host will finish the level when you reach the end.</p>'}</aside></div>
      </section>`);
    $('#return-lobby').addEventListener('click', () => this.room.stopGame().catch(() => {}));
    $('#game-chat-form').addEventListener('submit', (event) => { event.preventDefault(); const input = $('#game-chat-input'); this.room.sendChat(input.value).catch(() => {}); input.value = ''; });
    $('#game-mic').addEventListener('click', async () => { if (!this.voice.localStream) await this.enableVoiceFromGame(); else { const muted = this.voice.toggleMute(); $('#game-mic').textContent = muted ? 'UNMUTE MIC' : 'MUTE MIC'; } });
    $('#finish-level')?.addEventListener('click', () => this.room.completeLevel());
    const move = (delta) => this.room.move(delta).catch(() => {});
    $('#move-forward').addEventListener('pointerdown', () => { move(1.2); this.startMoveHold(1); });
    $('#move-forward').addEventListener('pointerup', () => this.stopMoveHold());
    $('#move-forward').addEventListener('pointerleave', () => this.stopMoveHold());
    $('#move-back').addEventListener('click', () => move(-1.2));
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    this.keyDown = (event) => {
      if (this.room?.gameState?.blindUserId !== this.room?.self?.userId) return;
      if (this.screen !== 'game' || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (event.code === 'KeyW' || event.code === 'ArrowUp') { event.preventDefault(); if (!this.keyboardTimer) this.startMoveHold(1); }
      if (event.code === 'KeyS' || event.code === 'ArrowDown') { event.preventDefault(); move(-0.5); }
    };
    this.keyUp = (event) => { if (['KeyW', 'ArrowUp'].includes(event.code)) this.stopMoveHold(); };
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    this.level?.destroy();
    if (!blind) {
      this.level = new LevelOne($('#game-canvas'), { onProgress: (value) => this.setProgress(value) });
      const distance = state.positions?.[state.blindUserId] || 0;
      this.level.setDistance(distance);
    } else {
      this.level = null;
    }
    this.updateChat();
    this.updateGameState();
  }

  startMoveHold(direction) {
    if (this.keyboardTimer) return;
    this.room.move(direction > 0 ? 0.5 : -0.5).catch(() => {});
    this.keyboardTimer = setInterval(() => this.room.move(direction > 0 ? 0.5 : -0.5).catch(() => {}), 160);
  }
  stopMoveHold() { clearInterval(this.keyboardTimer); this.keyboardTimer = null; }

  updateGameState() {
    if (this.screen !== 'game' || !this.room) return;
    const state = this.room.gameState;
    if (!state) return;
    const blindDistance = state.positions?.[state.blindUserId] || 0;
    this.level?.setDistance(blindDistance);
    this.setProgress(blindDistance);
    const finish = $('#finish-level'); if (finish) finish.disabled = blindDistance < 95;
  }

  setProgress(value) {
    const pct = Math.round(Math.max(0, Math.min(100, value)));
    const label = $('#progress-label'); if (label) label.textContent = `${pct}% COMPLETE`;
    const bar = $('#progress-bar'); if (bar) bar.style.width = `${pct}%`;
  }

  async enableVoiceFromGame() {
    try { await this.voice.enable(); $('#game-mic').textContent = 'MUTE MIC'; }
    catch (error) { this.toast(error.message); }
  }

  renderSettings() {
    this.settingsReturnScreen = this.screen;
    this.screen = 'settings';
    this.shell(`<section class="form-page"><button class="back-link" id="back-home">← BACK</button><div class="eyebrow">MAKE THE JOURNEY YOURS</div><h2>GAME <em>SETTINGS.</em></h2><div class="form-card settings-card"><label class="field-label" for="settings-name">DISPLAY NAME</label><input class="text-input" id="settings-name" maxlength="20" value="${escapeHtml(this.name)}"><label class="field-label" for="settings-volume">VOICE CHAT VOLUME</label><input id="settings-volume" class="wide-range" type="range" min="0" max="1" step="0.05" value="${this.volume}"><div class="settings-divider"></div><label class="field-label" for="settings-discord">DISCORD SERVER INVITE</label><input class="text-input" id="settings-discord" type="url" placeholder="https://discord.gg/your-invite" value="${escapeHtml(this.discord)}"><p class="field-hint">Add your community invite. It will appear on the home screen.</p><button class="primary-button full-button" id="save-settings">SAVE SETTINGS <span>✓</span></button></div></section>`);
    $('#back-home').addEventListener('click', () => this.returnFromSettings());
    $('#settings-volume').addEventListener('input', (e) => { this.volume = Number(e.target.value); this.voice?.setVolume(this.volume); });
    $('#save-settings').addEventListener('click', () => {
      this.name = $('#settings-name').value.trim() || randomName();
      this.discord = $('#settings-discord').value.trim();
      localStorage.setItem('wayfarer-name', this.name);
      localStorage.setItem('wayfarer-discord', this.discord);
      localStorage.setItem('wayfarer-volume', String(this.volume));
      if (this.room) this.room.rename(this.name).catch(() => {});
      this.returnFromSettings();
      this.toast('Settings saved.');
    });
  }

  returnFromSettings() {
    if (this.room && this.settingsReturnScreen === 'lobby') return this.renderLobby();
    if (this.room && this.settingsReturnScreen === 'game') return this.renderGame();
    if (this.settingsReturnScreen === 'public') return this.renderPublicRooms();
    return this.renderHome();
  }

  async leaveRoom() {
    this.stopMoveHold();
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    clearInterval(this.directoryHeartbeat);
    if (this.room?.isRoomHost && this.visibility === 'public') await this.directory?.remove(this.room.roomCode).catch(() => {});
    await this.directory?.leave().catch(() => {});
    this.directory = null;
    await this.voice?.stop();
    await this.room?.leave();
    this.room = null;
    this.voice = null;
    this.roomOff?.();
    this.level?.destroy();
    this.level = null;
    this.renderHome();
  }

  async goHome() {
    if (this.room) return this.leaveRoom();
    this.renderHome();
  }

  async copyText(text, message) {
    try { await navigator.clipboard.writeText(text); this.toast(message); }
    catch { this.toast('Clipboard unavailable. Select and copy the invite manually.'); }
  }

  toast(message) {
    let toast = $('#toast');
    if (!toast) { toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'toast'; document.body.append(toast); }
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
  }
}
