// Geri alma (js/undo.js)
import { test } from "node:test";
import assert from "node:assert/strict";

const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, style: {}, textContent: "" });
globalThis.document = { getElementById: el };
const { addEarlyFinishSnapshot, applyUndo, buildUndoFields, getUndoTarget, undoMyLastCard } = await import("../js/undo.js");
const { playCard } = await import("../js/game.js");
const { state } = await import("../js/state.js");
const { dealHands, getPlayableCardIds } = await import("../js/rules.js");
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

// Sırası gelen oyuncu, kurala uygun ilk kartını atar
async function step(ref) {
  const seat = state.mySeatIndex = ref.room.turnIndex;
  const hand = Object.values(ref.room.hands[seat]);
  const ok = getPlayableCardIds(ref.room, seat, "full");
  await playCard((ok ? hand.find(x => ok.has(x.id)) : hand[0]).id);
  return seat;
}
async function collect(t) { t.mock.timers.tick(1100); await flush(); }
const undoAs = seat => { state.mySeatIndex = seat; return undoMyLastCard(); };
const newRoom = (game, handNumber) => fakeRef(makeRoom({ currentGame: game, hands: dealHands(), handNumber }));

test("Sonra kimse oynamadıysa yalnızca kendi kartım döner", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(penaltyGame("no_tricks"), 3);
  await step(ref);
  const before = comparable(ref.room);
  const seat = await step(ref);
  await undoAs(seat);
  assert.deepEqual(comparable(ref.room), before);
  assert.equal(ref.room.turnIndex, seat);
});

test("Benden sonra oynayanların kartları da döner, önce oynayanınki masada kalır", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(trumpGame("S"), 14);
  await step(ref);
  const before = comparable(ref.room);
  const seat = await step(ref);
  await step(ref);
  await undoAs(seat);
  assert.deepEqual(comparable(ref.room), before);
  assert.equal(ref.room.trick.length, 1);
});

test("Art arda geri alma her atışın öncesine birebir döner (turlar arası dahil)", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(penaltyGame("no_tricks"), 3);
  const plays = [];
  for (let i = 0; i < 18; i++) {
    const before = comparable(ref.room);
    plays.push({ before, seat: await step(ref) });
    if (i % 4 === 3) await collect(t);
  }
  for (const { before, seat } of plays.reverse()) {
    await undoAs(seat);
    assert.deepEqual(comparable(ref.room), before);
  }
  assert.equal(getUndoTarget(ref.room, 0), null);
});

test("Bu turda oynamadıysam önceki turdaki kartıma dönülür", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(penaltyGame("no_tricks"), 3);
  const before = [];
  for (let i = 0; i < 4; i++) { const b = comparable(ref.room); before[await step(ref)] = b; }
  await collect(t);
  const leader = await step(ref);
  const other = (leader + 1) % 4;
  await undoAs(other);
  assert.deepEqual(comparable(ref.room), before[other]);
});

test("4 kart toplanırken geri alınırsa bekleyen zamanlayıcı oyunun üstüne yazmaz", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(penaltyGame("no_tricks"), 3);
  for (let i = 0; i < 3; i++) await step(ref);
  const before = comparable(ref.room);
  await undoAs(await step(ref));
  await collect(t);
  assert.deepEqual(comparable(ref.room), before);
});

test("Geri almayla aynı anda atılan kart masayı bozmaz", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = newRoom(penaltyGame("no_tricks"), 3);
  const seat = await step(ref);
  const stale = ref.room; // sıradaki oyuncu henüz geri almayı görmedi
  await undoAs(seat);
  const after = comparable(ref.room);
  state.currentRoomData = stale;
  await step({ room: stale });
  assert.deepEqual(comparable(ref.room), after);
});

test("Sonraki elden dönünce puan satırı silinir; cezaya dönüşte koz seçimi sıfırlanır", () => {
  const last = makeRoom({ handNumber: 12, trickNumber: 13, scoreboard: [{ points: [1, 1, 1, 1] }], hands: { 0: [c("H", 2)], 1: [], 2: [], 3: [] } });
  const f = buildUndoFields(last, 0, c("H", 2));
  const undo = { h12t13: f["undo/h12t13"], h12t13p0: f["undo/h12t13p0"] };
  const next = { ...last, status: "draft_trumps", scoreboard: [...last.scoreboard, { points: [2, 2, 2, 2] }], plannedTrumps: [{}], undo };
  const back = applyUndo(next, getUndoTarget(next, 0));
  assert.deepEqual([back.status, back.scoreboard.length, back.plannedTrumps], ["playing", 1, null]);
  assert.deepEqual(back.hands[0], [c("H", 2)]);
});

test("Eli Bitir / Eli Aç geri alınınca bitirmeden önceki ana dönülür", () => {
  const room = makeRoom({ handNumber: 5, trick: [{ seat: 0, card: c("S", 5) }], turnIndex: 1 });
  addEarlyFinishSnapshot(room);
  const ended = { ...room, status: "round_summary", trick: null, turnIndex: null, scoreboard: [{}] };
  const back = applyUndo(ended, getUndoTarget(ended, 2));
  assert.deepEqual([back.turnIndex, back.trick.length, back.scoreboard.length], [1, 1, 0]);
});

test("Eski kayıtlar silinir, biten oyun geri alınamaz", () => {
  const fields = buildUndoFields(makeRoom({ handNumber: 5, undo: { h03t13: "x", h04t01: "y" } }), 0, c("S", 2));
  assert.equal(fields["undo/h03t13"], null);
  assert.ok(!("undo/h04t01" in fields));
  assert.equal(getUndoTarget(makeRoom({ status: "finished", undo: { h20t13: "{}", h20t13p0: "0:S_2" } }), 0), null);
  assert.equal(getUndoTarget(makeRoom({ undo: { h01t02: "{}", h01t02p1: "1:S_2" } }), 1), null, "eksik kayıtlı tur");
});
