// Ceza efektlerinin senaryo seçimi (js/ui/penalty-effects.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { RIFKI_VARIANTS, getRifkiScenario, getRifkiTitle } from "../js/ui/penalty-effects.js";
import { c, makeRoom, penaltyGame } from "./helpers.js";

const trickOf = (...cards) => cards.map((card, seat) => ({ seat, card }));
const discardTrick = trickOf(c("S", 14), c("H", 13), c("S", 3), c("S", 4));
const rifkiRoom = (overrides = {}) => makeRoom({ currentGame: penaltyGame("rifki", 2), ...overrides });

test("Rıfkı çakılınca atan, yiyen ve puan doğru", () => {
  const s = getRifkiScenario(rifkiRoom(), discardTrick);
  assert.deepEqual([s.from, s.to, s.discarded, s.points], [1, 0, true, -320]);
  assert.ok(RIFKI_VARIANTS.includes(s.variant));
  assert.equal(getRifkiTitle(s, 0), "Rıfkı'yı yedin!");
  assert.equal(getRifkiTitle(s, 1), "Rıfkı'yı çaktın!");
  assert.equal(getRifkiTitle(s, 3), "Rıfkı çakıldı!");
});

test("Oyunu seçen yerse puan 2x gösterilir", () => {
  assert.equal(getRifkiScenario(rifkiRoom({ currentGame: penaltyGame("rifki", 0) }), discardTrick).points, -640);
});

test("Kupa elinde düşerse çakma sayılmaz; kendi Rıfkı'sını yiyene özel efekt", () => {
  const dropped = getRifkiScenario(rifkiRoom(), trickOf(c("H", 14), c("H", 13), c("H", 3), c("H", 4)));
  assert.equal(dropped.discarded, false);
  assert.equal(getRifkiTitle(dropped, 3), "Rıfkı düştü!");
  const own = getRifkiScenario(rifkiRoom(), trickOf(c("H", 2), c("H", 13), c("H", 3), c("H", 4)));
  assert.equal(own.variant, "boomerang");
});

test("Aynı oyundaki iki Rıfkı eli farklı efekt alır", () => {
  const first = getRifkiScenario(rifkiRoom(), discardTrick);
  const second = getRifkiScenario(rifkiRoom({ scoreboard: [{ gameLabel: "rifki" }] }), discardTrick);
  assert.notEqual(first.variant, second.variant);
});

test("Başka oyunda K♥ veya Rıfkı'sız el efekt başlatmaz", () => {
  assert.equal(getRifkiScenario(makeRoom(), discardTrick), null);
  assert.equal(getRifkiScenario(rifkiRoom(), trickOf(c("S", 2), c("S", 3), c("S", 4), c("S", 5))), null);
});
