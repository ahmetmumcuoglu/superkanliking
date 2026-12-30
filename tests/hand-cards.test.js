// Oynanan kartların kaydı ve karta bağlı achievementlar
import { test } from "node:test";
import assert from "node:assert/strict";
import { getAchievements } from "../js/achievements.js";
import { buildHistoryRecord } from "../js/history.js";
import { buildCardRecord, buildHandFinishFields, computeTrickResult, fullDeck, readCardRecord, validateCardPlay } from "../js/rules.js";
import { applyUndo, packSnapshot } from "../js/undo.js";
import { makeRoom, penaltyGame, seededRandom, trumpGame } from "./helpers.js";

const ids = cards => cards.map(card => card.id).sort();

function shuffledHands(rnd) {
  const deck = fullDeck();
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return [0, 1, 2, 3].map(s => deck.slice(s * 13, s * 13 + 13));
}

// En fazla maxTricks tur oynar; sonraki room ve oynanan turlar
function play(game, deal, maxTricks = 13) {
  let room = makeRoom({ mode: "classic", currentGame: game, turnIndex: game.selectorIndex, hands: { ...deal } });
  const log = [];
  while (log.length < maxTricks) {
    for (let k = 0; k < 4; k++) {
      const seat = room.turnIndex;
      const card = room.hands[seat].find(x => validateCardPlay(room, seat, x) === null);
      room = { ...room, trick: [...room.trick, { seat, card }], turnIndex: (seat + 1) % 4,
        hands: { ...room.hands, [seat]: room.hands[seat].filter(x => x !== card) } };
    }
    const { winner, trickPoints, endsHand, ...fields } = computeTrickResult(room, room.trick);
    log.push({ winner: winner.seat, plays: room.trick.map(p => [p.seat, p.card.id]) });
    room = { ...room, ...fields, trick: [], turnIndex: winner.seat, trickNumber: room.trickNumber + 1 };
    if (endsHand) break;
  }
  return { room, log };
}

test("Kayıttan dağıtılan eller ve her tur aynen geri okunur (erken biten eller dahil)", () => {
  const rnd = seededRandom(42);
  const games = [penaltyGame("no_hearts", 1), penaltyGame("no_queens", 2), penaltyGame("rifki", 3), penaltyGame("no_tricks"), trumpGame("S", 1), trumpGame("H", 2)];
  let early = 0;
  for (let i = 0; i < 120; i++) {
    const game = games[i % games.length];
    const deal = shuffledHands(rnd);
    const { room, log } = play(game, deal);
    const row = JSON.parse(JSON.stringify(buildHandFinishFields(room, room.handPoints).scoreboard[0]));
    if (log.length < 13) early++;
    assert.equal(row.cards.length, log.length * 8);
    assert.equal("left" in row, log.length < 13);
    const read = readCardRecord(row, game);
    assert.deepEqual(read.deal.map(ids), deal.map(ids));
    assert.deepEqual(read.tricks.map(t => ({ winner: t.winner.seat, plays: t.plays.map(p => [p.seat, p.card.id]) })), log);
  }
  assert.ok(early > 0);
});

test("Tur ortasında bitirilen elde yerdeki kart atanın elinde sayılır; son kartı atanın eski eli kaydı bozmaz", () => {
  const deal = shuffledHands(seededRandom(7));
  const { room } = play(trumpGame("S"), deal, 2);
  const seat = room.turnIndex;
  const [card, ...rest] = room.hands[seat];
  const mid = { ...room, trick: [{ seat, card }], hands: { ...room.hands, [seat]: rest } };
  assert.deepEqual(readCardRecord(buildCardRecord(mid), trumpGame("S")).deal.map(ids), deal.map(ids));
  assert.deepEqual(buildCardRecord({ ...room, hands: { ...deal } }), buildCardRecord(room));
});

test("El eski sürümle başladıysa eksik kart kaydı yazılmaz", () => {
  const { room } = play(trumpGame("S"), shuffledHands(seededRandom(9)), 3);
  const trick = [0, 1, 2, 3].map(seat => ({ seat, card: room.hands[seat][0] }));
  assert.equal(computeTrickResult({ ...room, handCards: undefined }, trick).handCards, null);
  assert.equal(computeTrickResult({ ...room, handCards: room.handCards.slice(8) }, trick).handCards, null);
  assert.deepEqual(buildCardRecord({ ...room, handCards: null }), {});
});

test("Geri alınca kart kaydı da o ana döner", () => {
  const deal = shuffledHands(seededRandom(11));
  const { room: before } = play(trumpGame("D"), deal, 4);
  const { room: after } = play(trumpGame("D"), deal, 6);
  assert.equal(applyUndo({ ...after, undo: { h01t05x: packSnapshot(before) } }, "h01t05x").handCards, before.handCards);
});

test("Tam oyunun geçmiş kaydı 12 KB'ı geçmez", () => {
  const { room } = play(trumpGame("S"), shuffledHands(seededRandom(3)));
  const [row] = buildHandFinishFields(room, room.handPoints).scoreboard;
  const size = Buffer.byteLength(JSON.stringify(buildHistoryRecord({ ...room, scoreboard: Array(20).fill(row) })));
  assert.ok(size < 12000, `${size} B`);
});

test("Karta bağlı achievementlar", () => {
  const rank = (hands, id) => getAchievements([{ finishedAt: 1, mode: "classic", players: ["A", "B", "C", "D"], totals: [1, 0, 0, 0], hands }], "classic")
    .find(a => a.id === id).ranking.map(r => [r.name, r.value]);
  const points = [0, 0, 0, 0];
  // A karo As'ı açar, C maça 2 ile çakar; C sinek açar, C'nin As'ı alır
  const trump = { type: "trump_S", isTrump: true, selector: 0, points, cards: "DAD3S2D4CAC2C3C4", left: ["SASKSQ", "HAH2", "", "S3"] };
  assert.deepEqual(rank([trump], "cakici"), [["C", 1]]);
  assert.deepEqual(rank([trump], "yanan_as"), [["A", 1]]);
  assert.deepEqual(rank([trump], "koz_zengini"), [["A", 3], ["C", 1], ["D", 1]].sort((a, b) => b[1] - a[1]));
  // B kızı A'ya yedirir; A sonraki turda kendi kızını yer
  const queens = { type: "no_queens+rifki", isTrump: false, selector: 0, points, cards: "DADQD3D4SQS2S3S4", left: ["HACA", "", "", ""] };
  assert.deepEqual(rank([queens], "kiz_babasi"), [["B", 1]]);
  assert.deepEqual(rank([queens], "as_yagmuru"), [["A", 1]]);
  assert.deepEqual(rank([queens], "tek_renk")[0][1], 1);
  assert.deepEqual(rank([{ type: "trump_S", isTrump: true, selector: 0, points }], "cakici"), []);
});
