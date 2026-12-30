// Klasik King: el başında oyun seçimi ve 2x'siz puanlar (js/rules.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyGameChoice, buildHandFinishFields, buildHandStartFields, buildNewGameRoom, dealHands, getGameChoices, getSelectionMarks } from "../js/rules.js";
import { makeRoom, seededRandom } from "./helpers.js";

const start = (overrides = {}) => {
  const room = makeRoom({ mode: "classic", ...overrides });
  return { ...room, ...buildHandStartFields(room, room.handNumber, (room.handNumber - 1) % 4, dealHands()) };
};

test("İlk 4 elde koz seçilemez, 5. elden itibaren seçilebilir", () => {
  for (const handNumber of [1, 4]) {
    const room = start({ handNumber });
    assert.equal(applyGameChoice(room, room.selectorIndex, "trump_S"), null);
  }
  const next = applyGameChoice(start({ handNumber: 5, scoreboard: [{ handNo: 1, points: [-100, 0, 0, 0], selectorIndex: 0, isTrump: false, gameType: "rifki" }] }), 0, "trump_S");
  assert.equal(next.status, "playing");
  assert.equal(next.turnIndex, 0);
  assert.equal(next.currentGame.trumpSuit, "S");
  assert.deepEqual(next.remainingToPositive, [3, 1, 1, 1]);
});

test("Seçimden sonra dağıtılan eller değişmez; sırası olmayan ve ikinci seçim reddedilir", () => {
  const room = start();
  assert.equal(room.currentGame, null);
  assert.equal(applyGameChoice(room, 1, "rifki"), null);
  assert.equal(applyGameChoice(room, 0, "yok_boyle_oyun"), null);
  const next = applyGameChoice(room, 0, "rifki");
  assert.deepEqual(next.hands, room.hands);
  assert.equal(applyGameChoice(next, 0, "no_men"), null);
});

test("Seçen oyuncunun puanı 2x yazılmaz", () => {
  const next = applyGameChoice(start(), 0, "rifki");
  const row = buildHandFinishFields(next, [-320, 0, 0, 0]).scoreboard.at(-1);
  assert.deepEqual(row.points, [-320, 0, 0, 0]);
  assert.equal(row.is2x, false);
});

test("Aynı oyuncu aynı cezayı iki kez seçebilir, masada iki kez oynanan ceza biter", () => {
  const row = handNo => ({ handNo, selectorIndex: 0, gameType: "rifki", isTrump: false, points: [0, 0, 0, 0] });
  const types = board => getGameChoices(start({ handNumber: 9, scoreboard: board }), 0).penalties.map(p => p.type);
  assert.ok(types([row(1)]).includes("rifki"));
  assert.ok(!types([row(1), row(5)]).includes("rifki"));
});

test("Rastgele seçimlerle 500 oyun: hiç kilitlenmez, herkes 3 ceza + 2 koz seçer", () => {
  const rnd = seededRandom(99);
  for (let g = 0; g < 500; g++) {
    let room = makeRoom({ mode: "classic" });
    for (let handNumber = 1; handNumber <= 20; handNumber++) {
      const seat = (handNumber - 1) % 4;
      room = { ...room, ...buildHandStartFields(room, handNumber, seat, {}) };
      const { penalties, trumps } = getGameChoices(room, seat);
      const types = [...penalties.map(p => p.type), ...trumps.map(t => t.id)];
      assert.ok(types.length > 0, `${handNumber}. elde seçenek olmalı`);
      room = applyGameChoice(room, seat, types[Math.floor(rnd() * types.length)]);
      room = { ...room, ...buildHandFinishFields(room, [0, 0, 0, 0]) };
    }
    assert.equal(room.status, "finished");
    assert.deepEqual(getSelectionMarks(room).marks, Array(4).fill({ penalty: 3, trump: 2 }));
  }
});

test("Yeni oyun aynı modda, el başı seçimiyle başlar", () => {
  const next = buildNewGameRoom(makeRoom({ mode: "classic", status: "finished" }), dealHands());
  assert.equal(next.mode, "classic");
  assert.equal(next.status, "select_game");
});
