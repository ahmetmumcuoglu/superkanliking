// Oyun akışı (js/game.js): kart atma ve el toplama, sahte Firebase ile
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// game.js hata mesajı gösterirken sayfaya erişir; Node'da küçük bir sahte sayfa yeterli
const toasts = [];
const fakeEl = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {}, textContent: "", innerHTML: "" });
globalThis.document = { getElementById: id => (id === "toast" ? { ...fakeEl(), set textContent(v) { toasts.push(v); } } : fakeEl()) };

const { state } = await import("../js/state.js");
const { playCard, dealCardsAndStartSelection } = await import("../js/game.js");
const { c, makeRoom, penaltyGame } = await import("./helpers.js");

// Firebase update/once davranışını taklit eden sahte oda referansı
function fakeRoomRef(room) {
  const ref = {
    room, writes: [],
    async update(obj) {
      ref.writes.push(obj);
      const next = { ...ref.room, hands: { ...ref.room.hands } };
      for (const [k, v] of Object.entries(obj)) {
        if (k.startsWith("hands/")) next.hands[k.split("/")[1]] = v;
        else next[k] = v;
      }
      ref.room = next;
      state.currentRoomData = next; // Firebase yerel yazmayı hemen dinleyicilere yansıtır
    },
    async transaction(fn) {
      const next = fn(structuredClone(ref.room));
      if (next === undefined) return { committed: false };
      ref.writes.push(next);
      ref.room = state.currentRoomData = next;
      return { committed: true };
    },
    async once() { return { val: () => ref.room }; }
  };
  return ref;
}

const flush = () => new Promise(r => setImmediate(r));

beforeEach(() => { toasts.length = 0; state.isPlayingCard = false; state.premoveCardId = null; });

function lastCardRoom() {
  // 3 kart atılmış, sıra 3 numaralı oyuncuda; o da son kartı atacak
  return makeRoom({
    currentGame: penaltyGame("no_hearts"), turnIndex: 3, trickNumber: 5,
    trick: [{ seat: 0, card: c("S", 10) }, { seat: 1, card: c("H", 4) }, { seat: 2, card: c("S", 14) }],
    hands: { 0: [c("D", 2)], 1: [c("D", 3)], 2: [c("D", 4)], 3: [c("S", 5), c("S", 6)] }
  });
}

test("4. kart atılınca el toplanırken sıra kimsede değildir; hızlı ikinci kart reddedilir", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = fakeRoomRef(lastCardRoom());
  Object.assign(state, { roomRef: ref, mySeatIndex: 3, currentRoomData: ref.room });

  await playCard("S_5");
  assert.equal(ref.writes.length, 1);
  assert.equal(ref.writes[0].trick.length, 4);
  assert.equal(ref.writes[0].turnIndex, null);
  assert.deepEqual(ref.writes[0].handPenaltyCards[2].map(x => x.id), ["H_4"]);

  // Çok hızlı ikinci tıklama: 5. kart masaya eklenmemeli
  await playCard("S_6");
  assert.equal(ref.writes.length, 1, "ikinci kart için yazma yapılmamalı");
  assert.match(toasts.at(-1), /El toplanıyor/);

  // 1,1 sn sonra masa temizlenir, sıra eli alana geçer
  t.mock.timers.tick(1100);
  await flush();
  const next = ref.writes[1];
  assert.deepEqual(next.trick, []);
  assert.equal(next.lastTrick.length, 4);
  assert.equal(next.trickNumber, 6);
  assert.equal(next.turnIndex, 2);
  assert.deepEqual(next.handPoints, [0, 0, -30, 0]);
});

test("El toplanmadan önce el manuel bitirildiyse zamanlayıcı hiçbir şey yazmaz", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ref = fakeRoomRef(lastCardRoom());
  Object.assign(state, { roomRef: ref, mySeatIndex: 3, currentRoomData: ref.room });

  await playCard("S_5");
  ref.room = { ...ref.room, status: "round_summary" }; // başka bir oyuncu eli manuel bitirdi
  t.mock.timers.tick(1100);
  await flush();
  assert.equal(ref.writes.length, 1);
});

test("13. el bitince oyun biter, seçenin puanı 2x yazılır", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const room = { ...lastCardRoom(), trickNumber: 13, handNumber: 3, currentGame: penaltyGame("no_hearts", 2), handPoints: [0, -90, -150, 0] };
  const ref = fakeRoomRef(room);
  Object.assign(state, { roomRef: ref, mySeatIndex: 3, currentRoomData: ref.room });

  await playCard("S_5");
  t.mock.timers.tick(1100);
  await flush();
  const fin = ref.writes[1];
  assert.equal(fin.status, "round_summary");
  assert.equal(fin.nextHandNo, 4);
  assert.deepEqual(fin.scoreboard.at(-1).points, [0, -90, -360, 0]); // seçen (2): (-150 - 30) × 2
});

test("Sırası olmayan oyuncu kart atamaz", async () => {
  const ref = fakeRoomRef(lastCardRoom());
  Object.assign(state, { roomRef: ref, mySeatIndex: 0, currentRoomData: ref.room });
  await playCard("D_2");
  assert.equal(ref.writes.length, 0);
  assert.match(toasts.at(-1), /Sıra sende değil/);
});

test("Her koz eli başında '+ için koz' puan tablosundan yeniden hesaplanır", async () => {
  // 13. el (ilk koz) elle bitirildi: remainingToPositive eski kaldı, tablo ise güncel.
  // handPoints da bir önceki elin puanlarını taşıyor; tekrar sayılmamalı.
  const plannedTrumps = Array.from({ length: 8 }, (_, i) => ({ type: "trump_S", label: "Koz Maça", suit: "S", selectorIndex: i % 4 }));
  const room = makeRoom({
    status: "round_summary", handNumber: 13, plannedTrumps,
    scoreboard: [{ points: [-1000, -480, 150, 0] }, { points: [200, 0, 0, -60] }],
    remainingToPositive: [21, 10, 0, 1],
    handPoints: [200, 0, 0, -60]
  });
  const ref = fakeRoomRef(room);
  Object.assign(state, { roomRef: ref, mySeatIndex: 0, currentRoomData: ref.room });

  await dealCardsAndStartSelection(room, 14, 1);
  // Toplamlar: -800, -480, 150, -60  →  17, 10, 0, 2
  assert.deepEqual(ref.writes[0].remainingToPositive, [17, 10, 0, 2]);
  assert.equal(ref.writes[0].currentGame.isTrump, true);
});
