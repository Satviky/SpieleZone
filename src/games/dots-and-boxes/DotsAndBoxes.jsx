import React, { useEffect, useMemo, useState } from "react";
import {
  createDotsAndBoxesRoom,
  hostApplyDotsAndBoxesMove,
  hostStartDotsAndBoxes,
  joinDotsAndBoxesRoom,
  leaveDotsAndBoxesRoom,
  requestDotsAndBoxesMove,
  subscribeToDotsAndBoxesRoom,
} from "../../multiplayer/dotsAndBoxesRooms";
import "./dots-and-boxes.css";

const objectValues = (value) => (value && typeof value === "object" ? Object.values(value) : []);
const inviteUrl = (code) => {
  const url = new URL(window.location.href);
  url.searchParams.set("game", "dots-and-boxes");
  url.searchParams.set("room", code);
  return url.toString();
};

export default function DotsAndBoxes() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [name, setName] = useState(() => localStorage.getItem("sayori-player-name") || "");
  const [codeInput, setCodeInput] = useState(() => params.get("room") || "");
  const [session, setSession] = useState(null);
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!session) return undefined;
    return subscribeToDotsAndBoxesRoom(session.code, setRoom, (e) => setError(e?.message || "Couldn't sync the room."));
  }, [session]);

  // The host browser is the room's move arbiter. Every client can submit a request;
  // only the host applies a validated move to the authoritative board.
const applyingMoveRef = React.useRef(null);

  useEffect(() => {
    if (!session || !room || room.hostUid !== session.uid || room.phase !== "playing") return undefined;

    const pending = Object.entries(room.moveRequests || {})
      .filter(([, move]) => move?.uid === room.currentPlayerUid)
      .sort((a, b) => Number(a[1]?.createdAt || 0) - Number(b[1]?.createdAt || 0));

    if (!pending.length) return undefined;

    const [moveId] = pending[0];
    if (applyingMoveRef.current === moveId) return undefined;

    applyingMoveRef.current = moveId;
    hostApplyDotsAndBoxesMove(session.code, session.uid, moveId)
      .catch((e) => setError(e?.message || "Couldn't apply that move."))
      .finally(() => {
        if (applyingMoveRef.current === moveId) {
          applyingMoveRef.current = null;
        }
      });

    return undefined;
  }, [session, room]);

  const players = useMemo(() => objectValues(room?.players).sort((a, b) => Number(a.joinedAt || 0) - Number(b.joinedAt || 0)), [room?.players]);
  const order = room?.playerOrder || players.map((p) => p.uid);
  const isHost = Boolean(session && room?.hostUid === session.uid);
  const currentPlayer = players.find((p) => p.uid === room?.currentPlayerUid);
  const scores = room?.scores || {};
  const board = room?.board || { horizontal: {}, vertical: {}, boxes: {} };

  async function run(action, success) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); if (success) setNotice(success); }
    catch (e) { setError(e?.message || "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }
  async function createRoom() {
    if (!name.trim()) return;
    localStorage.setItem("sayori-player-name", name.trim());
    await run(async () => setSession(await createDotsAndBoxesRoom(name.trim())));
  }
  async function joinRoom() {
    if (!name.trim()) return;
    localStorage.setItem("sayori-player-name", name.trim());
    await run(async () => setSession(await joinDotsAndBoxesRoom(codeInput, name.trim())));
  }
  async function play(orientation, row, col) {
    if (!session || busy || room?.currentPlayerUid !== session.uid || room?.phase !== "playing") return;
    await run(() => requestDotsAndBoxesMove(session.code, session.uid, orientation, row, col));
  }
  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteUrl(session.code)); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { setError(`Couldn't copy automatically. Room code: ${session.code}`); }
  }
  async function leave() {
    if (!session) return;
    await run(async () => {
      await leaveDotsAndBoxesRoom(session.code, session.uid);
      setSession(null); setRoom(null);
      const url = new URL(window.location.href); url.searchParams.delete("room"); url.searchParams.delete("game"); window.history.replaceState({}, "", url);
    });
  }

  if (!session) return (
    <main className="dab-page"><section className="dab-panel dab-entry">
      <div className="dab-eyebrow">SAYORI PARTY GAMES · MULTIPLAYER</div>
      <h1>Dots <span>&amp;</span> Boxes</h1>
      <p className="dab-muted">Claim lines, complete boxes, and score points. 2–8 players.</p>
      <label className="dab-label">Your name<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Enter your display name" /></label>
      <button className="dab-primary" disabled={busy || !name.trim()} onClick={createRoom}>{busy ? "Creating…" : "Create room"}</button>
      <div className="dab-or">OR JOIN A FRIEND</div>
      <label className="dab-label">Six-character room code<input value={codeInput} maxLength={6} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder="ABC234" /></label>
      <button className="dab-secondary" disabled={busy || !name.trim() || codeInput.trim().length !== 6} onClick={joinRoom}>Join room</button>
      {error && <p className="dab-error">{error}</p>}
    </section></main>
  );

  if (!room) return <main className="dab-page"><section className="dab-panel"><p>Connecting to room…</p>{error && <p className="dab-error">{error}</p>}</section></main>;

  return <main className="dab-page"><section className="dab-shell">
    <header className="dab-header"><div><div className="dab-eyebrow">SAYORI PARTY GAMES</div><h1>Dots <span>&amp;</span> Boxes</h1></div><div className="dab-room-code"><small>ROOM CODE</small><strong>{session.code}</strong><button onClick={copyInvite}>{copied ? "Copied!" : "Copy invite"}</button></div></header>
    <div className="dab-layout"><aside className="dab-panel dab-sidebar">
      <h2>Players <small>{players.length}/8</small></h2>
      <div className="dab-player-list">{players.map((p, i) => <div className={`dab-player ${p.uid === room.currentPlayerUid && room.phase === "playing" ? "is-turn" : ""}`} key={p.uid}><span className="dab-player-dot" style={{ "--player-color": `var(--dab-p${i % 8})` }} /> <span className="dab-player-name">{p.name}{p.uid === session.uid ? " (you)" : ""}</span><b>{scores[p.uid] || 0}</b></div>)}</div>
      {room.phase === "lobby" && <><p className="dab-muted">Share the room code. The host can start once at least two players have joined.</p>{isHost ? <button className="dab-primary" disabled={busy || players.length < 2} onClick={() => run(() => hostStartDotsAndBoxes(session.code, session.uid))}>Start game</button> : <p className="dab-waiting">Waiting for the host to start…</p>}</>}
      {room.phase === "playing" && <div className="dab-turn"><small>CURRENT TURN</small><strong>{currentPlayer?.name || "Player"}{room.currentPlayerUid === session.uid ? " · Your turn" : ""}</strong></div>}
      {room.phase === "finished" && <div className="dab-finished"><strong>{(room.winnerUids || []).length > 1 ? "It's a tie!" : `${players.find((p) => p.uid === room.winnerUids?.[0])?.name || "Winner"} wins!`}</strong><span>All 36 boxes have been claimed.</span></div>}
      <button className="dab-quiet" onClick={leave}>Leave room</button>
    </aside>
    <section className="dab-panel dab-game"><div className="dab-game-top"><div><h2>Game board</h2><p className="dab-muted">Choose an unclaimed line when it’s your turn.</p></div><span className="dab-board-size">7 × 7 DOTS</span></div>
      <div className="dab-board-wrap"><div className="dab-board" role="group" aria-label="Dots and Boxes board">
        {Array.from({ length: 36 }, (_, index) => { const r = Math.floor(index / 6), c = index % 6, owner = board.boxes?.[`${r}-${c}`], playerIndex = order.indexOf(owner); return <div key={`b-${r}-${c}`} className="dab-box" style={{ "--box-color": owner ? `var(--dab-p${Math.max(0, playerIndex) % 8})` : "transparent", gridRow: r * 2 + 2, gridColumn: c * 2 + 2 }} />; })}
        {Array.from({ length: 42 }, (_, index) => { const r = Math.floor(index / 6), c = index % 6, key = `${r}-${c}`, owner = board.horizontal?.[key], disabled = Boolean(owner) || room.phase !== "playing" || room.currentPlayerUid !== session.uid || busy; return <button key={`h-${key}`} className={`dab-line dab-horizontal ${owner ? "claimed" : ""}`} style={{ gridRow: r * 2 + 1, gridColumn: c * 2 + 2, "--line-color": owner ? `var(--dab-p${Math.max(0, order.indexOf(owner)) % 8})` : "" }} disabled={disabled} aria-label={`Horizontal line ${r + 1}, ${c + 1}${owner ? " claimed" : " available"}`} onClick={() => play("horizontal", r, c)} />; })}
        {Array.from({ length: 42 }, (_, index) => { const r = Math.floor(index / 7), c = index % 7, key = `${r}-${c}`, owner = board.vertical?.[key], disabled = Boolean(owner) || room.phase !== "playing" || room.currentPlayerUid !== session.uid || busy; return <button key={`v-${key}`} className={`dab-line dab-vertical ${owner ? "claimed" : ""}`} style={{ gridRow: r * 2 + 2, gridColumn: c * 2 + 1, "--line-color": owner ? `var(--dab-p${Math.max(0, order.indexOf(owner)) % 8})` : "" }} disabled={disabled} aria-label={`Vertical line ${r + 1}, ${c + 1}${owner ? " claimed" : " available"}`} onClick={() => play("vertical", r, c)} />; })}
        {Array.from({ length: 49 }, (_, index) => <span key={`d-${index}`} className="dab-dot" style={{ gridRow: Math.floor(index / 7) * 2 + 1, gridColumn: (index % 7) * 2 + 1 }} />)}
      </div></div>
      {room.phase === "lobby" && <p className="dab-board-message">The board is ready. Waiting for the host to start.</p>}
      {room.phase === "playing" && <p className="dab-board-message">{room.currentPlayerUid === session.uid ? "Your turn — select any available line." : `Waiting for ${currentPlayer?.name || "the next player"}…`}</p>}
      {room.phase === "finished" && <p className="dab-board-message">Game over · {Object.keys(board.boxes || {}).length}/36 boxes claimed.</p>}
    </section></div>
    {notice && <p className="dab-notice">{notice}</p>}{error && <p className="dab-error">{error}</p>}
    <footer className="dab-footer">Complete a box to score 1 point and keep your turn. Highest score wins.</footer>
  </section></main>;
}
