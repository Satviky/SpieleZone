import {
  ref,
  get,
  set,
  update,
  runTransaction,
  onValue,
  onChildAdded,
  push,
  remove,
  onDisconnect,
  serverTimestamp,
} from "firebase/database";
import { db, ensureAnonymousAuth } from "./firebase";

const ROOT = "sayoriConnectFour/rooms";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(length = 6) {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function initialGame() {
  return {
    board: Array.from({ length: 6 }, () => Array(7).fill(null)),
    turn: "red",
    winner: null,
    draw: false,
    status: "playing",
    updatedAt: Date.now(),
  };
}

function normalizeBoard(rawBoard) {
  return Array.from({ length: 6 }, (_, rowIndex) => {
    const row = rawBoard?.[rowIndex] ?? rawBoard?.[String(rowIndex)];

    return Array.from({ length: 7 }, (_, colIndex) => {
      const value = Array.isArray(row)
        ? row[colIndex]
        : row?.[colIndex] ?? row?.[String(colIndex)];

      return value === "red" || value === "yellow" ? value : null;
    });
  });
}

export function getWinningColor(board) {
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 7; col++) {
      const color = board[row][col];
      if (!color) continue;
      for (const [dr, dc] of directions) {
        let count = 1;
        for (let step = 1; step < 4; step++) {
          const r = row + dr * step;
          const c = col + dc * step;
          if (r < 0 || r >= 6 || c < 0 || c >= 7 || board[r][c] !== color) break;
          count++;
        }
        if (count === 4) return color;
      }
    }
  }
  return null;
}

function roomRef(code) {
  return ref(db, `${ROOT}/${code}`);
}

export async function createConnectFourRoom(playerName) {
  const user = await ensureAnonymousAuth();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = makeRoomCode();
    const target = roomRef(code);
    const existing = await get(target);
    if (existing.exists()) continue;

    const room = {
      code,
      createdAt: serverTimestamp(),
      status: "waiting",
      host: { uid: user.uid, name: playerName || "Player 1", color: "red", online: true },
      guest: null,
      game: initialGame(),
    };
    await set(target, room);
    await onDisconnect(ref(db, `${ROOT}/${code}/host/online`)).set(false);
    return { code, role: "host", uid: user.uid };
  }
  throw new Error("Couldn't find an available room code. Please try again.");
}

export async function joinConnectFourRoom(rawCode, playerName) {
  const user = await ensureAnonymousAuth();
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    throw new Error("Enter a valid 6-character room code.");
  }
  const target = roomRef(code);
  const snapshot = await get(target);
  if (!snapshot.exists()) throw new Error("Room not found. Check the code and try again.");
  const room = snapshot.val();
  if (room.host?.uid === user.uid) {
    return { code, role: "host", uid: user.uid };
  }

  const guestRef = ref(db, `${ROOT}/${code}/guest`);
  const result = await runTransaction(guestRef, (current) => {
    if (current === null || current?.uid === user.uid) {
      return { uid: user.uid, name: playerName || "Player 2", color: "yellow", online: true };
    }
    return;
  });
  if (!result.committed) throw new Error("This room already has two players.");
  await set(ref(db, `${ROOT}/${code}/status`), "playing");
  await onDisconnect(ref(db, `${ROOT}/${code}/guest/online`)).set(false);
  return { code, role: "guest", uid: user.uid };
}

// export function subscribeToRoom(code, callback, onError) {
//   return onValue(roomRef(code), (snapshot) => {
//     if (!snapshot.exists()) {
//       callback(null);
//       return;
//     }
//     callback(snapshot.val());
//   }, onError);
// }
export function subscribeToRoom(code, callback, onError) {
  return onValue(
    roomRef(code),
    (snapshot) => {
      if (!snapshot.exists()) {
        callback(null);
        return;
      }

      const room = snapshot.val();

      callback({
        ...room,
        status:
          room.status === "closed"
            ? "closed"
            : room.guest
              ? "playing"
              : "waiting",
      });
    },
    onError
  );
}

export async function sendMove(code, uid, column) {
  const moveRef = push(ref(db, `${ROOT}/${code}/moveRequests`));
  await set(moveRef, { uid, column, createdAt: serverTimestamp() });
}

export function listenForMoveRequests(code, processRequest) {
  const requestsRef = ref(db, `${ROOT}/${code}/moveRequests`);
  return onChildAdded(requestsRef, async (snapshot) => {
    const request = snapshot.val();
    try {
      await processRequest(request);
    } finally {
      await remove(snapshot.ref);
    }
  });
}

export async function hostApplyMove(code, request) {
  const roomSnapshot = await get(roomRef(code));
  if (!roomSnapshot.exists()) return;
  const room = roomSnapshot.val();
  if (room.host?.uid !== (await ensureAnonymousAuth()).uid) return;

  const player = request.uid === room.host?.uid ? "red"
    : request.uid === room.guest?.uid ? "yellow" : null;
  if (!player || player !== room.game?.turn || room.game?.status !== "playing") return;
  const column = Number(request.column);
  if (!Number.isInteger(column) || column < 0 || column > 6) return;

  // const board = (room.game.board || initialGame().board).map((row) => [...row]);
  const board = normalizeBoard(room.game?.board);
  let targetRow = -1;
  for (let row = 5; row >= 0; row--) {
    if (!board[row][column]) {
      targetRow = row;
      break;
    }
  }
  if (targetRow < 0) return;

  board[targetRow][column] = player;
  const winner = getWinningColor(board);
  const draw = !winner && board.every((row) => row.every(Boolean));
  await update(ref(db, `${ROOT}/${code}/game`), {
    board,
    winner: winner || null,
    draw,
    status: winner || draw ? "finished" : "playing",
    turn: winner || draw ? player : player === "red" ? "yellow" : "red",
    updatedAt: Date.now(),
  });
}

export async function requestRematch(code, uid) {
  const roomSnapshot = await get(roomRef(code));

  if (!roomSnapshot.exists()) return;

  const room = roomSnapshot.val();

  const player =
    uid === room.host?.uid ? "host" :
    uid === room.guest?.uid ? "guest" :
    null;

  if (!player) return;

  await set(ref(db, `${ROOT}/${code}/rematch/${player}`), true);
}

export async function hostCheckRematch(code) {
  const user = await ensureAnonymousAuth();
  const target = roomRef(code);
  const snapshot = await get(target);
  if (!snapshot.exists()) return;
  const room = snapshot.val();
  if (room.host?.uid !== user.uid || !room.rematch?.host || !room.rematch?.guest) return;
  await update(target, { game: initialGame(), rematch: null, status: "playing" });
}

export async function leaveConnectFourRoom(code, uid) {
  const target = roomRef(code);
  const snapshot = await get(target);
  if (!snapshot.exists()) return;
  const room = snapshot.val();
  if (room.host?.uid === uid) {
    await update(target, { status: "closed" });
  } else if (room.guest?.uid === uid) {
    await set(ref(db, `${ROOT}/${code}/guest`), null);
    await set(ref(db, `${ROOT}/${code}/status`), "waiting");
  }
}
