import React, { useEffect, useMemo, useState } from "react";
import {
  castNamePlaceAnimalThingVote,
  createNamePlaceAnimalThingRoom,
  DEFAULT_CATEGORIES,
  hostFinalizeNamePlaceAnimalThingRound,
  hostFinishNamePlaceAnimalThingGame,
  hostStartNamePlaceAnimalThingReview,
  hostStartNamePlaceAnimalThingRound,
  isNamePlaceAnimalThingReviewComplete,
  joinNamePlaceAnimalThingRoom,
  leaveNamePlaceAnimalThingRoom,
  submitNamePlaceAnimalThingAnswers,
  subscribeToNamePlaceAnimalThingRoom,
} from "../../multiplayer/namePlaceAnimalThingRooms";
import "./name-place-animal-thing.css";

const inviteUrl = (code) => {
  const url = new URL(window.location.href);
  url.searchParams.set("game", "name-place-animal-thing");
  url.searchParams.set("room", code);
  return url.toString();
};

const objectValues = (value) => (value && typeof value === "object" ? Object.values(value) : []);

export default function NamePlaceAnimalThing() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [name, setName] = useState(() => localStorage.getItem("sayori-player-name") || "");
  const [codeInput, setCodeInput] = useState(() => params.get("room") || "");
  const [session, setSession] = useState(null);
  const [room, setRoom] = useState(null);
  const [answers, setAnswers] = useState({ name: "", place: "", animal: "", thing: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!session) return undefined;
    return subscribeToNamePlaceAnimalThingRoom(
      session.code,
      setRoom,
      (subscriptionError) => setError(subscriptionError?.message || "Couldn't sync the room.")
    );
  }, [session]);

  const players = useMemo(
    () => objectValues(room?.players).sort((a, b) => Number(a.joinedAt || 0) - Number(b.joinedAt || 0)),
    [room?.players]
  );
  const categories = room?.categories || DEFAULT_CATEGORIES;
  const isHost = Boolean(session && room?.hostUid === session.uid);
  const mySubmission = session ? room?.submissions?.[session.uid] : null;
  const submittedCount = Object.keys(room?.submissions || {}).length;
  const allSubmitted = players.length >= 2 && submittedCount === players.length;
  const reviewComplete = room ? isNamePlaceAnimalThingReviewComplete(room) : false;
  const myReviews = session ? room?.reviews?.[session.uid] || {} : {};
  const myReviewCount = players.reduce((total, owner) => {
    if (owner.uid === session?.uid) return total;
    return total + categories.filter((category) => {
      const answer = room?.submissions?.[owner.uid]?.answers?.[category.id];
      return String(answer || "").trim() && myReviews?.[owner.uid]?.[category.id];
    }).length;
  }, 0);
  const myReviewTotal = players.reduce((total, owner) => {
    if (owner.uid === session?.uid) return total;
    return total + categories.filter((category) => String(room?.submissions?.[owner.uid]?.answers?.[category.id] || "").trim()).length;
  }, 0);

  async function run(action, successMessage) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (successMessage) setNotice(successMessage);
    } catch (actionError) {
      setError(actionError?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function createRoom() {
    if (!name.trim()) return;
    localStorage.setItem("sayori-player-name", name.trim());
    await run(async () => setSession(await createNamePlaceAnimalThingRoom(name.trim())));
  }

  async function joinRoom() {
    if (!name.trim()) return;
    localStorage.setItem("sayori-player-name", name.trim());
    await run(async () => setSession(await joinNamePlaceAnimalThingRoom(codeInput, name.trim())));
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl(session.code));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      setError("Couldn't copy automatically. Copy the room code instead: " + session.code);
    }
  }

  async function leaveRoom() {
    if (session) {
      await run(async () => {
        await leaveNamePlaceAnimalThingRoom(session.code, session.uid);
        setSession(null);
        setRoom(null);
        setAnswers({ name: "", place: "", animal: "", thing: "" });
        const url = new URL(window.location.href);
        url.searchParams.delete("room");
        url.searchParams.delete("game");
        window.history.replaceState({}, "", url);
      });
    }
  }

  async function submitAnswers() {
    await run(
      () => submitNamePlaceAnimalThingAnswers(session.code, session.uid, answers),
      "Your answer sheet is locked. No edits after submission!"
    );
  }

  async function vote(ownerUid, categoryId, voteValue) {
    await run(() => castNamePlaceAnimalThingVote(session.code, session.uid, ownerUid, categoryId, voteValue));
  }

  if (!session) {
    return (
      <main className="npat-page">
        <section className="npat-panel npat-entry">
          <div className="npat-eyebrow">SAYORI PARTY GAMES · MULTIPLAYER</div>
          <div className="npat-logo" aria-hidden="true">N·P·A·T</div>
          <h1>Name Place Animal Thing</h1>
          <p className="npat-muted">One letter. Four categories. Everyone's the judge.</p>
          <label className="npat-label">
            Your name
            <input value={name} maxLength={24} onChange={(event) => setName(event.target.value)} placeholder="Enter your display name" />
          </label>
          <button className="npat-primary" disabled={busy || !name.trim()} onClick={createRoom}>
            {busy ? "Creating room…" : "Create room"}
          </button>
          <div className="npat-or"><span>OR JOIN A FRIEND</span></div>
          <label className="npat-label">
            Six-character room code
            <input value={codeInput} maxLength={6} onChange={(event) => setCodeInput(event.target.value.toUpperCase())} placeholder="ABC123" />
          </label>
          <button className="npat-secondary" disabled={busy || !name.trim() || codeInput.trim().length !== 6} onClick={joinRoom}>
            {busy ? "Joining room…" : "Join room"}
          </button>
          <p className="npat-muted npat-small">2–8 players · No downloads · Bring your questionable spelling</p>
          {error && <p className="npat-error">{error}</p>}
        </section>
      </main>
    );
  }

  if (!room) {
    return <main className="npat-page"><section className="npat-panel"><h2>Connecting to room…</h2>{error && <p className="npat-error">{error}</p>}</section></main>;
  }

  const phase = room.phase || "lobby";
  const scoreRows = players
    .map((player) => ({ ...player, score: Number(room.scores?.[player.uid] || 0) }))
    .sort((a, b) => b.score - a.score);

  return (
    <main className="npat-page">
      <section className="npat-panel npat-game">
        <header className="npat-header">
          <div>
            <div className="npat-eyebrow">SAYORI PARTY GAMES</div>
            <h1>Name Place Animal Thing</h1>
          </div>
          <button className="npat-quiet" onClick={leaveRoom} disabled={busy}>Leave room</button>
        </header>

        <div className="npat-roombar">
          <span>ROOM <strong>{session.code}</strong></span>
          <button className="npat-copy" onClick={copyInvite}>{copied ? "Copied!" : "Copy invite link"}</button>
          <span className="npat-player-count">{players.length}/8 PLAYERS</span>
        </div>

        <div className="npat-player-strip">
          {players.map((player) => (
            <div className={`npat-player-chip ${player.uid === session.uid ? "is-you" : ""}`} key={player.uid}>
              <span className={`npat-presence ${player.online ? "online" : "offline"}`} />
              <span>{player.name || "Player"}{player.uid === session.uid ? " (you)" : ""}</span>
              {player.uid === room.hostUid && <small>HOST</small>}
            </div>
          ))}
        </div>

        {phase === "lobby" && (
          <section className="npat-stage">
            <div className="npat-stage-icon">✎</div>
            <h2>Gather your gang</h2>
            <p className="npat-muted">Share the invite link. The host can start once at least two players are here.</p>
            <div className="npat-category-preview">
              {categories.map((category) => <span key={category.id}>{category.label}</span>)}
            </div>
            {isHost ? (
              <button className="npat-primary" disabled={busy || players.length < 2} onClick={() => run(() => hostStartNamePlaceAnimalThingRound(session.code, session.uid))}>
                {busy ? "Starting…" : "Start first round"}
              </button>
            ) : <p className="npat-waiting">Waiting for the host to start…</p>}
          </section>
        )}

        {phase === "answering" && (
          <section className="npat-stage">
            <div className="npat-roundline"><span>ROUND {room.roundNumber}</span><span>ANSWERING</span></div>
            <div className="npat-letter-card"><span>YOUR LETTER</span><strong>{room.letter}</strong></div>
            {mySubmission ? (
              <div className="npat-locked-card">
                <div className="npat-lock">✓</div>
                <h2>Sheet submitted!</h2>
                <p>Your answers are locked. Waiting for everyone else.</p>
                <div className="npat-answer-preview">
                  {categories.map((category) => <div key={category.id}><small>{category.label}</small><strong>{mySubmission.answers?.[category.id] || "—"}</strong></div>)}
                </div>
              </div>
            ) : (
              <>
                <p className="npat-muted">Fill in an answer for each category starting with <strong>{room.letter}</strong>. You can leave a category blank.</p>
                <div className="npat-answer-form">
                  {categories.map((category) => (
                    <label className="npat-label" key={category.id}>
                      {category.label}
                      <input
                        value={answers[category.id] || ""}
                        maxLength={40}
                        onChange={(event) => setAnswers((current) => ({ ...current, [category.id]: event.target.value }))}
                        placeholder={`${room.letter}…`}
                      />
                    </label>
                  ))}
                </div>
                <button className="npat-primary" disabled={busy} onClick={submitAnswers}>{busy ? "Submitting…" : "Lock and submit answers"}</button>
              </>
            )}
            <div className="npat-progress"><span>{submittedCount} of {players.length} submitted</span><div><i style={{ width: `${players.length ? (submittedCount / players.length) * 100 : 0}%` }} /></div></div>
            {isHost && allSubmitted && <button className="npat-secondary" disabled={busy} onClick={() => run(() => hostStartNamePlaceAnimalThingReview(session.code, session.uid))}>Everyone submitted · Open voting</button>}
            {isHost && !allSubmitted && <p className="npat-waiting">You can open voting when every player has submitted.</p>}
            {!isHost && allSubmitted && <p className="npat-waiting">Everyone submitted. Waiting for the host to open voting…</p>}
          </section>
        )}

        {phase === "reviewing" && (
          <section className="npat-stage">
            <div className="npat-roundline"><span>ROUND {room.roundNumber}</span><span>PLAYER REVIEW</span></div>
            <h2>Time to judge 👀</h2>
            <p className="npat-muted">Review every other player's non-empty answers. You cannot vote on your own sheet. Votes lock once cast.</p>
            <div className="npat-progress"><span>Your reviews: {myReviewCount} / {myReviewTotal}</span><div><i style={{ width: `${myReviewTotal ? (myReviewCount / myReviewTotal) * 100 : 100}%` }} /></div></div>
            <div className="npat-review-list">
              {players.filter((player) => player.uid !== session.uid).map((player) => (
                <article className="npat-review-card" key={player.uid}>
                  <h3>{player.name}'s sheet</h3>
                  {categories.map((category) => {
                    const answer = String(room.submissions?.[player.uid]?.answers?.[category.id] || "").trim();
                    const existingVote = myReviews?.[player.uid]?.[category.id];
                    return (
                      <div className="npat-review-row" key={category.id}>
                        <div className="npat-review-answer"><small>{category.label}</small><strong>{answer || "No answer"}</strong></div>
                        {answer ? (
                          <div className="npat-vote-actions">
                            {existingVote ? <span className={`npat-voted ${existingVote}`}>{existingVote === "valid" ? "✓ Valid" : "✕ Invalid"} · locked</span> : <>
                              <button className="npat-vote-valid" disabled={busy} onClick={() => vote(player.uid, category.id, "valid")}>✓ Valid</button>
                              <button className="npat-vote-invalid" disabled={busy} onClick={() => vote(player.uid, category.id, "invalid")}>✕ Invalid</button>
                            </>}
                          </div>
                        ) : <span className="npat-no-vote">No vote needed</span>}
                      </div>
                    );
                  })}
                </article>
              ))}
            </div>
            {isHost ? (
              <button className="npat-primary" disabled={busy || !reviewComplete} onClick={() => run(() => hostFinalizeNamePlaceAnimalThingRound(session.code, session.uid))}>
                {busy ? "Calculating…" : reviewComplete ? "All reviews complete · Show results" : "Waiting for all reviews"}
              </button>
            ) : <p className="npat-waiting">Waiting for everyone to finish reviewing. The host will reveal the results.</p>}
            {error && <p className="npat-error">{error}</p>}
          </section>
        )}

        {(phase === "results" || phase === "finished") && (
          <section className="npat-stage">
            <div className="npat-roundline"><span>ROUND {room.roundNumber} RESULTS</span><span>{phase === "finished" ? "GAME OVER" : "SCOREBOARD"}</span></div>
            <h2>{phase === "finished" ? "Final leaderboard" : "Round complete!"}</h2>
            <div className="npat-scoreboard">
              {scoreRows.map((player, index) => (
                <div className={`npat-score-row ${player.uid === session.uid ? "is-you" : ""}`} key={player.uid}>
                  <span className="npat-rank">{index + 1}</span>
                  <strong>{player.name}{player.uid === session.uid ? " (you)" : ""}</strong>
                  <b>{player.score} pts</b>
                </div>
              ))}
            </div>
            <div className="npat-result-details">
              <h3>Answer breakdown</h3>
              {players.map((player) => {
                const result = room.roundResults?.[player.uid];
                if (!result) return null;
                return (
                  <article className="npat-result-player" key={player.uid}>
                    <header><strong>{player.name}</strong><b>+{result.roundScore} pts</b></header>
                    {categories.map((category) => {
                      const item = result.categories?.[category.id];
                      if (!item) return null;
                      return (
                        <div className="npat-result-answer" key={category.id}>
                          <span>{category.label}</span>
                          <strong>{item.answer || "—"}</strong>
                          <span className={item.approved ? "npat-good" : "npat-bad"}>{item.approved ? `${item.duplicate ? "Duplicate · 5" : "Valid · 10"} pts` : "Not approved · 0 pts"}</span>
                          {item.answer && <small>{item.validVotes} valid / {item.invalidVotes} invalid</small>}
                        </div>
                      );
                    })}
                  </article>
                );
              })}
            </div>
            {phase === "results" && isHost && (
              <div className="npat-result-actions">
                <button className="npat-primary" disabled={busy} onClick={() => run(() => hostStartNamePlaceAnimalThingRound(session.code, session.uid))}>Next round</button>
                <button className="npat-secondary" disabled={busy} onClick={() => run(() => hostFinishNamePlaceAnimalThingGame(session.code, session.uid))}>Finish game</button>
              </div>
            )}
            {phase === "results" && !isHost && <p className="npat-waiting">Waiting for the host to start another round or finish the game…</p>}
            {phase === "finished" && <p className="npat-waiting">The host has finished the game. GG!</p>}
          </section>
        )}

        {notice && <p className="npat-notice">{notice}</p>}
        {error && <p className="npat-error">{error}</p>}
        <footer className="npat-footer">Majority rules · Unique answer: 10 pts · Duplicate answer: 5 pts</footer>
      </section>
    </main>
  );
}
