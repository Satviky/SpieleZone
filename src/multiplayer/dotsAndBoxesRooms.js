import {
  get,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from "firebase/database";
import { db, ensureAnonymousAuth } from "./firebase";

const ROOT = "sayoriDotsAndBoxes/rooms";
// const DOTS = 7;
// const BOXES = DOTS - 1;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeDotsAndBoxesCode(length = 6) {
  return Array.from({ length }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
}

const roomRef = (code) => ref(db, `${ROOT}/${code}/public`);
const playerRef = (code, uid) => ref(db, `${ROOT}/${code}/public/players/${uid}`);
const values = (value) => (value && typeof value === "object" ? Object.values(value) : []);

function freshBoard() {
  return {
    horizontal: {}, // key: row-col, row 0..6, col 0..5
    vertical: {},   // key: row-col, row 0..5, col 0..6
    boxes: {},      // key: row-col, owner UID
  };
}

async function presence(code, uid) {
  const onlineRef = ref(db, `${ROOT}/${code}/public/players/${uid}/online`);
  await onDisconnect(onlineRef).set(false);
  await set(onlineRef, true);
}

export async function createDotsAndBoxesRoom(playerName) {
  const user = await ensureAnonymousAuth();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = makeDotsAndBoxesCode();
    const target = roomRef(code);
    const existing = await get(target);
    if (existing.exists()) continue;
    const name = String(playerName || "Player 1").trim().slice(0, 24) || "Player 1";
    await set(ref(db, `${ROOT}/${code}`), {
      public: {
        hostUid: user.uid,
        phase: "lobby",
        createdAt: serverTimestamp(),
        players: { [user.uid]: { uid: user.uid, name, online: true, joinedAt: Date.now() } },
        board: freshBoard(),
        currentPlayerUid: user.uid,
        scores: { [user.uid]: 0 },
        moveCount: 0,
        moveRequests: {},
      },
    });
    const verify = await get(target);
    // if (verify.exists() && verify.val()?.hostUid === user.uid) {
    if (verify.exists() && verify.val()?.public?.hostUid === user.uid) {
      await presence(code, user.uid);
      return { code, uid: user.uid, role: "host" };
    }
  }
  throw new Error("Couldn't create a room. Please try again.");
}

export async function joinDotsAndBoxesRoom(rawCode, playerName) {
  const user = await ensureAnonymousAuth();
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error("Enter a valid six-character room code.");
  const target = roomRef(code);
  const snapshot = await get(target);
  if (!snapshot.exists()) throw new Error("Room not found. Check the code.");
  const room = snapshot.val();
  if (room.players?.[user.uid]) {
    await presence(code, user.uid);
    return { code, uid: user.uid, role: room.hostUid === user.uid ? "host" : "guest" };
  }
  if (room.phase !== "lobby") throw new Error("This game has already started.");
  if (Object.keys(room.players || {}).length >= 8) throw new Error("This room is full (maximum 8 players).");
  const player = { uid: user.uid, name: String(playerName || "Player").trim().slice(0, 24) || "Player", online: true, joinedAt: Date.now() };
  const result = await runTransaction(playerRef(code, user.uid), (current) => current === null ? player : current);
  if (!result.committed) throw new Error("Couldn't join this room. Try again.");
  const updated = await get(target);
  if (updated.val()?.phase !== "lobby" || Object.keys(updated.val()?.players || {}).length > 8) {
    await set(playerRef(code, user.uid), null);
    throw new Error("The room started or filled while you were joining.");
  }
  await set(ref(db, `${ROOT}/${code}/public/scores/${user.uid}`), 0);
  await presence(code, user.uid);
  return { code, uid: user.uid, role: "guest" };
}

export function subscribeToDotsAndBoxesRoom(code, callback, onError) {
  return onValue(roomRef(code), (snapshot) => callback(snapshot.exists() ? snapshot.val() : null), onError);
}

export async function hostStartDotsAndBoxes(code, uid) {
  const snapshot = await get(roomRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.hostUid !== uid) throw new Error("Only the host can start the game.");
  if (room.phase !== "lobby") throw new Error("The game has already started.");
  if (Object.keys(room.players || {}).length < 2) throw new Error("At least two players are needed.");
  const playerUids = values(room.players).sort((a, b) => a.joinedAt - b.joinedAt).map((p) => p.uid);
  await update(roomRef(code), {
    phase: "playing",
    playerOrder: playerUids,
    currentPlayerUid: playerUids[0],
    board: freshBoard(),
    scores: Object.fromEntries(playerUids.map((id) => [id, 0])),
    moveCount: 0,
    moveRequests: {},
  });
}

export async function requestDotsAndBoxesMove(code, uid, orientation, row, col) {
  if (!(["horizontal", "vertical"].includes(orientation))) throw new Error("Invalid line.");
  const snapshot = await get(roomRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.phase !== "playing") throw new Error("The game is not active.");
  if (!room.players?.[uid]) throw new Error("You are not a player in this room.");
  if (room.currentPlayerUid !== uid) throw new Error("It isn't your turn.");
  const maxRow = orientation === "horizontal" ? 6 : 5;
  const maxCol = orientation === "horizontal" ? 5 : 6;
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row > maxRow || col < 0 || col > maxCol) throw new Error("That line is outside the board.");
  const moveId = `${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await set(ref(db, `${ROOT}/${code}/public/moveRequests/${moveId}`), { uid, orientation, row, col, createdAt: Date.now() });
}

export async function hostApplyDotsAndBoxesMove(code, hostUid, moveId, move) {
  const target = roomRef(code);
  const result = await runTransaction(target, (room) => {
    if (!room || room.hostUid !== hostUid || room.phase !== "playing") return;
    const request = room.moveRequests?.[moveId];
    if (!request || request.uid !== move.uid || room.currentPlayerUid !== move.uid) return;
    const { orientation, row, col } = request;
    const maxRow = orientation === "horizontal" ? 6 : 5;
    const maxCol = orientation === "horizontal" ? 5 : 6;
    if (!["horizontal", "vertical"].includes(orientation) || !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row > maxRow || col < 0 || col > maxCol) return;
    const board = room.board || freshBoard();
    const lines = { ...(board[orientation] || {}) };
    const key = `${row}-${col}`;
    if (lines[key]) return;
    lines[key] = move.uid;
    const nextBoard = { ...board, [orientation]: lines, boxes: { ...(board.boxes || {}) } };
    const completed = [];
    for (let br = Math.max(0, row - (orientation === "horizontal" ? 1 : 0)); br <= Math.min(5, row); br += 1) {
      for (let bc = Math.max(0, col - (orientation === "vertical" ? 1 : 0)); bc <= Math.min(5, col); bc += 1) {
        const boxKey = `${br}-${bc}`;
        if (nextBoard.boxes[boxKey]) continue;
        const top = nextBoard.horizontal[`${br}-${bc}`];
        const bottom = nextBoard.horizontal[`${br + 1}-${bc}`];
        const left = nextBoard.vertical[`${br}-${bc}`];
        const right = nextBoard.vertical[`${br}-${bc + 1}`];
        if (top && bottom && left && right) completed.push(boxKey);
      }
    }
    completed.forEach((boxKey) => { nextBoard.boxes[boxKey] = move.uid; });
    const scores = { ...(room.scores || {}) };
    scores[move.uid] = Number(scores[move.uid] || 0) + completed.length;
    const moveCount = Number(room.moveCount || 0) + 1;
    const totalBoxes = Object.keys(nextBoard.boxes).length;
    const order = room.playerOrder || Object.keys(room.players || {});
    const currentIndex = order.indexOf(move.uid);
    const nextUid = completed.length ? move.uid : order[(currentIndex + 1) % order.length];
    const next = { ...room, board: nextBoard, scores, moveCount, currentPlayerUid: nextUid, moveRequests: { ...(room.moveRequests || {}) } };
    delete next.moveRequests[moveId];
    if (totalBoxes === 36) {
      next.phase = "finished";
      const high = Math.max(...Object.values(scores).map(Number));
      next.winnerUids = Object.keys(scores).filter((id) => Number(scores[id]) === high);
    }
    return next;
  }, { applyLocally: false });
  if (!result.committed) {
    await set(ref(db, `${ROOT}/${code}/public/moveRequests/${moveId}`), null);
    return false;
  }
  return true;
}

export async function leaveDotsAndBoxesRoom(code, uid) {
  const snapshot = await get(roomRef(code));
  if (!snapshot.exists()) return;
  if (snapshot.val()?.hostUid === uid) {
    await set(ref(db, `${ROOT}/${code}/public/players/${uid}/online`), false);
  } else {
    await set(ref(db, `${ROOT}/${code}/public/players/${uid}/online`), false);
  }
}
