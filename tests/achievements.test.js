// Achievementlar (js/achievements.js) ve geçmişe yazılan el ayrıntıları
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENTS, getAchievements } from "../js/achievements.js";
import { buildHistoryRecord } from "../js/history.js";
import { buildHandFinishFields, computeTrickResult } from "../js/rules.js";
import { c, makeRoom, penaltyGame } from "./helpers.js";

const players = ["A", "B", "C", "D"];
const game = (hands, totals = [1, 0, -1, 0], extra = {}) => ({ finishedAt: 1, players, totals, hands, ...extra });
const rank = (records, id, mode = "classic") =>
  getAchievements(records, mode).find(a => a.id === id)?.ranking.map(r => [r.name, r.value]);
const hand = (type, points, extra = {}) => ({ type, isTrump: type.startsWith("trump_"), selector: 0, points, ...extra });

test("Hepsi benim / Kapat kapat yalnız kendi seçtiği eli sayar", () => {
  const r = [game([hand("trump_S", [300, 350, 0, 0]), hand("trump_H", [0, 200, 0, 0], { selector: 1 }), hand("no_men", [-60, -420, 0, 0]), hand("no_men", [-120, 0, -360, 0])])];
  assert.deepEqual(rank(r, "hepsi_benim"), [["A", 300], ["B", 200]]);
  assert.deepEqual(rank(r, "kapat_kapat"), [["A", -120]]);
});

test("Rıfkı: yiyen, kendi yiyen, yediren; tur kaydı yoksa yalnız yiyen puandan bulunur", () => {
  const log = (from, to) => ({ tricks: [{ seat: 3, points: 0 }, { seat: to, points: -320, rifkiFrom: from }] });
  const r = [game([
    hand("rifki", [0, -320, 0, 0], log(0, 1)), hand("no_queens+rifki", [0, -320, -400, 0], log(1, 1)),
    hand("rifki", [0, 0, -320, 0]), hand("no_queens+rifki", [0, 0, -720, 0]),
    { label: "Rıfkı (K♥)", selector: 0, points: [0, 0, -320, 0] }
  ])];
  assert.deepEqual(rank(r, "rifkici"), [["C", 3], ["B", 2]]);
  assert.deepEqual(rank(r, "oz_rifkici"), [["B", 1]]);
  assert.deepEqual(rank(r, "rifki_avcisi"), [["A", 1]]);
});

test("Çıkma, batma, King, dip; tam 0 ikisine de sayılmaz", () => {
  const r = [game([], [100, 0, -100, 0]), game([], [50, 0, -150, 100])];
  assert.deepEqual(rank(r, "cikma"), [["A", 2], ["D", 1]]);
  assert.deepEqual(rank(r, "batma"), [["C", 2]]);
  assert.deepEqual(rank(r, "en_yuksek")[0], ["A", 100]);
  assert.deepEqual(rank(r, "en_dusuk")[0], ["C", -150]);
  assert.deepEqual(rank([game([hand("trump_S", [0, 0, 600, 0], { noStats: true })])], "koz_krali"), []);
});

test("Tertemiz, Koz Kralı (2x düşülür, elle bitirilen sayılmaz)", () => {
  const r = [game([
    hand("no_men", [0, 0, -480, 0]), hand("rifki", [0, -320, 0, 0]),
    hand("trump_S", [500, 400, 0, 0]), hand("trump_S", [0, 0, 0, 1300], { manual: true })
  ])];
  assert.deepEqual(rank(r, "tertemiz", "super_bloody"), [["A", 2], ["D", 2], ["B", 1], ["C", 1]]);
  assert.deepEqual(rank(r, "koz_krali", "super_bloody"), [["B", 8], ["A", 5]]);
});

test("Dipten Dönüş yalnız Süper Kanlı'da", () => {
  const hands = [...Array(12)].map(() => hand("no_men", [-300, -100, 0, 0])).concat(hand("trump_S", [9000, 0, 0, 0]));
  assert.deepEqual(rank([game(hands, [5400, -1200, 0, 0])], "dipten_donus", "super_bloody"), [["A", 1]]);
  assert.equal(rank([game(hands)], "dipten_donus", "classic"), undefined);
});

test("Seri tarih sırasıyla sayılır; oyuncu ada göre tanınır, oynamadığı oyun seriyi bozmaz", () => {
  const win = (finishedAt, names, seat) => ({ finishedAt, players: names, totals: [0, 1, 2, 3].map(i => (i === seat ? 10 : -10)) });
  const r = [win(4, ["a", "B", "C", "D"], 0), win(1, players, 0), win(2, ["E", "B", "C", "D"], 1), win(3, players, 0), win(5, players, 1)];
  assert.deepEqual(rank(r, "seri"), [["A", 3], ["B", 1]]);
  assert.deepEqual(rank(r, "serseri"), [["C", 5], ["D", 5], ["B", 2], ["A", 1], ["E", 1]]);
});

test("El biterken tur kaydı ve reddedilen iddialar geçmişe taşınır; undefined alan yazılmaz", () => {
  const trick = [c("H", 2), c("H", 13), c("H", 14), c("S", 5)].map((card, seat) => ({ seat, card }));
  const room = makeRoom({ mode: "classic", currentGame: penaltyGame("rifki"), handLog: [{ seat: 0, points: 0 }], handBluffs: [2] });
  const { handLog, handPoints } = computeTrickResult(room, trick);
  const { scoreboard } = buildHandFinishFields({ ...room, handLog }, handPoints);
  const record = buildHistoryRecord({ ...room, scoreboard: [...scoreboard, { handNo: 2, gameLabel: "Son İki", points: [0, 0, 0, 0] }] });
  assert.deepEqual(record.hands[0].tricks, [{ seat: 0, points: 0 }, { seat: 2, points: -320, rifkiFrom: 1 }]);
  assert.deepEqual(record.hands[0].bluffs, [2]);
  assert.deepEqual(record, JSON.parse(JSON.stringify(record)));
  assert.deepEqual(rank([record], "rifki_avcisi"), [["B", 1]]);
});

test("Her achievementın geçerli kategorisi var, kategoriler boş değil ve sıra kategorilere göre", () => {
  const ids = ACHIEVEMENT_CATEGORIES.map(category => category.id);
  const order = ACHIEVEMENTS.map(a => ids.indexOf(a.category));
  assert.ok(!order.includes(-1));
  assert.deepEqual([...new Set(order)], ids.map((_, i) => i));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("Müebbet tek elde yenen en fazla cezadır, eli kimin seçtiği fark etmez; Kapat kapat yalnız kendi eli", () => {
  const r = [game([hand("no_men", [-60, -120, 0, 0]), hand("rifki", [0, -320, 0, 0], { selector: 1 }), hand("trump_S", [0, 300, 0, 0])]), game([hand("no_men", [-200, 0, 0, 0])])];
  assert.deepEqual(rank(r, "muebbet"), [["B", -320], ["A", -200]]);
  assert.deepEqual(rank([game([hand("rifki", [0, -320, 0, 0])])], "muebbet"), [["B", -320]]);
  assert.deepEqual(rank([game([hand("rifki", [0, -320, 0, 0])])], "kapat_kapat"), []);
});

test("Herifçi ve Aşkımsın başkasına yedirilen kartları yalnız kendi ceza elinde sayar", () => {
  // A karo As'ı açar ve alır: B kupa Papaz, C kupa 2, D karo 3 atar
  const played = { cards: "DAHKH2D3", left: ["", "", "", ""] };
  const zero = [0, 0, 0, 0];
  assert.deepEqual(rank([game([hand("no_hearts", zero, played)])], "askimsin"), [["B", 1], ["C", 1]]);
  assert.deepEqual(rank([game([hand("no_hearts", zero, played)])], "herifci"), []);
  assert.deepEqual(rank([game([hand("no_men+no_tricks", zero, played)])], "herifci"), [["B", 1]]);
  // Kendi attığı kartı kendi alırsa sayılmaz
  assert.deepEqual(rank([game([hand("no_men", zero, { cards: "DKD2D3D4" })])], "herifci"), []);
});

test("Çakıcı tüm ellerdeki çakmaları toplar, Sniper tek eldeki en fazlayı alır", () => {
  // C iki kez çakar (karo, sonra kupa); ikinci elde bir kez
  const zero = [0, 0, 0, 0];
  const twice = hand("trump_S", zero, { cards: "DAD3S2D4C2C3C4C5H2S3H3H4", left: ["", "", "", ""] });
  const once = hand("trump_S", zero, { cards: "DAD3S2D4", left: ["", "", "", ""] });
  const r = [game([twice, once])];
  assert.deepEqual(rank(r, "cakici"), [["C", 3]]);
  assert.deepEqual(rank(r, "sniper"), [["C", 2]]);
});

test("Çift Ceza'da tur kaydı yoksa Rıfkı'yı yiyen puandan bulunur; elle girilen puandan bulunmaz", () => {
  const cases = { "no_hearts+rifki": [-90, -380, 0, -270], "no_men+rifki": [-120, -380, 0, 0], "no_queens+rifki": [-200, -420, 0, -100],
    "rifki+last_two": [-180, -500, 0, 0], "rifki+no_tricks": [-300, -370, 0, 0] };
  for (const [type, points] of Object.entries(cases)) {
    assert.deepEqual(rank([game([hand(type, points)])], "rifkici", "double_penalty"), [["B", 1]], type);
    assert.deepEqual(rank([game([hand(type, points, { manual: true })])], "rifkici", "double_penalty"), [], type);
  }
});
