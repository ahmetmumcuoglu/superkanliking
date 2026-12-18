// Rastgele ama kurallara uygun oynanan binlerce elde değişmeyen gerçekleri doğrular
import { test } from "node:test";
import assert from "node:assert/strict";
import { MODES, validateCardPlay, computeTrickResult, fullDeck, isTrumpPlayed, TRICKS_PER_HAND } from "../js/rules.js";
import { makeRoom, penaltyGame, trumpGame, seededRandom } from "./helpers.js";

const mode = MODES.super_bloody;
const HANDS_PER_GAME = 300;

// Bir oyun tamamen oynandığında dağıtılan toplam puan (seçen çarpanı hariç)
const expectedTotal = {
  no_hearts: 13 * mode.points.no_hearts,
  no_men: 8 * mode.points.no_men,
  no_queens: 4 * mode.points.no_queens,
  rifki: mode.points.rifki,
  last_two: 2 * mode.points.last_two,
  no_tricks: TRICKS_PER_HAND * mode.points.no_tricks,
  trump: TRICKS_PER_HAND * mode.points.trump
};

function playHand(game, rnd) {
  const deck = fullDeck();
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let room = makeRoom({ currentGame: game, turnIndex: game.selectorIndex,
    hands: { 0: deck.slice(0, 13), 1: deck.slice(13, 26), 2: deck.slice(26, 39), 3: deck.slice(39, 52) } });

  for (let t = 0; t < TRICKS_PER_HAND; t++) {
    let trick = [];
    for (let k = 0; k < 4; k++) {
      const seat = room.turnIndex;
      const legal = room.hands[seat].filter(card => validateCardPlay(room, seat, card) === null);
      assert.ok(legal.length > 0, "oyuncunun atabileceği en az bir kart olmalı");
      const card = legal[Math.floor(rnd() * legal.length)];
      trick = [...trick, { seat, card }];
      room = { ...room, trick, hands: { ...room.hands, [seat]: room.hands[seat].filter(x => x.id !== card.id) },
        heartBroken: room.heartBroken || card.suit === "H",
        trumpBroken: room.trumpBroken || isTrumpPlayed(room.currentGame, [{ card }]), turnIndex: (seat + 1) % 4 };
    }
    const r = computeTrickResult(room, trick);
    room = { ...room, trick: [], handPoints: r.handPoints, handPenaltyCards: r.handPenaltyCards, tricksWon: r.tricksWon,
      remainingToPositive: r.remainingToPositive, heartBroken: r.heartBroken, trumpBroken: r.trumpBroken, turnIndex: r.winner.seat, trickNumber: room.trickNumber + 1 };
    if (r.endsHand) break;
  }
  return room;
}

const games = [
  ...["no_hearts", "no_men", "no_queens", "rifki", "last_two", "no_tricks"].map(t => [t, s => penaltyGame(t, s), t]),
  ...["S", "H", "D", "C"].map(suit => [`trump_${suit}`, s => trumpGame(suit, s), "trump"])
];

for (const [name, makeGame, totalKey] of games) {
  test(`${name}: ${HANDS_PER_GAME} rastgele elde toplam puan ve el sayısı doğru`, () => {
    const rnd = seededRandom(name.length * 7919 + 17);
    for (let i = 0; i < HANDS_PER_GAME; i++) {
      const room = playHand(makeGame(i % 4), rnd);
      const total = room.handPoints.reduce((a, b) => a + b, 0);
      assert.equal(total, expectedTotal[totalKey], `toplam puan (${i}. el)`);
      const played = room.tricksWon.reduce((a, b) => a + b, 0);
      assert.equal(played, room.trickNumber - 1, "alınan el sayısı oynanan el sayısına eşit");
      if (!["no_hearts", "no_men", "no_queens", "rifki"].includes(name)) {
        assert.equal(played, TRICKS_PER_HAND, "erken bitmeyen oyunlar 13 el sürer");
      }
    }
  });
}
