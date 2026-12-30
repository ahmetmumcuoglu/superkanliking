import test from "node:test";
import assert from "node:assert/strict";
import { getNewPlays } from "../js/ui/motion.js";

const play = (seat, id) => ({ seat, card: { id } });
const room = (trick, handNumber = 3) => ({ code: "1", handNumber, status: "playing", trick });
const ids = plays => plays.map(p => p.card.id);

test("yalnız yeni atılan kart hareket eder", () => {
  const seen = { hand: "1|1|3", ids: ["S2"] };
  assert.deepEqual(ids(getNewPlays(seen, room([play(0, "S2"), play(1, "S5")]))), ["S5"]);
  assert.deepEqual(getNewPlays(seen, room([play(0, "S2")])), []);
});

test("sayfa yenilenince masadaki kartlar yeniden kaymaz", () => {
  assert.deepEqual(getNewPlays(null, room([play(0, "S2")])), []);
});

test("geri alınıp yeniden atılan kart tekrar hareket eder", () => {
  assert.deepEqual(ids(getNewPlays({ hand: "1|1|3", ids: [] }, room([play(0, "S2")]))), ["S2"]);
});

test("aynı kart sonraki elde yeni sayılır", () => {
  assert.deepEqual(ids(getNewPlays({ hand: "1|1|3", ids: ["S2"] }, room([play(0, "S2")], 4))), ["S2"]);
});
