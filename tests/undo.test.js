// Geri alma (js/undo.js)
import { test } from "node:test";
import assert from "node:assert/strict";

const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, style: {}, textContent: "" });
globalThis.document = { getElementById: el };
const { addEarlyFinishSnapshot, applyUndo, buildUndoFields, confirmUndo, getUndoKeys, getUndoTargets } = await import("../js/undo.js");
const { playCard } = await import("../js/game.js");
const { state } = await import("../js/state.js");
const { dealHands, getPlayableCardIds, computeTrickResult } = await import("../js/rules.js");
const { c, makeRoom, penaltyGame, trumpGame } = await import("./helpers.js");

// Firebase gibi: yol anahtarları, null silme, boş dizi/nesne saklanmaz
function clean(v) {
  if (Array.isArray(v)) return v.length ? v.map(clean) : undefined;
  if (v && typeof v === "object") {
    const e = Object.entries(v).map(([k, x]) => [k, clean(x)]).filter(([, x]) => x != null);
    return e.length ? Object.fromEntries(e) : undefined;
  }
  return v ?? undefined;
}
function fakeRef(room) {
  const ref = {
    room: clean({ selectorIndex: 0, ...room }), // gerçek odalarda selectorIndex hep vardır
    async update(obj) {
      const next = structuredClone(ref.room);
      for (const [path, v] of Object.entries(obj)) {
        const [a, b] = path.split("/");
        if (b) next[a] = { ...next[a], [b]: v }; else next[a] = v;
      }
      ref.room = state.currentRoomData = clean(next);
    },
    async once() { return { val: () => ref.room }; },
    async transaction(fn) {
      const next = fn(structuredClone(ref.room));
      if (next === undefined) return { committed: false };
      ref.room = state.currentRoomData = clean(next);
      return { committed: true };
    }
  };
  Object.assign(state, { roomRef: ref, currentRoomData: ref.room, myName: "A", mySeatIndex: 0, isPlayingCard: false });
  return ref;
}
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
const comparable = ({ undo, undoNotice, ...room }) => clean(room);

async function playTrick(t, ref) {
  for (let i = 0; i < 4; i++) {
    const seat = state.mySeatIndex = ref.room.turnIndex;
    const hand = Object.values(ref.room.hands[seat]);
    const playable = getPlayableCardIds(ref.room, seat, "full");
    await playCard((playable ? hand.find(x => playable.has(x.id)) : hand[0]).id);
  }
  t.mock.timers.tick(1100);
  await flush();
}

test("Tur tur oynanan elde her tur başına birebir dönülür", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = fakeRef(makeRoom({ currentGame: penaltyGame("no_tricks"), hands: dealHands(), handNumber: 3 }));
  const starts = [];
  for (let i = 0; i < 5; i++) { starts.push(comparable(ref.room)); await playTrick(t, ref); }
  assert.equal(ref.room.trickNumber, 6);
  for (let i = 4; i >= 0; i--) {
    const { last } = getUndoTargets(ref.room);
    await confirmUndo(last, last);
    assert.deepEqual(comparable(ref.room), starts[i], `${i + 1}. tur başı`);
  }
  assert.equal(getUndoTargets(ref.room), null);
});

test("Eli baştan oyna ilk tura döner; tur ortasında geri alınca masadaki kartlar ele döner", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = fakeRef(makeRoom({ currentGame: trumpGame("S"), hands: dealHands(), handNumber: 14 }));
  const start = comparable(ref.room);
  await playTrick(t, ref); await playTrick(t, ref);
  const before = comparable(ref.room);
  state.mySeatIndex = ref.room.turnIndex;
  const hand = Object.values(ref.room.hands[state.mySeatIndex]);
  const ok = getPlayableCardIds(ref.room, state.mySeatIndex, "full");
  await playCard((ok ? hand.find(x => ok.has(x.id)) : hand[0]).id);
  assert.equal(ref.room.trick.length, 1);
  let targets = getUndoTargets(ref.room);
  await confirmUndo(targets.last, targets.last);
  assert.deepEqual(comparable(ref.room), before);
  targets = getUndoTargets(ref.room);
  await confirmUndo(targets.handStart, targets.last);
  assert.deepEqual(comparable(ref.room), start);
});

test("4 kart toplanırken geri alınırsa bekleyen zamanlayıcı oyunun üstüne yazmaz", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = fakeRef(makeRoom({ currentGame: penaltyGame("no_tricks"), hands: { 0: [c("S", 2)], 1: [c("S", 3)], 2: [c("S", 4)], 3: [c("S", 5)] } }));
  const start = comparable(ref.room);
  for (let seat = 0; seat < 4; seat++) { state.mySeatIndex = seat; await playCard(`S_${seat + 2}`); }
  await confirmUndo("h01t01", "h01t01");
  t.mock.timers.tick(1100);
  await flush();
  assert.deepEqual(comparable(ref.room), start);
});

test("Sonraki elden önceki ele dönünce puan satırı silinir; cezaya dönüşte koz seçimi sıfırlanır", () => {
  const last = makeRoom({ handNumber: 12, trickNumber: 13, scoreboard: [{ points: [1, 1, 1, 1] }], hands: { 0: [c("H", 2)], 1: [], 2: [], 3: [] } });
  const undo = { h12t13: buildUndoFields(last)["undo/h12t13"] };
  const next = { ...last, status: "draft_trumps", scoreboard: [...last.scoreboard, { points: [2, 2, 2, 2] }], plannedTrumps: [{}], undo };
  const back = applyUndo(next, "h12t13");
  assert.equal(back.status, "playing");
  assert.equal(back.scoreboard.length, 1);
  assert.equal(back.plannedTrumps, null);
  assert.deepEqual(back.hands[0], [c("H", 2)]);
});

test("Eli Bitir / Eli Aç geri alınınca bitirmeden önceki ana dönülür", () => {
  const room = makeRoom({ handNumber: 5, trickNumber: 1, trick: [{ seat: 0, card: c("S", 5) }], turnIndex: 1 });
  addEarlyFinishSnapshot(room);
  const back = applyUndo({ ...room, status: "round_summary", trick: null, turnIndex: null, scoreboard: [{}] }, getUndoTargets({ ...room, status: "round_summary" }).last);
  assert.deepEqual([back.turnIndex, back.trick.length, back.scoreboard.length], [1, 1, 0]);
});

test("Eski kayıtlar silinir, biten oyun geri alınamaz, eskimiş istek uygulanmaz", async () => {
  const fields = buildUndoFields(makeRoom({ handNumber: 5, undo: { h03t13: "x", h04t01: "y" } }));
  assert.equal(fields["undo/h03t13"], null);
  assert.ok(!("undo/h04t01" in fields));
  assert.equal(getUndoTargets(makeRoom({ status: "finished", undo: { h20t13: "x" } })), null);
  const ref = fakeRef(makeRoom({ undo: { h01t01: "{}", h01t02: "{}" } }));
  await confirmUndo("h01t01", "h01t01"); // bu arada 2. tur başlamış
  assert.deepEqual(getUndoKeys(ref.room), ["h01t01", "h01t02"]);
});
