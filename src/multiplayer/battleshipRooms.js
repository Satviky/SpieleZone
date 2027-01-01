import { ref, get, set, update, runTransaction, onValue, onDisconnect, push } from "firebase/database";
import { db, ensureAnonymousAuth } from "./firebase";
import { validateFleet, resolveShot } from "./battleshipEngine";

const ROOT = "sayoriBattleship/rooms";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeBattleshipCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
const roomPath = (code) => `${ROOT}/${code}`;
const playerRole = (room, uid) => room?.public?.players?.host?.uid === uid ? "host" : room?.public?.players?.guest?.uid === uid ? "guest" : null;

export async function createBattleshipRoom(name) {
  const user = await ensureAnonymousAuth();
  for (let i = 0; i < 10; i++) {
    const code = makeBattleshipCode();
    const target = ref(db, roomPath(code));
    const exists = await get(ref(db, `${roomPath(code)}/public`));
    if (exists.exists()) continue;
    const room = {
      code,
      createdAt: Date.now(),
      public: {
        status: "waiting",
        players: { host: { uid: user.uid, name: name || "Player 1", connected: true }, guest: null },
        fleetReady: { host: false, guest: false },
        currentTurn: null,
        pendingShot: null,
        lastResolution: null,
        shots: { host: {}, guest: {} },
        gameLog: {},
        winner: null,
        rematch: { host: false, guest: false },
      },
      private: { [user.uid]: { fleet: null, incomingShots: {}, incomingShotsResolved: {} } },
    };
    try {
      await set(target, room);
      await onDisconnect(ref(db, `${roomPath(code)}/public/players/host/connected`)).set(false);
      return { code, role: "host", uid: user.uid };
    } catch (error) {
      if (error?.code !== "PERMISSION_DENIED" && error?.code !== "permission_denied") throw error;
    }
  }
  throw new Error("Couldn't find an available room code. Please try again.");
}

export async function joinBattleshipRoom(rawCode, name) {
  const user = await ensureAnonymousAuth();
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error("Enter a valid six-character room code.");
  const snapshot = await get(ref(db, `${roomPath(code)}/public`));
  if (!snapshot.exists()) throw new Error("Room not found.");
  const pub = snapshot.val();
  if (pub.players?.host?.uid === user.uid) return { code, role: "host", uid: user.uid };
  if (pub.players?.guest?.uid === user.uid) return { code, role: "guest", uid: user.uid };
  if (pub.status !== "waiting" || pub.players?.guest) throw new Error("This room is no longer available.");
  const guestRef = ref(db, `${roomPath(code)}/public/players/guest`);
  const joined = await runTransaction(guestRef, (current) => current === null ? { uid: user.uid, name: name || "Player 2", connected: true } : undefined, { applyLocally: false });
  if (!joined.committed) throw new Error("Someone has already joined this room.");
  await set(ref(db, `${roomPath(code)}/private/${user.uid}`), { fleet: null, incomingShots: {}, incomingShotsResolved: {} });
  await set(ref(db, `${roomPath(code)}/public/status`), "placing");
  await onDisconnect(ref(db, `${roomPath(code)}/public/players/guest/connected`)).set(false);
  return { code, role: "guest", uid: user.uid };
}

export function subscribeBattleshipPublic(code, callback, onError) {
  return onValue(ref(db, `${roomPath(code)}/public`), (snap) => callback(snap.exists() ? snap.val() : null), onError);
}
export function subscribeOwnBattleshipPrivate(code, uid, callback, onError) {
  return onValue(ref(db, `${roomPath(code)}/private/${uid}`), (snap) => callback(snap.exists() ? snap.val() : null), onError);
}
export function subscribePendingShot(code, callback, onError) {
  return onValue(ref(db, `${roomPath(code)}/public/pendingShot`), (snap) => callback(snap.val()), onError);
}

export function watchBattleshipPresence(code, role, onError) {
  const presenceRef = ref(db, `${roomPath(code)}/public/players/${role}/connected`);
  return onValue(ref(db, ".info/connected"), async (snapshot) => {
    if (snapshot.val() !== true) return;
    try {
      await onDisconnect(presenceRef).set(false);
      await set(presenceRef, true);
    } catch (error) {
      onError?.(error);
    }
  }, onError);
}

export async function saveFleet(code, uid, fleet) {
  if (!validateFleet(fleet)) throw new Error("Your fleet placement is incomplete or invalid.");
  await set(ref(db, `${roomPath(code)}/private/${uid}/fleet`), fleet);
  const pubSnap = await get(ref(db, `${roomPath(code)}/public`));
  const pub = pubSnap.val();
  const role = playerRole({ public: pub }, uid);
  if (!role) throw new Error("You are not a player in this room.");
  await set(ref(db, `${roomPath(code)}/public/fleetReady/${role}`), true);
  const fresh = (await get(ref(db, `${roomPath(code)}/public`))).val();
  if (fresh?.fleetReady?.host && fresh?.fleetReady?.guest && !fresh.currentTurn) {
    const first = Math.random() < 0.5 ? fresh.players.host.uid : fresh.players.guest.uid;
    await update(ref(db, `${roomPath(code)}/public`), { status: "playing", currentTurn: first });
  }
}

export async function fireBattleshipShot(code, uid, row, col) {
  const publicRef = ref(db, `${roomPath(code)}/public`);
  const snap = await get(publicRef);
  const pub = snap.val();
  if (!pub || pub.status !== "playing" || pub.currentTurn !== uid) throw new Error("It isn't your turn.");
  if (pub.lastResolution?.shooterUid === uid && ["hit", "miss"].includes(pub.lastResolution.result)) throw new Error("Your previous shot is still being finalized.");
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row > 9 || col < 0 || col > 9) throw new Error("Invalid coordinate.");
  const role = playerRole({ public: pub }, uid);
  const targetRole = role === "host" ? "guest" : "host";
  if (!role || pub.shots?.[role]?.[`${row}-${col}`]) throw new Error("That coordinate has already been targeted.");
  if (pub.pendingShot) throw new Error("A shot is already being resolved.");
  const request = { id: push(ref(db, `${roomPath(code)}/public/shotIds`)).key, shooterUid: uid, shooterRole: role, targetUid: pub.players[targetRole].uid, row, col, createdAt: Date.now() };
  const tx = await runTransaction(ref(db, `${roomPath(code)}/public/pendingShot`), (current) => current === null ? request : undefined, { applyLocally: false });
  if (!tx.committed) throw new Error("Another shot is already being processed.");
}

export async function processIncomingBattleshipShot(code, uid, pending) {
  if (!pending || pending.targetUid !== uid) return;
  const roomBase = roomPath(code);
  const privateRef = ref(db, `${roomBase}/private/${uid}`);
  const latestPrivate = (await get(privateRef)).val();
  const fleet = latestPrivate?.fleet;
  if (!fleet || latestPrivate?.incomingShots?.[pending.id]) return;
  if (!validateFleet(fleet)) throw new Error("Your saved fleet is invalid. Leave and create a new room.");
  const pubSnap = await get(ref(db, `${roomBase}/public`));
  const pub = pubSnap.val();
  if (pub?.status !== "playing" || pub?.currentTurn !== pending.shooterUid || pub?.pendingShot?.id !== pending.id || pub.pendingShot.targetUid !== uid) return;
  const coordinateKey = `${pending.row}-${pending.col}`;
  if (latestPrivate?.incomingShotsResolved?.[coordinateKey]) {
    await update(ref(db, roomBase), {
      "public/pendingShot": null,
      "public/lastResolution": { id: pending.id, shooterUid: pending.shooterUid, defenderUid: uid, result: "duplicate", at: Date.now() },
    });
    return;
  }
  const result = resolveShot(fleet, pending.row, pending.col, latestPrivate?.incomingShotsResolved || {});
  const shooterRole = pending.shooterRole;
  const shotKey = `${pending.row}-${pending.col}`;
  const updates = {};
  updates[`public/shots/${shooterRole}/${shotKey}`] = result.result;
  updates[`public/gameLog/${pending.id}`] = { shooter: shooterRole, row: pending.row, col: pending.col, result: result.result, sunkShip: result.shipId, at: Date.now() };
  updates[`private/${uid}/incomingShots/${pending.id}`] = { row: pending.row, col: pending.col, result: result.result, shipId: result.shipId };
  updates[`private/${uid}/incomingShotsResolved/${shotKey}`] = result.result;
  updates["public/lastResolution"] = { id: pending.id, shooterUid: pending.shooterUid, defenderUid: uid, result: result.result, sunkShip: result.shipId, at: Date.now() };
  updates["public/pendingShot"] = null;
  await update(ref(db, roomBase), updates);
}

export async function completeBattleshipTurn(code, uid) {
  const pubRef = ref(db, `${roomPath(code)}/public`);
  const snap = await get(pubRef);
  const pub = snap.val();
  const resolution = pub?.lastResolution;
  if (!pub || pub.status !== "playing" || pub.currentTurn !== uid || resolution?.shooterUid !== uid || !["hit", "miss"].includes(resolution.result)) return;
  const role = playerRole({ public: pub }, uid);
  const hits = Object.values(pub.shots?.[role] || {}).filter((value) => value === "hit").length;
  if (hits >= 17) {
    await update(pubRef, { winner: uid, status: "finished", currentTurn: null });
    return;
  }
  await set(ref(db, `${roomPath(code)}/public/currentTurn`), resolution.defenderUid);
}

export async function resetOwnBattleshipPrivate(code, uid) {
  await set(ref(db, `${roomPath(code)}/private/${uid}`), {
    fleet: null,
    incomingShots: {},
    incomingShotsResolved: {},
  });
}

export async function requestBattleshipRematch(code, uid) {
  const snap = await get(ref(db, `${roomPath(code)}/public`));
  const pub = snap.val();
  const role = playerRole({ public: pub }, uid);
  if (!role || pub.status !== "finished") throw new Error("Rematches are available after the game ends.");
  await set(ref(db, `${roomPath(code)}/public/rematch/${role}`), true);
  const fresh = (await get(ref(db, `${roomPath(code)}/public`))).val();
  if (fresh.rematch?.host && fresh.rematch?.guest) {
    await update(ref(db, `${roomPath(code)}/public`), {
      status: "placing", fleetReady: { host: false, guest: false }, currentTurn: null,
      pendingShot: null, lastResolution: null, shots: { host: {}, guest: {} }, gameLog: {}, winner: null,
      rematch: { host: false, guest: false },
    });
    await resetOwnBattleshipPrivate(code, uid);
  }
}

export async function leaveBattleshipRoom(code, uid) {
  const snap = await get(ref(db, `${roomPath(code)}/public`));
  if (!snap.exists()) return;
  const pub = snap.val();
  const role = playerRole({ public: pub }, uid);
  if (!role) return;
  if (role === "host") {
    await update(ref(db, roomPath(code)), {
      "public/status": "closed",
      "public/players/host/connected": false,
    });
  } else {
    await set(ref(db, `${roomPath(code)}/public/players/guest`), null);
  }
}
