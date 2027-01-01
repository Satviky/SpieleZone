import React, { useEffect, useMemo, useState } from "react";
import {
  createBattleshipRoom, joinBattleshipRoom, subscribeBattleshipPublic,
  subscribeOwnBattleshipPrivate, subscribePendingShot, watchBattleshipPresence, saveFleet,
  fireBattleshipShot, processIncomingBattleshipShot, completeBattleshipTurn,
  requestBattleshipRematch, resetOwnBattleshipPrivate, leaveBattleshipRoom,
} from "../../multiplayer/battleshipRooms";
import { BOARD_SIZE, FLEET, canPlaceShip, getShipCells, validateFleet } from "../../multiplayer/battleshipEngine";
import "./battleship.css";

const inviteUrl = (code) => { const url = new URL(window.location.href); url.searchParams.set("room", code); return url.toString(); };
const coord = (r, c) => `${String.fromCharCode(65 + r)}${c + 1}`;

function Grid({ title, mode, fleet, shots, incoming, onCell, disabled }) {
  const shipCells = new Map();
  FLEET.forEach((ship) => {
    const p = fleet?.[ship.id];
    if (p) getShipCells(p.row, p.col, ship.size, p.orientation).forEach(({ row, col }) => shipCells.set(`${row}-${col}`, ship.id));
  });
  return <div className="bs-grid-wrap"><div className="bs-grid-title">{title}</div><div className="bs-grid"><div className="bs-corner" />{Array.from({ length: 10 }, (_, c) => <div className="bs-axis" key={`x${c}`}>{c + 1}</div>)}{Array.from({ length: BOARD_SIZE }, (_, r) => <React.Fragment key={r}><div className="bs-axis">{String.fromCharCode(65 + r)}</div>{Array.from({ length: BOARD_SIZE }, (_, c) => {
    const key = `${r}-${c}`; const shot = shots?.[key]; const ownHit = incoming?.[key]; const ship = shipCells.get(key);
    const classes = ["bs-cell", ship && mode !== "target" ? "ship" : "", shot === "hit" || ownHit === "hit" ? "hit" : "", shot === "miss" || ownHit === "miss" ? "miss" : "", mode === "target" && !shot ? "targetable" : ""].filter(Boolean).join(" ");
    return <button key={key} type="button" className={classes} disabled={disabled || (mode === "target" && !!shot) || mode === "own"} onClick={() => onCell?.(r, c)} aria-label={`${coord(r,c)}${shot ? ` ${shot}` : ""}`} />;
  })}</React.Fragment>)}</div></div>;
}

export default function Battleship() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [name, setName] = useState(() => localStorage.getItem("sayori-player-name") || "");
  const [codeInput, setCodeInput] = useState(params.get("room") || "");
  const [session, setSession] = useState(null);
  const [pub, setPub] = useState(null);
  const [privateData, setPrivateData] = useState(null);
  const [fleet, setFleet] = useState({});
  const [selected, setSelected] = useState("carrier");
  const [orientation, setOrientation] = useState("horizontal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const role = session?.role;
  const opponentRole = role === "host" ? "guest" : "host";
  const me = pub?.players?.[role];
  const opponent = pub?.players?.[opponentRole];
  const myFleet = privateData?.fleet || fleet;
  useEffect(() => {
    if (privateData?.fleet && Object.keys(fleet).length === 0) setFleet(privateData.fleet);
  }, [privateData?.fleet, fleet]);
  const ready = !!pub?.fleetReady?.[role];
  const resolvingTurn = !!session && pub?.currentTurn === session.uid && pub?.lastResolution?.shooterUid === session.uid && ["hit", "miss"].includes(pub?.lastResolution?.result);
  const myTurn = !!session && pub?.currentTurn === session.uid && pub?.status === "playing" && !resolvingTurn;
  const myShots = pub?.shots?.[role] || {};
  const incomingShots = privateData?.incomingShotsResolved || {};

  useEffect(() => {
    if (!session) return undefined;
    const unsubPublic = subscribeBattleshipPublic(session.code, setPub, (e) => setError(e.message));
    const unsubPrivate = subscribeOwnBattleshipPrivate(session.code, session.uid, setPrivateData, (e) => setError(e.message));
    return () => { unsubPublic(); unsubPrivate(); };
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    return watchBattleshipPresence(session.code, session.role, (e) => setError(e.message));
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    return subscribePendingShot(session.code, async (pending) => {
      if (!pending || pending.targetUid !== session.uid) return;
      try { await processIncomingBattleshipShot(session.code, session.uid, pending); }
      catch (e) { setError(e.message || "Could not resolve incoming shot."); }
    }, (e) => setError(e.message));
  }, [session]);

  useEffect(() => {
    if (!session || !pub?.lastResolution || pub.lastResolution.shooterUid !== session.uid) return;
    if (pub.lastResolution.result === "duplicate") {
      setError("That coordinate was already targeted. Your turn has not changed.");
      return;
    }
    completeBattleshipTurn(session.code, session.uid).catch((e) => setError(e.message));
  }, [session, pub?.lastResolution]);

  const previousStatus = React.useRef(null);
  useEffect(() => {
    if (previousStatus.current === "finished" && pub?.status === "placing") {
      setFleet({});
      setPrivateData(null);
      setSelected("carrier");
      setOrientation("horizontal");
      resetOwnBattleshipPrivate(session.code, session.uid).catch((e) => setError(e.message));
    }
    previousStatus.current = pub?.status || null;
  }, [pub?.status, session]);

  async function run(fn) {
    setBusy(true); setError(""); setNotice("");
    try { const result = await fn(); if (result) setSession(result); }
    catch (e) { setError(e.message || "Something went wrong."); }
    finally { setBusy(false); }
  }
  function create() { localStorage.setItem("sayori-player-name", name.trim()); return run(() => createBattleshipRoom(name.trim())); }
  function join() { localStorage.setItem("sayori-player-name", name.trim()); return run(() => joinBattleshipRoom(codeInput, name.trim())); }
  function placeAt(row, col) {
    const result = canPlaceShip(fleet, selected, row, col, orientation);
    if (!result.valid) { setError(result.reason); return; }
    setError(""); setFleet((current) => ({ ...current, [selected]: { row, col, orientation } }));
    const nextShip = FLEET.find((s) => !Object.prototype.hasOwnProperty.call({ ...fleet, [selected]: true }, s.id));
    if (nextShip) setSelected(nextShip.id);
    else setNotice(`${FLEET.find((s) => s.id === selected)?.name} positioned. You can select any ship to reposition it.`);
  }
  async function confirmFleet() { await run(async () => { await saveFleet(session.code, session.uid, fleet); setNotice("Fleet confirmed. Waiting for your opponent to finish positioning."); }); }
  async function shoot(row, col) { await run(async () => { await fireBattleshipShot(session.code, session.uid, row, col); setNotice(`Shot fired at ${coord(row,col)}.`); }); }
  async function copyInvite() { try { await navigator.clipboard.writeText(inviteUrl(session.code)); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setError("Clipboard access was blocked. Copy the URL from your address bar instead."); } }
  async function leave() { await run(async () => { await leaveBattleshipRoom(session.code, session.uid); setSession(null); setPub(null); setPrivateData(null); setFleet({}); const url = new URL(window.location.href); url.searchParams.delete("room"); window.history.replaceState({}, "", url); }); }
  async function rematch() { await run(() => requestBattleshipRematch(session.code, session.uid)); setNotice("Rematch request sent."); }

  if (!session) return <main className="battleship-page"><section className="bs-panel bs-entry"><div className="bs-kicker">SPIELEZONE · SAYORI MULTIPLAYER</div><h1>Battleship</h1><p className="bs-muted">Two fleets. One ocean. Sink every opposing ship.</p><label>Your name<input value={name} maxLength={18} onChange={(e) => setName(e.target.value)} placeholder="Captain name" /></label><button className="bs-primary" disabled={busy || !name.trim()} onClick={create}>{busy ? "Creating…" : "Create room"}</button><div className="bs-or">OR JOIN A FRIEND</div><label>Six-character room code<input value={codeInput} maxLength={6} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder="ABC123" /></label><button className="bs-secondary" disabled={busy || !name.trim() || codeInput.trim().length !== 6} onClick={join}>{busy ? "Joining…" : "Join room"}</button>{error && <p className="bs-error">{error}</p>}</section></main>;
  if (!pub) return <main className="battleship-page"><section className="bs-panel"><h2>Connecting to fleet command…</h2>{error && <p className="bs-error">{error}</p>}</section></main>;
  const logs = Object.values(pub.gameLog || {}).sort((a,b) => (b.at || 0) - (a.at || 0));
  const winnerName = pub.winner === session.uid ? "You won!" : `${opponent?.name || "Your opponent"} won.`;
  const placing = pub.status === "waiting" || pub.status === "placing";
  const opponentReady = !!pub.fleetReady?.[opponentRole];
  return <main className="battleship-page"><section className="bs-panel bs-game"><header className="bs-header"><div><div className="bs-kicker">SPIELEZONE · NAVAL COMBAT</div><h1>Battleship</h1></div><button className="bs-quiet" onClick={leave}>Leave room</button></header>
    <div className="bs-roomline"><span>ROOM <strong>{session.code}</strong></span><button className="bs-copy" onClick={copyInvite}>{copied ? "Copied!" : "Copy invitation link"}</button></div>
    <div className="bs-players"><div className="bs-player"><i className={me?.connected ? "online" : "offline"}/><div><b>{me?.name || "You"} {role === "host" ? "(Host)" : "(Guest)"}</b><small>{ready ? "Fleet confirmed" : "Preparing fleet"}</small></div></div><div className="bs-player"><i className={opponent?.connected ? "online" : "offline"}/><div><b>{opponent?.name || "Waiting for opponent…"}</b><small>{!opponent ? "Share the room code" : opponentReady ? "Fleet confirmed" : "Preparing fleet"}</small></div></div></div>
    {placing && <div className="bs-placement"><div className="bs-section-head"><div><h2>Deploy your fleet</h2><p>Choose a ship, set its orientation, then select its starting cell.</p></div><button className="bs-rotate" disabled={ready || busy} onClick={() => setOrientation((v) => v === "horizontal" ? "vertical" : "horizontal")}>Rotate · {orientation}</button></div><div className="bs-fleet-list">{FLEET.map((ship) => <button key={ship.id} className={`bs-ship-choice ${selected === ship.id ? "selected" : ""} ${fleet[ship.id] ? "placed" : ""}`} disabled={ready || busy} onClick={() => setSelected(ship.id)}><span>{ship.name}</span><small>{ship.size} cells {fleet[ship.id] ? "· placed" : "· not placed"}</small></button>)}</div><Grid title="YOUR OCEAN" mode="placement" fleet={fleet} incoming={incomingShots} onCell={placeAt} disabled={ready || busy} /><div className="bs-placement-footer"><span>{Object.keys(fleet).length}/5 ships positioned</span><button className="bs-primary" disabled={busy || !validateFleet(fleet) || ready} onClick={confirmFleet}>{ready ? "Fleet confirmed" : "Confirm fleet"}</button></div>{ready && <p className="bs-muted">Your fleet is locked. Waiting for the other captain.</p>}</div>}
    {pub.status === "playing" && opponent && <><div className={`bs-turn ${myTurn ? "your-turn" : ""}`}>{myTurn ? "YOUR TURN — SELECT A TARGET" : "OPPONENT'S TURN — STAND BY"}</div><div className="bs-boards"><Grid title="OPPONENT WATERS · TARGET GRID" mode="target" shots={myShots} onCell={shoot} disabled={!myTurn || !!pub.pendingShot || busy} /><Grid title="YOUR FLEET · DEFENCE GRID" mode="own" fleet={myFleet} incoming={incomingShots} /></div><p className="bs-muted bs-hint">Your opponent's unhit ships remain hidden. Select an unmarked cell on the target grid to fire.</p></>}
    {pub.status === "playing" && !opponent && <div className="bs-result"><h2>Opponent left the room</h2><p>This battle is paused because the other captain left. Leave this room to start a new one.</p></div>}
    {pub.status === "finished" && <div className="bs-result"><div className="bs-kicker">BATTLE COMPLETE</div><h2>{winnerName}</h2><p>{pub.winner === session.uid ? "Your fleet secured the ocean." : "Your fleet has been defeated this round."}</p><button className="bs-primary" disabled={!!pub.rematch?.[role]} onClick={rematch}>{pub.rematch?.[role] ? "Rematch requested" : "Request rematch"}</button><small>{pub.rematch?.[opponentRole] ? "Your opponent also wants a rematch." : "Both captains must agree to restart."}</small></div>}
    {pub.status === "closed" && <p className="bs-error">The host has closed this room.</p>}
    {logs.length > 0 && <section className="bs-log"><h3>Battle log</h3><div>{logs.slice(0, 12).map((entry, i) => <p key={i}><b>{entry.shooter === role ? "You" : opponent?.name || "Opponent"}</b> fired at {coord(entry.row, entry.col)} — <span className={entry.result}>{entry.result}</span>{entry.sunkShip ? ` · ${FLEET.find((s) => s.id === entry.sunkShip)?.name} sunk` : ""}</p>)}</div></section>}
    {(error || notice) && <p className={error ? "bs-error" : "bs-notice"}>{error || notice}</p>}
  </section></main>;
}
