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
const DOTS = 7;
const BOXES = DOTS - 1;
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeDotsAndBoxesCode(length = 6) {
  return Array.from(
    { length },
    () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join("");
}

const roomRef = (code) => ref(db, `${ROOT}/${code}/public`);

const playerRef = (code, uid) =>
  ref(db, `${ROOT}/${code}/public/players/${uid}`);

const moveRequestRef = (code, moveId) =>
  ref(db, `${ROOT}/${code}/public/moveRequests/${moveId}`);

const values = (value) =>
  value && typeof value === "object" ? Object.values(value) : [];

function freshBoard() {
  return {
    horizontal: {},
    vertical: {},
    boxes: {},
  };
}

function cleanName(name, fallback = "Player") {
  return String(name || fallback).trim().slice(0, 24) || fallback;
}

function playerCount(players) {
  return Object.keys(players || {}).length;
}

async function registerPresence(code, uid) {
  const onlineRef = ref(
    db,
    `${ROOT}/${code}/public/players/${uid}/online`
  );

  await onDisconnect(onlineRef).set(false);
  await set(onlineRef, true);
}

export async function createDotsAndBoxesRoom(playerName) {
  const user = await ensureAnonymousAuth();
  const name = cleanName(playerName, "Player 1");

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = makeDotsAndBoxesCode();
    const target = ref(db, `${ROOT}/${code}`);

    try {
      const result = await runTransaction(
        target,
        (current) => {
          if (current !== null) return;

          return {
            public: {
              hostUid: user.uid,
              phase: "lobby",
              createdAt: Date.now(),
              players: {
                [user.uid]: {
                  uid: user.uid,
                  name,
                  online: true,
                  joinedAt: Date.now(),
                },
              },
              board: freshBoard(),
              currentPlayerUid: user.uid,
              playerOrder: [user.uid],
              scores: { [user.uid]: 0 },
              moveCount: 0,
              moveRequests: {},
            },
          };
        },
        { applyLocally: false }
      );

      if (!result.committed) continue;

      const verify = await get(roomRef(code));
      const room = verify.val();

      if (!verify.exists() || room?.hostUid !== user.uid) {
        throw new Error("Room creation could not be verified.");
      }

      await registerPresence(code, user.uid);

      return { code, uid: user.uid, role: "host" };
    } catch (error) {
      if (error?.code === "PERMISSION_DENIED") {
        throw new Error(
          "Firebase denied room creation. Check the Dots and Boxes Realtime Database rules."
        );
      }

      throw error;
    }
  }

  throw new Error("Couldn't create a room. Please try again.");
}

export async function joinDotsAndBoxesRoom(rawCode, playerName) {
  const user = await ensureAnonymousAuth();
  const code = String(rawCode || "").trim().toUpperCase();

  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    throw new Error("Enter a valid six-character room code.");
  }

  const target = roomRef(code);
  const snapshot = await get(target);

  if (!snapshot.exists()) {
    throw new Error("Room not found. Check the code.");
  }

  const room = snapshot.val();

  if (room.players?.[user.uid]) {
    await registerPresence(code, user.uid);

    return {
      code,
      uid: user.uid,
      role: room.hostUid === user.uid ? "host" : "guest",
    };
  }

  if (room.phase !== "lobby") {
    throw new Error("This game has already started.");
  }

  if (playerCount(room.players) >= MAX_PLAYERS) {
    throw new Error("This room is full (maximum 8 players).");
  }

  const player = {
    uid: user.uid,
    name: cleanName(playerName),
    online: true,
    joinedAt: Date.now(),
  };

  const result = await runTransaction(
    playerRef(code, user.uid),
    (current) => {
      if (current !== null) return current;
      return player;
    },
    { applyLocally: false }
  );

  if (!result.committed) {
    throw new Error("Couldn't join this room. Try again.");
  }

  const updated = await get(target);
  const updatedRoom = updated.val();

  if (
    !updatedRoom ||
    updatedRoom.phase !== "lobby" ||
    playerCount(updatedRoom.players) > MAX_PLAYERS
  ) {
    await set(playerRef(code, user.uid), null);
    throw new Error("The room started or filled while you were joining.");
  }

  await registerPresence(code, user.uid);

  return { code, uid: user.uid, role: "guest" };
}

export function subscribeToDotsAndBoxesRoom(code, callback, onError) {
  return onValue(
    roomRef(code),
    (snapshot) => callback(snapshot.exists() ? snapshot.val() : null),
    onError
  );
}

export async function hostStartDotsAndBoxes(code, uid) {
  const snapshot = await get(roomRef(code));

  if (!snapshot.exists()) throw new Error("Room no longer exists.");

  const room = snapshot.val();

  if (room.hostUid !== uid) {
    throw new Error("Only the host can start the game.");
  }

  if (room.phase !== "lobby") {
    throw new Error("The game has already started.");
  }

  const players = values(room.players).sort(
    (a, b) => Number(a.joinedAt || 0) - Number(b.joinedAt || 0)
  );

  if (players.length < MIN_PLAYERS) {
    throw new Error("At least two players are needed.");
  }

  if (players.length > MAX_PLAYERS) {
    throw new Error("This room has too many players.");
  }

  const playerUids = players.map((player) => player.uid);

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

export async function requestDotsAndBoxesMove(
  code,
  uid,
  orientation,
  row,
  col
) {
  if (!["horizontal", "vertical"].includes(orientation)) {
    throw new Error("Invalid line.");
  }

  const snapshot = await get(roomRef(code));

  if (!snapshot.exists()) throw new Error("Room no longer exists.");

  const room = snapshot.val();

  if (room.phase !== "playing") {
    throw new Error("The game is not active.");
  }

  if (!room.players?.[uid]) {
    throw new Error("You are not a player in this room.");
  }

  if (room.currentPlayerUid !== uid) {
    throw new Error("It isn't your turn.");
  }

  const maxRow = orientation === "horizontal" ? DOTS - 1 : BOXES - 1;
  const maxCol = orientation === "horizontal" ? BOXES - 1 : DOTS - 1;

  if (
    !Number.isInteger(row) ||
    !Number.isInteger(col) ||
    row < 0 ||
    row > maxRow ||
    col < 0 ||
    col > maxCol
  ) {
    throw new Error("That line is outside the board.");
  }

  const moveId = `${uid}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  await set(moveRequestRef(code, moveId), {
    uid,
    orientation,
    row,
    col,
    createdAt: Date.now(),
  });

  return moveId;
}

export async function hostApplyDotsAndBoxesMove(
  code,
  hostUid,
  moveId
) {
  const target = roomRef(code);

  const result = await runTransaction(
    target,
    (room) => {
      if (!room || room.hostUid !== hostUid || room.phase !== "playing") {
        return;
      }

      const request = room.moveRequests?.[moveId];

      if (
        !request ||
        !room.players?.[request.uid] ||
        room.currentPlayerUid !== request.uid
      ) {
        return;
      }

      const { orientation, row, col } = request;

      if (!["horizontal", "vertical"].includes(orientation)) return;

      const maxRow = orientation === "horizontal" ? DOTS - 1 : BOXES - 1;
      const maxCol = orientation === "horizontal" ? BOXES - 1 : DOTS - 1;

      if (
        !Number.isInteger(row) ||
        !Number.isInteger(col) ||
        row < 0 ||
        row > maxRow ||
        col < 0 ||
        col > maxCol
      ) {
        return;
      }

      const board = room.board || freshBoard();
      const lines = { ...(board[orientation] || {}) };
      const key = `${row}-${col}`;

      if (lines[key]) return;

      lines[key] = request.uid;

      const nextBoard = {
        ...board,
        [orientation]: lines,
        boxes: { ...(board.boxes || {}) },
      };

      const completed = [];

      const firstBoxRow =
        orientation === "horizontal" ? Math.max(0, row - 1) : row;
      const lastBoxRow = row;

      const firstBoxCol =
        orientation === "vertical" ? Math.max(0, col - 1) : col;
      const lastBoxCol = col;

      for (let br = firstBoxRow; br <= lastBoxRow; br += 1) {
        for (let bc = firstBoxCol; bc <= lastBoxCol; bc += 1) {
          if (br < 0 || br >= BOXES || bc < 0 || bc >= BOXES) continue;

          const boxKey = `${br}-${bc}`;

          if (nextBoard.boxes[boxKey]) continue;

          const top = nextBoard.horizontal[`${br}-${bc}`];
          const bottom = nextBoard.horizontal[`${br + 1}-${bc}`];
          const left = nextBoard.vertical[`${br}-${bc}`];
          const right = nextBoard.vertical[`${br}-${bc + 1}`];

          if (top && bottom && left && right) {
            completed.push(boxKey);
          }
        }
      }

      completed.forEach((boxKey) => {
        nextBoard.boxes[boxKey] = request.uid;
      });

      const scores = { ...(room.scores || {}) };
      scores[request.uid] =
        Number(scores[request.uid] || 0) + completed.length;

      const moveCount = Number(room.moveCount || 0) + 1;
      const totalBoxes = Object.keys(nextBoard.boxes).length;
      const order = room.playerOrder || Object.keys(room.players || {});
      const currentIndex = order.indexOf(request.uid);

      const nextUid =
        completed.length > 0
          ? request.uid
          : order[(currentIndex + 1) % order.length];

      const next = {
        ...room,
        board: nextBoard,
        scores,
        moveCount,
        currentPlayerUid: nextUid,
        moveRequests: { ...(room.moveRequests || {}) },
      };

      delete next.moveRequests[moveId];

      if (totalBoxes === BOXES * BOXES) {
        next.phase = "finished";
        const highestScore = Math.max(...Object.values(scores).map(Number));
        next.winnerUids = Object.keys(scores).filter(
          (id) => Number(scores[id]) === highestScore
        );
      }

      return next;
    },
    { applyLocally: false }
  );

  if (!result.committed) {
    // The host can remove stale or invalid requests.
    await set(moveRequestRef(code, moveId), null);
    return false;
  }

  return true;
}

export async function leaveDotsAndBoxesRoom(code, uid) {
  const snapshot = await get(roomRef(code));

  if (!snapshot.exists()) return;

  await set(
    ref(db, `${ROOT}/${code}/public/players/${uid}/online`),
    false
  );
}