// Oyuncu profili (js/profile.js) ve oyuncu listesi (js/players.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLAYERS, getNameKey, getPlayer } from "../js/players.js";
import { getProfile } from "../js/profile.js";

const hand = (type, points, extra = {}) => ({ type, isTrump: type.startsWith("trump_"), selector: 0, points, ...extra });
const record = (mode, finishedAt, players, totals, hands = []) => ({ mode, finishedAt, players, totals, hands });
const records = [
  record("super_bloody", 1, ["Selim", "Celal", "Mandalina", "gg"], [100, -50, 0, -10], [
    hand("no_men", [-240, -60, 0, 0]), hand("rifki", [0, -320, 0, 0]),
    hand("trump_S", [600, 350, 0, 0]), hand("trump_S", [0, 1300, 0, 0], { manual: true }), hand("trump_S", [0, 650, 0, 0], { noStats: true })
  ]),
  record("double_penalty", 2, ["Celal", "SELİM", "Ahmet", "Karpuz"], [-5, -10, 20, 30], [
    hand("rifki+last_two", [0, 0, -320, -360], { tricks: [{ seat: 2, points: -320, rifkiFrom: 1 }] }),
    hand("trump_S", [0, 400, 500, 400], { selector: 1 })
  ])
];

test("İsim, nick ve takma adlar aynı oyuncuya gider; adlar çakışmaz", () => {
  assert.equal(getPlayer("doctroia").name, "Selim");
  assert.equal(getPlayer(" GG ").nick, "Karpuz");
  assert.deepEqual(getPlayer("Misafir"), { name: "Misafir", nick: null, photo: null, aliases: [] });
  const owners = new Map();
  for (const p of PLAYERS) for (const n of new Set([p.name, p.nick, ...p.aliases].map(x => x.toLocaleLowerCase("tr")))) {
    assert.ok(!owners.has(n), n);
    owners.set(n, p);
    assert.equal(getNameKey(n), getNameKey(p.name));
  }
});

test("Tüm modlar birlikte: oyun, çıkma, batma, ortalamalar, Rıfkı ve son oyunlar", () => {
  const p = getProfile(records, "DocTroia");
  assert.deepEqual([p.name, p.nick, p.games, p.ups, p.downs], ["Selim", "DocTroia", 2, 1, 1]);
  assert.equal(p.avgTricks, (6 + 4) / 2); // 2x düşülür; elle girilen ve noStats eller sayılmaz
  assert.equal(p.avgPenalty, (-240 + 0 + 0) / 3);
  assert.deepEqual([p.rifkiTaken, p.rifkiGiven], [0, 1]);
  assert.deepEqual(p.lastGames, [1, -1]);
});

test("Mod sekmesi yalnız o modu sayar; Rıfkı'yı kimin attığı hiç bilinmiyorsa null", () => {
  const p = getProfile(records, "Celal", "super_bloody");
  assert.deepEqual([p.games, p.downs, p.avgTricks, p.rifkiTaken, p.rifkiGiven], [1, 1, 7, 1, null]);
  assert.ok(p.badges.every(b => b.modes.length === 1));
});

test("Rozetler: birinci olduğu achievementlar, modlar ayrı; oynamayan oyuncu boş", () => {
  const ups = getProfile(records, "Selim").badges.find(b => b.id === "cikma");
  assert.deepEqual(ups.modes, [{ label: "Süper Kanlı Mod", value: 1 }]);
  assert.equal(getProfile(records, "Ahmet").badges.find(b => b.id === "cikma").modes[0].label, "Çift Ceza");
  const guest = getProfile(records, "Misafir");
  assert.deepEqual([guest.games, guest.avgTricks, guest.avgPenalty, guest.lastGames, guest.badges], [0, null, null, [], []]);
});
