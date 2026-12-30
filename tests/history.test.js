// Geçmiş oyunlar: kayıt, kimlik ve galibiyet sayıları (js/history.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHistoryRecord, getHistoryId, getPlayerStats, saveFinishedGame, sortHistory } from "../js/history.js";
import { state } from "../js/state.js";
import { makeRoom } from "./helpers.js";

const finished = (overrides = {}) => makeRoom({
  status: "finished", finishedAt: 5, scoreboard: [{ points: [10, -20, 0, 5] }, { points: [1, 2, 3, 4] }], ...overrides
});

function fakeDb({ deny = false } = {}) {
  const data = {}; let writes = 0;
  state.roomRef = { root: { child: path => ({
    async once() { return { exists: () => path in data }; },
    async set(v) { if (deny) throw new Error("PERMISSION_DENIED"); writes++; data[path] = v; }
  }) } };
  return { data, writes: () => writes };
}

test("Kayıt oyuncuları ve toplam puanları tutar", () => {
  const r = buildHistoryRecord(finished());
  assert.deepEqual(r.players, ["A", "B", "C", "D"]);
  assert.deepEqual(r.totals, [11, -18, 3, 9]);
  assert.equal(r.finishedAt, 5);
  assert.equal(buildHistoryRecord(finished({ finishedAt: undefined })).finishedAt, 0);
});

test("Kimlik aynı oyunda aynı, farklı oyunda farklı", () => {
  assert.equal(getHistoryId(finished()), getHistoryId(finished({ finishedAt: 99 })));
  assert.notEqual(getHistoryId(finished()), getHistoryId(finished({ gameNo: 2 })));
  assert.notEqual(getHistoryId(finished()), getHistoryId(finished({ scoreboard: [{ points: [1, 1, 1, 1] }] })));
});

test("Çıkma ve batma ada göre sayılır; 0 ikisi de değildir", () => {
  const stats = getPlayerStats([
    { finishedAt: 1, players: ["selim", "B", "C", "D"], totals: [9, 1, -1, 0] },
    { finishedAt: 2, players: ["B", "Selim", "C", "E"], totals: [-7, 7, -5, -2] }
  ]);
  assert.deepEqual(stats[0], { name: "Selim", games: 2, ups: 2, downs: 0 });
  assert.deepEqual(stats.find(s => s.name === "B"), { name: "B", games: 2, ups: 1, downs: 1 });
  assert.deepEqual(stats.find(s => s.name === "C"), { name: "C", games: 2, ups: 0, downs: 2 });
  assert.deepEqual(stats.find(s => s.name === "D"), { name: "D", games: 1, ups: 0, downs: 0 });
});

test("Takma adlar tek oyuncuda toplanır", () => {
  const stats = getPlayerStats([
    { finishedAt: 1, players: ["Selim", "Celal", "Mandalina", "Karpuz"], totals: [0, 0, 9, 0] },
    { finishedAt: 2, players: ["Selim", "Celal", "Menemen", "gokce"], totals: [0, 0, 0, 9] },
    { finishedAt: 3, players: ["Selim", "Celal", "ahmet", "GG"], totals: [0, 0, 0, 9] }
  ]);
  assert.equal(stats.length, 4);
  assert.deepEqual(stats.slice(0, 2).map(s => [s.name.toLowerCase(), s.games, s.ups]), [["gökçe", 3, 2], ["ahmet", 3, 1]]);
});

test("Liste yeniden eskiye, tarihsizler sonda", () => {
  assert.deepEqual(sortHistory([{ finishedAt: 0 }, { finishedAt: 3 }, { finishedAt: 8 }]).map(r => r.finishedAt), [8, 3, 0]);
});

test("Biten oyun bir kez yazılır; bitmemiş oyun yazılmaz", async () => {
  const fake = fakeDb();
  await saveFinishedGame(finished({ code: "5001", status: "playing" }));
  assert.equal(fake.writes(), 0);
  await saveFinishedGame(finished({ code: "5001" }));
  await saveFinishedGame(finished({ code: "5001" }));
  assert.equal(fake.writes(), 1);
});

test("İzin yoksa hata oyuna yansımaz", async t => {
  t.mock.method(console, "warn", () => {});
  fakeDb({ deny: true });
  await assert.doesNotReject(saveFinishedGame(finished({ code: "5002" })));
});
