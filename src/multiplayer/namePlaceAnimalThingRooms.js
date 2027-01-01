import {
  get,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  set,
} from "firebase/database";
import { db, ensureAnonymousAuth } from "./firebase";

const ROOT = "sayoriNamePlaceAnimalThing/rooms";
export const DEFAULT_CATEGORIES = [
  { id: "name", label: "Name" },
  { id: "place", label: "Place" },
  { id: "animal", label: "Animal" },
  { id: "thing", label: "Thing" },
];

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function makeNamePlaceAnimalThingCode(length = 6) {
  let code = "";
  for (let index = 0; index < length; index += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function publicRef(code) {
  return ref(db, `${ROOT}/${code}/public`);
}

function playerRef(code, uid) {
  return ref(db, `${ROOT}/${code}/public/players/${uid}`);
}

function countKeys(value) {
  return value && typeof value === "object" ? Object.keys(value).length : 0;
}

function valuesOf(value) {
  return value && typeof value === "object" ? Object.values(value) : [];
}

function currentRound(room) {
  return room?.rounds?.[String(room.roundNumber)] || {};
}

function toViewRoom(rawRoom) {
  if (!rawRoom) return null;
  const round = currentRound(rawRoom);
  return {
    ...rawRoom,
    categories: valuesOf(rawRoom.categories).length ? valuesOf(rawRoom.categories) : DEFAULT_CATEGORIES,
    submissions: round.submissions || {},
    reviews: round.reviews || {},
    roundResults: round.results || {},
  };
}

function normalizeAnswer(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function randomLetter() {
  return LETTERS[Math.floor(Math.random() * LETTERS.length)];
}

async function registerPresence(code, uid) {
  await onDisconnect(ref(db, `${ROOT}/${code}/public/players/${uid}/online`)).set(false);
  await set(ref(db, `${ROOT}/${code}/public/players/${uid}/online`), true);
}

export async function createNamePlaceAnimalThingRoom(playerName) {
  const user = await ensureAnonymousAuth();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = makeNamePlaceAnimalThingCode();
    const target = ref(db, `${ROOT}/${code}`);
    const publicData = {
      hostUid: user.uid,
      phase: "lobby",
      roundNumber: 0,
      letter: null,
      categories: DEFAULT_CATEGORIES.reduce((result, category) => {
        result[category.id] = category;
        return result;
      }, {}),
      createdAt: serverTimestamp(),
      players: {
        [user.uid]: {
          uid: user.uid,
          name: String(playerName || "Player 1").trim().slice(0, 24),
          online: true,
          joinedAt: Date.now(),
        },
      },
      scores: { [user.uid]: 0 },
    };
    try {
      const existing = await get(publicRef(code));
      if (existing.exists()) continue;
      await set(target, { public: publicData });
      const snapshot = await get(publicRef(code));
      if (!snapshot.exists() || snapshot.val()?.hostUid !== user.uid) continue;
      await registerPresence(code, user.uid);
      return { code, uid: user.uid, role: "host" };
    } catch (error) {
      if (attempt === 9) throw error;
    }
  }
  throw new Error("Couldn't create a room. Please try again.");
}

export async function joinNamePlaceAnimalThingRoom(rawCode, playerName) {
  const user = await ensureAnonymousAuth();
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    throw new Error("Enter a valid six-character room code.");
  }

  const target = publicRef(code);
  const snapshot = await get(target);
  if (!snapshot.exists()) throw new Error("Room not found. Check the code.");
  const room = snapshot.val();
  if (room.hostUid === user.uid || room.players?.[user.uid]) {
    await registerPresence(code, user.uid);
    return { code, uid: user.uid, role: room.hostUid === user.uid ? "host" : "guest" };
  }
  if (room.phase !== "lobby") throw new Error("This game has already started.");
  if (countKeys(room.players) >= 8) throw new Error("This room is full (maximum 8 players).");

  const result = await runTransaction(ref(db, `${ROOT}/${code}/public/players/${user.uid}`), (current) => {
    if (current !== null) return current;
    return {
      uid: user.uid,
      name: String(playerName || "Player").trim().slice(0, 24),
      online: true,
      joinedAt: Date.now(),
    };
  });
  if (!result.committed) throw new Error("Couldn't join this room. Try again.");
  const updated = await get(target);
  if (updated.val()?.phase !== "lobby") {
    await set(playerRef(code, user.uid), null);
    throw new Error("The host started the game while you were joining.");
  }
  await registerPresence(code, user.uid);
  return { code, uid: user.uid, role: "guest" };
}

export function subscribeToNamePlaceAnimalThingRoom(code, callback, onError) {
  return onValue(publicRef(code), (snapshot) => {
    callback(snapshot.exists() ? toViewRoom(snapshot.val()) : null);
  }, onError);
}

export async function submitNamePlaceAnimalThingAnswers(code, uid, answers) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.phase !== "answering") throw new Error("Answering is closed.");
  if (!room.players?.[uid]) throw new Error("You are not a player in this room.");
  const round = currentRound(room);
  if (round.submissions?.[uid]) throw new Error("Your answers are already locked.");

  const cleanAnswers = {};
  for (const category of valuesOf(room.categories).length ? valuesOf(room.categories) : DEFAULT_CATEGORIES) {
    const answer = String(answers?.[category.id] || "").trim().slice(0, 40);
    if (answer && answer[0].toLocaleLowerCase() !== String(room.letter || "").toLocaleLowerCase()) {
      throw new Error(`${category.label}: answer must start with ${room.letter}.`);
    }
    cleanAnswers[category.id] = answer;
  }
  await set(ref(db, `${ROOT}/${code}/public/rounds/${room.roundNumber}/submissions/${uid}`), {
    answers: cleanAnswers,
    submittedAt: serverTimestamp(),
  });
}

export async function hostStartNamePlaceAnimalThingRound(code, uid) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.hostUid !== uid) throw new Error("Only the host can start a round.");
  if (room.phase !== "lobby" && room.phase !== "results") throw new Error("The current round hasn't finished.");
  if (countKeys(room.players) < 2) throw new Error("At least two players are needed.");

  const nextRound = Number(room.roundNumber || 0) + 1;
  await set(ref(db, `${ROOT}/${code}/public/letter`), randomLetter());
  await set(ref(db, `${ROOT}/${code}/public/roundNumber`), nextRound);
  await set(ref(db, `${ROOT}/${code}/public/phase`), "answering");
}

export async function hostStartNamePlaceAnimalThingReview(code, uid) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.hostUid !== uid) throw new Error("Only the host can open voting.");
  if (room.phase !== "answering") throw new Error("The answering phase is not active.");
  const submissions = currentRound(room).submissions || {};
  if (countKeys(submissions) !== countKeys(room.players)) {
    throw new Error("Wait until every player has submitted their answers.");
  }
  await set(ref(db, `${ROOT}/${code}/public/phase`), "reviewing");
}

export async function castNamePlaceAnimalThingVote(code, reviewerUid, ownerUid, categoryId, vote) {
  if (reviewerUid === ownerUid) throw new Error("You cannot review your own answer.");
  if (vote !== "valid" && vote !== "invalid") throw new Error("Invalid vote.");
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = snapshot.val();
  if (room.phase !== "reviewing") throw new Error("Voting is closed.");
  const round = currentRound(room);
  const answer = round.submissions?.[ownerUid]?.answers?.[categoryId];
  if (!String(answer || "").trim()) throw new Error("Blank answers don't need a review.");
  const target = ref(db, `${ROOT}/${code}/public/rounds/${room.roundNumber}/reviews/${reviewerUid}/${ownerUid}/${categoryId}`);
  const result = await runTransaction(target, (current) => current === null ? vote : undefined);
  if (!result.committed) throw new Error("You have already voted on this answer.");
}

export function isNamePlaceAnimalThingReviewComplete(room) {
  const players = valuesOf(room?.players);
  const categories = room?.categories || DEFAULT_CATEGORIES;
  if (players.length < 2) return false;
  for (const reviewer of players) {
    for (const owner of players) {
      if (reviewer.uid === owner.uid) continue;
      for (const category of categories) {
        const answer = room.submissions?.[owner.uid]?.answers?.[category.id];
        if (!String(answer || "").trim()) continue;
        const vote = room.reviews?.[reviewer.uid]?.[owner.uid]?.[category.id];
        if (vote !== "valid" && vote !== "invalid") return false;
      }
    }
  }
  return true;
}

export async function hostFinalizeNamePlaceAnimalThingRound(code, uid) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  const room = toViewRoom(snapshot.val());
  if (room.hostUid !== uid) throw new Error("Only the host can finalize the round.");
  if (room.phase !== "reviewing") throw new Error("Voting is not active.");
  if (!isNamePlaceAnimalThingReviewComplete(room)) {
    throw new Error("Everyone must finish reviewing every other player's non-empty answers.");
  }

  const players = valuesOf(room.players);
  const categories = room.categories || DEFAULT_CATEGORIES;
  const details = {};
  const acceptedByCategory = {};

  for (const player of players) {
    details[player.uid] = {};
    for (const category of categories) {
      const answer = String(room.submissions?.[player.uid]?.answers?.[category.id] || "").trim();
      if (!answer) {
        details[player.uid][category.id] = { answer: "", validVotes: 0, invalidVotes: 0, approved: false, duplicate: false, points: 0 };
        continue;
      }
      let validVotes = 0;
      let invalidVotes = 0;
      for (const reviewer of players) {
        if (reviewer.uid === player.uid) continue;
        const vote = room.reviews?.[reviewer.uid]?.[player.uid]?.[category.id];
        if (vote === "valid") validVotes += 1;
        if (vote === "invalid") invalidVotes += 1;
      }
      const approved = validVotes > invalidVotes;
      details[player.uid][category.id] = { answer, validVotes, invalidVotes, approved, duplicate: false, points: approved ? 10 : 0 };
      if (approved) {
        const normalized = normalizeAnswer(answer);
        if (!acceptedByCategory[category.id]) acceptedByCategory[category.id] = {};
        if (!acceptedByCategory[category.id][normalized]) acceptedByCategory[category.id][normalized] = [];
        acceptedByCategory[category.id][normalized].push(player.uid);
      }
    }
  }

  for (const category of categories) {
    const groups = acceptedByCategory[category.id] || {};
    for (const playerUids of Object.values(groups)) {
      if (playerUids.length < 2) continue;
      for (const playerUid of playerUids) {
        details[playerUid][category.id].duplicate = true;
        details[playerUid][category.id].points = 5;
      }
    }
  }

  const roundResults = {};
  const scores = { ...(room.scores || {}) };
  for (const player of players) {
    const categoryDetails = details[player.uid];
    const roundScore = Object.values(categoryDetails).reduce((total, item) => total + item.points, 0);
    roundResults[player.uid] = { categories: categoryDetails, roundScore };
    scores[player.uid] = Number(scores[player.uid] || 0) + roundScore;
  }

  await set(ref(db, `${ROOT}/${code}/public/rounds/${room.roundNumber}/results`), roundResults);
  await set(ref(db, `${ROOT}/${code}/public/scores`), scores);
  await set(ref(db, `${ROOT}/${code}/public/phase`), "results");
}

export async function hostFinishNamePlaceAnimalThingGame(code, uid) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) throw new Error("Room no longer exists.");
  if (snapshot.val()?.hostUid !== uid) throw new Error("Only the host can finish the game.");
  if (snapshot.val()?.phase !== "results") throw new Error("Finish the current round first.");
  await set(ref(db, `${ROOT}/${code}/public/phase`), "finished");
}

export async function leaveNamePlaceAnimalThingRoom(code, uid) {
  const snapshot = await get(publicRef(code));
  if (!snapshot.exists()) return;
  const room = snapshot.val();
  const currentSubmission = currentRound(room).submissions?.[uid];
  if (room.hostUid !== uid && !currentSubmission) {
    await set(playerRef(code, uid), null);
    return;
  }
  await set(ref(db, `${ROOT}/${code}/public/players/${uid}/online`), false);
}
