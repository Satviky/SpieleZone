import React, { useEffect, useMemo, useState } from "react";
// import {
//   auth,
// } from "../../multiplayer/firebase";
import {
  createConnectFourRoom,
  joinConnectFourRoom,
  subscribeToRoom,
  sendMove,
  listenForMoveRequests,
  hostApplyMove,
  requestRematch,
  hostCheckRematch,
  leaveConnectFourRoom,
} from "../../multiplayer/connectFourRooms";
import "./connect-four.css";

const getInviteUrl = (code) => {
  const url = new URL(window.location.href);
  url.searchParams.set("game", "connect-four");
  url.searchParams.set("room", code);
  return url.toString();
};

export default function SayoriConnectFour() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [name, setName] = useState(() => localStorage.getItem("sayori-player-name") || "");
  const [codeInput, setCodeInput] = useState(params.get("room") || "");
  const [session, setSession] = useState(null);
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // const player = session && room
  //   ? (session.role === "host" ? room.host : room.guest)
  //   : null;
  const opponent = session && room
    ? (session.role === "host" ? room.guest : room.host)
    : null;
  const color = session?.role === "host" ? "red" : "yellow";

  useEffect(() => {
    if (!session) return undefined;
    return subscribeToRoom(session.code, setRoom, (err) => setError(err.message));
  }, [session]);

  useEffect(() => {
    if (!session || session.role !== "host") return undefined;
    return listenForMoveRequests(session.code, (request) => hostApplyMove(session.code, request));
  }, [session]);

  useEffect(() => {
    if (!session || session.role !== "host") return undefined;
    const timer = window.setInterval(() => hostCheckRematch(session.code), 700);
    return () => window.clearInterval(timer);
  }, [session]);

  useEffect(() => {
    if (room?.status === "closed") setError("The host has closed this room.");
  }, [room?.status]);

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (result) setSession(result);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate() {
    localStorage.setItem("sayori-player-name", name.trim());
    await run(() => createConnectFourRoom(name.trim()));
  }

  async function handleJoin() {
    localStorage.setItem("sayori-player-name", name.trim());
    await run(() => joinConnectFourRoom(codeInput, name.trim()));
  }

  async function play(column) {
    if (!session || !room?.game || room.game.status !== "playing") return;
    if (room.game.turn !== color || !opponent) return;
    await sendMove(session.code, session.uid, column);
  }

  async function copyInvite() {
    await navigator.clipboard.writeText(getInviteUrl(session.code));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function leave() {
    if (session) await leaveConnectFourRoom(session.code, session.uid);
    setSession(null);
    setRoom(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    url.searchParams.delete("game");
    window.history.replaceState({}, "", url);
  }

  if (!session) {
    return (
      <main className="sayori-c4">
        <section className="c4-panel c4-entry">
          <div className="c4-kicker">SAYORI MULTIPLAYER</div>
          <h1>Connect Four</h1>
          <p className="c4-muted">Two players. One board. Four in a row wins.</p>
          <label className="c4-label">
            Your name
            <input value={name} maxLength={18} onChange={(e) => setName(e.target.value)} placeholder="Enter a display name" />
          </label>
          <button className="c4-primary" disabled={busy || !name.trim()} onClick={handleCreate}>
            {busy ? "Creating..." : "Create room"}
          </button>
          <div className="c4-or"><span>OR JOIN A FRIEND</span></div>
          <label className="c4-label">
            Room code
            <input value={codeInput} maxLength={6} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder="ABC123" />
          </label>
          <button className="c4-secondary" disabled={busy || !name.trim() || codeInput.trim().length !== 6} onClick={handleJoin}>
            {busy ? "Joining..." : "Join room"}
          </button>
          {error && <p className="c4-error">{error}</p>}
          <p className="c4-footnote">Share the room code or invitation link with one friend.</p>
        </section>
      </main>
    );
  }

  if (!room) {
    return <main className="sayori-c4"><section className="c4-panel"><h2>Connecting to room...</h2>{error && <p className="c4-error">{error}</p>}</section></main>;
  }

  const game = room.game || {};
  const isMyTurn = game.turn === color && game.status === "playing";
  const resultText = game.winner
    ? `${game.winner === "red" ? room.host?.name : room.guest?.name} wins!`
    : game.draw ? "It's a draw!" : isMyTurn ? "Your turn" : "Waiting for opponent's move";

  return (
    <main className="sayori-c4">
      <section className="c4-panel c4-game">
        <header className="c4-game-header">
          <div><div className="c4-kicker">SAYORI MULTIPLAYER</div><h1>Connect Four</h1></div>
          <button className="c4-quiet" onClick={leave}>Leave room</button>
        </header>
        <div className="c4-roomline">
          <span>ROOM <strong>{session.code}</strong></span>
          <button className="c4-copy" onClick={copyInvite}>{copied ? "Copied!" : "Copy invite link"}</button>
        </div>
        <div className="c4-players">
          <div className={`c4-player ${game.turn === "red" && game.status === "playing" ? "active" : ""}`}>
            <span className="c4-disc red" /><div><strong>{room.host?.name || "Host"}</strong><small>Red · Host</small></div>
          </div>
          <div className={`c4-player ${game.turn === "yellow" && game.status === "playing" ? "active" : ""}`}>
            <span className="c4-disc yellow" /><div><strong>{room.guest?.name || "Waiting for friend..."}</strong><small>Yellow · Guest</small></div>
          </div>
        </div>
        <div className="c4-status">{room.status === "waiting" ? "Waiting for a second player to join..." : resultText}</div>
        <div className="c4-board" role="group" aria-label="Connect Four board">
          {Array.from({ length: 7 }, (_, col) => (
            <button key={col} className="c4-column" disabled={!isMyTurn || room.status !== "playing" || !room.guest} onClick={() => play(col)} aria-label={`Drop disc in column ${col + 1}`}>
              {Array.from({ length: 6 }, (_, row) => {
                const value = game.board?.[row]?.[col];
                return <span key={row} className={`c4-cell ${value || ""}`} />;
              })}
            </button>
          ))}
        </div>
        {game.status === "finished" && (
          <button
            className="c4-primary c4-rematch"
            disabled={!!room.rematch?.[session.role]}
            onClick={() => run(() => requestRematch(session.code, session.uid))}
          >
            {room.rematch?.[session.role] ? "Request sent!" : "Request rematch"}
          </button>
        )}

        {room.rematch?.[session.role] && (
          <p className="c4-muted">Rematch requested. Waiting for your friend...</p>
        )}

        {room.rematch?.[session.role === "host" ? "guest" : "host"] && (
          <p className="c4-muted">Your opponent wants a rematch!</p>
        )}
      </section>
    </main>
  );
}
