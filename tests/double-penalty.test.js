// Çift Ceza: iki cezanın birlikte oynanması ve zorunlu seçimler (js/rules.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MODES, applyGameChoice, buildHandFinishFields, buildHandStartFields, computeTrickResult, fullDeck, getGameChoices, getRemainingPenaltyGames,
  getPlayableCardIds, getRemainingPenaltyCards, getSelectionMarks, getTrickPenaltyCards, isTrumpPlayed, validateCardPlay
} from "../js/rules.js";
import { c, makeRoom, penaltyGame, seededRandom, trumpGame } from "./helpers.js";

const mode = MODES.double_penalty;
const TYPES = Object.keys(mode.penaltyQuota);
const trickOf = (...cards) => cards.map((card, seat) => ({ seat, card }));
const room = (type, overrides = {}) => makeRoom({ mode: "double_penalty", currentGame: penaltyGame(type), ...overrides });
// Verilen yer ve elde atılabilecek kartlar
const legal = (type, trick, hand, modeId = "double_penalty") => {
  const seat = trick.length;
  const r = room(type, { mode: modeId, trick, turnIndex: seat, hands: { [seat]: hand } });
  return hand.filter(card => validateCardPlay(r, seat, card) === null).map(x => x.id);
};
const diamond = trickOf(c("D", 5));

test("Erkek + Kız: ikisi de verilebiliyorsa kız zorunlu", () => {
  assert.deepEqual(legal("no_men+no_queens", diamond, [c("S", 13), c("C", 11), c("S", 12), c("S", 2)]), ["S_12"]);
  assert.deepEqual(legal("no_men+no_queens", trickOf(c("S", 14)), [c("S", 13), c("S", 12), c("S", 11), c("S", 2)]), ["S_12"]);
  assert.deepEqual(legal("no_men+no_queens", trickOf(c("S", 12)), [c("S", 13), c("S", 11), c("S", 2)]), ["S_11"]);
});

test("Kupa + Erkek: önce kupa vale/papaz, sonra diğer erkekler, sonra kupa", () => {
  const type = "no_hearts+no_men";
  assert.deepEqual(legal(type, diamond, [c("H", 13), c("H", 11), c("S", 13), c("H", 14), c("C", 2)]), ["H_13", "H_11"]);
  assert.deepEqual(legal(type, diamond, [c("S", 13), c("C", 11), c("H", 14), c("C", 2)]), ["S_13", "C_11"]);
  assert.deepEqual(legal(type, diamond, [c("H", 14), c("H", 3), c("C", 2)]), ["H_14", "H_3"]);
  assert.deepEqual(legal(type, [], [c("H", 3), c("C", 2)]), ["C_2"], "kupa çıkmadan kupayla başlanmaz");
});

test("Rıfkı'lı ellerde K♥ önce gider, diğer kupalar en son", () => {
  assert.deepEqual(legal("no_queens+rifki", diamond, [c("H", 13), c("S", 12), c("H", 2)]), ["H_13"]);
  assert.deepEqual(legal("no_queens+rifki", diamond, [c("S", 12), c("H", 2), c("C", 3)]), ["S_12"]);
  assert.deepEqual(legal("no_queens+rifki", diamond, [c("H", 2), c("C", 3)]), ["H_2"]);
  assert.deepEqual(legal("no_queens+rifki", trickOf(c("H", 14)), [c("H", 13), c("H", 12), c("H", 2)]), ["H_13"]);
});

test("Kupa As'ının altına K♥ atmak tüm modlarda zorunlu; As yoksa değil", () => {
  for (const id of ["super_bloody", "classic"]) {
    assert.deepEqual(legal("rifki", trickOf(c("H", 14)), [c("H", 13), c("H", 2)], id), ["H_13"]);
    assert.deepEqual(legal("rifki", trickOf(c("H", 12)), [c("H", 13), c("H", 2)], id), ["H_13", "H_2"]);
  }
});

test("Rıfkı'da kupa dışı renge çakarken K♥ tüm modlarda zorunlu; K♥ yoksa herhangi bir kupa", () => {
  for (const id of Object.keys(MODES)) {
    assert.deepEqual(legal("rifki", diamond, [c("H", 14), c("H", 13), c("H", 2), c("C", 3)], id), ["H_13"]);
    assert.deepEqual(legal("rifki", diamond, [c("H", 14), c("H", 2), c("C", 3)], id), ["H_14", "H_2"]);
  }
});

test("Puanlar toplanır: Kupa + Erkek'te K♥ -90; koz eli +100", () => {
  const trick = trickOf(c("H", 14), c("H", 13), c("H", 2), c("S", 11));
  assert.equal(computeTrickResult(room("no_hearts+no_men"), trick).trickPoints, -210);
  assert.equal(computeTrickResult(room("last_two+no_tricks", { trickNumber: 13 }), trick).trickPoints, -230);
  assert.equal(computeTrickResult(makeRoom({ mode: "double_penalty", currentGame: trumpGame("S") }), trick).trickPoints, 100);
});

test("El, iki ceza da bitince biter; El Almaz varsa 13 el sürer", () => {
  const queens = { 0: [c("S", 12), c("C", 12), c("D", 12), c("H", 12)] };
  const rifki = trickOf(c("H", 14), c("H", 13), c("H", 2), c("H", 3));
  assert.equal(computeTrickResult(room("no_queens+rifki"), rifki).endsHand, false, "kızlar duruyor");
  assert.equal(computeTrickResult(room("no_queens+rifki", { handPenaltyCards: queens }), rifki).endsHand, true);
  assert.equal(computeTrickResult(room("rifki+no_tricks"), rifki).endsHand, false);
  assert.equal(getRemainingPenaltyCards(room("no_queens+rifki")).length, 5);
  assert.equal(getTrickPenaltyCards(rifki, penaltyGame("no_queens+rifki"), 1, mode).length, 1);
  assert.equal(getTrickPenaltyCards(rifki, penaltyGame("rifki+last_two"), 12, mode).length, 4);
});

const row = (handNo, gameType) => ({ handNo, gameType, isTrump: false, selectorIndex: handNo % 4, points: [0, 0, 0, 0] });
const choosing = (handNumber, seat, scoreboard) => {
  const r = makeRoom({ mode: "double_penalty", handNumber, scoreboard });
  return { ...r, ...buildHandStartFields(r, handNumber, seat, {}) };
};

test("Seçim: tam 2 farklı ceza gerekir, sıra fark etmez", () => {
  const r = choosing(1, 0, []);
  for (const bad of ["rifki", "rifki+rifki", "rifki+no_men+no_queens", "rifki+yok", "trump_S"]) assert.equal(applyGameChoice(r, 0, bad), null, bad);
  const a = applyGameChoice(r, 0, "rifki+no_men").currentGame;
  assert.deepEqual([a.type, a.label], ["no_men+rifki", "Erkek Almaz + Rıfkı (K♥)"]);
});

test("4 ceza eli kaldı ve El Almaz hiç oynanmadıysa her ceza elinde zorunlu", () => {
  const others = ["no_hearts+no_men", "no_queens+rifki", "no_hearts+last_two", "no_men+no_queens", "rifki+last_two", "no_hearts+no_men", "no_queens+rifki", "no_hearts+last_two"];
  const r = choosing(9, 0, others.map((t, i) => row(i + 1, t)));
  assert.deepEqual(getGameChoices(r, 0).penalties.filter(p => p.forced).map(p => p.type), ["no_tricks"]);
  assert.equal(applyGameChoice(r, 0, "no_men+rifki"), null);
  assert.ok(applyGameChoice(r, 0, "no_men+no_tricks"));
  assert.ok(applyGameChoice(r, 0, "trump_S"), "koz yine seçilebilir");
});

test("Rastgele seçimlerle 500 oyun: kilitlenmez, her ceza tam 4 kez oynanır", () => {
  const rnd = seededRandom(5);
  const any = list => list[Math.floor(rnd() * list.length)];
  for (let g = 0; g < 500; g++) {
    let r = makeRoom({ mode: "double_penalty" });
    for (let handNumber = 1; handNumber <= 20; handNumber++) {
      const seat = (handNumber - 1) % 4;
      r = { ...r, ...buildHandStartFields(r, handNumber, seat, {}) };
      const { penalties, trumps } = getGameChoices(r, seat);
      const pairs = penalties.flatMap((p, i) => penalties.slice(i + 1).map(q => `${p.type}+${q.type}`));
      const options = [...pairs, ...trumps.map(t => t.id)].filter(o => applyGameChoice(r, seat, o));
      assert.ok(options.length > 0, `${handNumber}. elde seçenek olmalı`);
      r = applyGameChoice(r, seat, any(options));
      r = { ...r, ...buildHandFinishFields(r, [0, 0, 0, 0]) };
    }
    assert.deepEqual(getSelectionMarks(r).marks, Array(4).fill({ penalty: 3, trump: 2 }));
    for (const type of TYPES) assert.equal(r.scoreboard.filter(x => x.gameType.split("+").includes(type)).length, 4);
  }
});

test("15 ceza çiftinin hepsi rastgele oynanınca toplam puan doğru, oyuncu hiç kilitlenmez", () => {
  const total = { no_hearts: -390, no_men: -480, no_queens: -400, rifki: -320, last_two: -360, no_tricks: -650 };
  const rnd = seededRandom(11);
  for (const [i, a] of TYPES.entries()) for (const b of TYPES.slice(i + 1)) for (let n = 0; n < 60; n++) {
    const deck = fullDeck();
    for (let k = 51; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; }
    let r = room(`${a}+${b}`, { hands: Object.fromEntries([0, 1, 2, 3].map(s => [s, deck.slice(s * 13, s * 13 + 13)])) });
    for (let ended = false; !ended;) {
      for (let k = 0; k < 4; k++) {
        const seat = r.turnIndex;
        const cards = r.hands[seat].filter(x => validateCardPlay(r, seat, x) === null);
        assert.ok(cards.length > 0);
        const highlighted = getPlayableCardIds(r, seat);
        assert.equal(highlighted?.size ?? r.hands[seat].length, cards.length);
        const card = cards[Math.floor(rnd() * cards.length)];
        r = { ...r, trick: [...r.trick, { seat, card }], turnIndex: (seat + 1) % 4, heartBroken: r.heartBroken || card.suit === "H",
          trumpBroken: isTrumpPlayed(r.currentGame, [{ card }]), hands: { ...r.hands, [seat]: r.hands[seat].filter(x => x !== card) } };
      }
      const res = computeTrickResult(r, r.trick);
      ended = res.endsHand;
      r = { ...r, trick: [], trickNumber: r.trickNumber + 1, turnIndex: res.winner.seat, handPoints: res.handPoints, handPenaltyCards: res.handPenaltyCards, tricksWon: res.tricksWon };
    }
    assert.equal(r.handPoints.reduce((x, y) => x + y, 0), total[a] + total[b], `${a}+${b}`);
  }
});

test("Kalan cezalar: iki ceza da düşer, oynanan el sayılır ama iki kez sayılmaz, koz etkilemez", () => {
  const left = r => Object.fromEntries(getRemainingPenaltyGames(r).map(g => [g.type, g.left]));
  const scoreboard = [
    { handNo: 1, gameType: "no_hearts+rifki", isTrump: false, points: [0, 0, 0, 0] },
    { handNo: 2, gameType: "trump_S", isTrump: true, points: [0, 0, 0, 0] }
  ];
  const all = Object.fromEntries(TYPES.map(type => [type, 4]));
  const playing = room("rifki+no_tricks", { status: "playing", handNumber: 3, scoreboard });
  assert.deepEqual(left(playing), { ...all, no_hearts: 3, rifki: 2, no_tricks: 3 });
  // El bitip tabloya yazılınca aynı el yeniden düşülmez
  const summary = { ...playing, status: "round_summary", scoreboard: [...scoreboard, { handNo: 3, gameType: "rifki+no_tricks", isTrump: false, points: [0, 0, 0, 0] }] };
  assert.deepEqual(left(summary), left(playing));
  assert.deepEqual(left({ ...playing, status: "select_game", currentGame: null }), { ...all, no_hearts: 3, rifki: 3 });
});
