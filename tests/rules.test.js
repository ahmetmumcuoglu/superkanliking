// Kural fonksiyonlarının birim testleri (js/rules.js)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  MODES, GAME_TYPES, TRUMP_GAMES, PLAYER_COUNT, getMode, getTotalHands, getFirstTrumpHand, isTrumpHand,
  getTrickWinner, validateCardPlay, computeTrickResult, getTrickPenaltyCards, getRemainingPenaltyCards,
  buildHandFinishFields, getInitialTricksToPositive, dealHands, getPlayableCardIds, getSelectionMarks
} from "../js/rules.js";
import { c, makeRoom, penaltyGame, trumpGame } from "./helpers.js";

const trickOf = (...cards) => cards.map((card, seat) => ({ seat, card }));

describe("Mod tanımları", () => {
  for (const mode of Object.values(MODES)) {
    test(`${mode.id}: tanım kendi içinde tutarlı`, () => {
      const quotaTotal = Object.values(mode.penaltyQuota).reduce((a, b) => a + b, 0);
      assert.equal(quotaTotal, mode.penaltyHands * (mode.penaltiesPerHand || 1), "ceza kotaları toplamı ceza eli sayısına eşit olmalı");
      assert.equal(mode.trumpHands % PLAYER_COUNT, 0, "koz eli sayısı oyuncu sayısına bölünebilmeli");
      for (const type of Object.keys(mode.penaltyQuota)) {
        assert.ok(GAME_TYPES[type], `bilinmeyen oyun türü: ${type}`);
        assert.equal(typeof mode.points[type], "number", `${type} için puan tanımlı olmalı`);
      }
      assert.equal(typeof mode.points.trump, "number");
      assert.ok(mode.selectorMultiplier >= 1);
    });
  }

  test("Süper Kanlı: 12 ceza + 8 koz = 20 el", () => {
    const mode = MODES.super_bloody;
    assert.equal(getTotalHands(mode), 20);
    assert.equal(getFirstTrumpHand(mode), 13);
    assert.equal(isTrumpHand(mode, 12), false);
    assert.equal(isTrumpHand(mode, 13), true);
  });

  test("Bilinmeyen veya eksik mod varsayılan moda düşer", () => {
    assert.equal(getMode({ mode: "yok_boyle_mod" }).id, "super_bloody");
    assert.equal(getMode({}).id, "super_bloody");
  });
});

describe("Eli kim alır", () => {
  test("Koz yoksa yerdeki rengin en büyüğü alır", () => {
    const w = getTrickWinner(trickOf(c("S", 10), c("S", 14), c("H", 14), c("S", 2)), penaltyGame("no_tricks"));
    assert.equal(w.seat, 1);
  });
  test("Koz oyununda koz, yerdeki rengi yener", () => {
    const w = getTrickWinner(trickOf(c("S", 14), c("H", 2), c("S", 13), c("D", 9)), trumpGame("H"));
    assert.equal(w.seat, 1);
  });
  test("Birden fazla kozda en büyük koz alır", () => {
    const w = getTrickWinner(trickOf(c("S", 14), c("H", 2), c("H", 12), c("S", 3)), trumpGame("H"));
    assert.equal(w.seat, 2);
  });
});

describe("Kart atma kuralları", () => {
  test("Yerdeki renk elde varsa o renk atılmalı", () => {
    const room = makeRoom({ turnIndex: 1, trick: [{ seat: 0, card: c("S", 5) }], hands: { 1: [c("S", 9), c("D", 2)] } });
    assert.match(validateCardPlay(room, 1, c("D", 2)), /Maça kartını atmalısın/);
    assert.equal(validateCardPlay(room, 1, c("S", 9)), null);
  });

  for (const type of ["no_hearts", "rifki"]) {
    test(`${type}: kupa kırılmadan, elde başka renk varken kupayla başlanmaz`, () => {
      const room = makeRoom({ currentGame: penaltyGame(type), hands: { 0: [c("H", 5), c("S", 3)] } });
      assert.match(validateCardPlay(room, 0, c("H", 5)), /Kupa ile başlayamazsın/);
      assert.equal(validateCardPlay({ ...room, heartBroken: true }, 0, c("H", 5)), null);
      assert.equal(validateCardPlay({ ...room, hands: { 0: [c("H", 5)] } }, 0, c("H", 5)), null, "elde sadece kupa varsa başlanabilir");
    });
  }

  test("Koz oyununda koz kırılmadan, elde başka renk varken kozla başlanmaz", () => {
    const room = makeRoom({ currentGame: trumpGame("S"), hands: { 0: [c("S", 14), c("D", 3)] } });
    assert.match(validateCardPlay(room, 0, c("S", 14)), /Koz kırılmadan/);
    assert.equal(validateCardPlay(room, 0, c("D", 3)), null);
    assert.equal(validateCardPlay({ ...room, trumpBroken: true }, 0, c("S", 14)), null, "koz kırıldıktan sonra açılabilir");
    assert.equal(validateCardPlay({ ...room, hands: { 0: [c("S", 14)] } }, 0, c("S", 14)), null, "elde sadece koz varsa açılabilir");
  });

  test("Koz kırılma: çakılan koz kırar, koz dışı oyunda veya kozsuz elde kırılmaz", () => {
    const ruffed = [{ seat: 0, card: c("D", 5) }, { seat: 1, card: c("S", 2) }, { seat: 2, card: c("D", 9) }, { seat: 3, card: c("D", 10) }];
    const plain = [{ seat: 0, card: c("D", 5) }, { seat: 1, card: c("D", 2) }, { seat: 2, card: c("D", 9) }, { seat: 3, card: c("D", 10) }];
    assert.equal(computeTrickResult(makeRoom({ currentGame: trumpGame("S") }), ruffed).trumpBroken, true);
    assert.equal(computeTrickResult(makeRoom({ currentGame: trumpGame("S") }), plain).trumpBroken, false);
    assert.equal(computeTrickResult(makeRoom({ currentGame: penaltyGame("no_tricks") }), ruffed).trumpBroken, false);
  });

  test("Kız Almaz'da kupayla başlama kısıtı yok", () => {
    const room = makeRoom({ currentGame: penaltyGame("no_queens"), hands: { 0: [c("H", 5), c("S", 3)] } });
    assert.equal(validateCardPlay(room, 0, c("H", 5)), null);
  });

  const discardCases = [
    ["no_hearts", c("H", 4), c("C", 9), /Kupa kartıyla çakmalısın/],
    ["rifki", c("H", 4), c("C", 9), /Kupa kartıyla çakmalısın/],
    ["no_queens", c("C", 12), c("C", 9), /Kız \(Q\) kartını atmalısın/],
    ["no_men", c("C", 11), c("C", 9), /Erkek \(J\/K\) kartını atmalısın/]
  ];
  for (const [type, forced, other, msg] of discardCases) {
    test(`${type}: renk yoksa ceza kartı atılmak zorunda`, () => {
      const room = makeRoom({ currentGame: penaltyGame(type), turnIndex: 1,
        trick: [{ seat: 0, card: c("D", 5) }], hands: { 1: [forced, other] } });
      assert.match(validateCardPlay(room, 1, other), msg);
      assert.equal(validateCardPlay(room, 1, forced), null);
    });
  }

  for (const type of ["last_two", "no_tricks"]) {
    test(`${type}: renk yoksa istenen kart atılabilir`, () => {
      const room = makeRoom({ currentGame: penaltyGame(type), turnIndex: 1,
        trick: [{ seat: 0, card: c("D", 5) }], hands: { 1: [c("H", 13), c("C", 2)] } });
      assert.equal(validateCardPlay(room, 1, c("C", 2)), null);
    });
  }

  test("Koz oyununda renk yoksa kozla çakmak zorunlu", () => {
    const room = makeRoom({ currentGame: trumpGame("S"), turnIndex: 1,
      trick: [{ seat: 0, card: c("D", 5) }], hands: { 1: [c("S", 2), c("C", 9)] } });
    assert.match(validateCardPlay(room, 1, c("C", 9)), /\(koz\) ile çakmalısın/);
    assert.equal(validateCardPlay(room, 1, c("S", 2)), null);
  });

  test("Yere koz açılınca elde büyük koz varsa yükseltmek zorunlu", () => {
    const room = makeRoom({ currentGame: trumpGame("S"), turnIndex: 1,
      trick: [{ seat: 0, card: c("S", 10) }], hands: { 1: [c("S", 4), c("S", 13)] } });
    assert.match(validateCardPlay(room, 1, c("S", 4)), /yükseltmek zorundasın/);
    assert.equal(validateCardPlay(room, 1, c("S", 13)), null);
  });

  test("Yere koz dışı renk açıldıysa yükseltme zorunluluğu yok", () => {
    const room = makeRoom({ currentGame: trumpGame("S"), turnIndex: 1,
      trick: [{ seat: 0, card: c("D", 10) }], hands: { 1: [c("D", 4), c("D", 13)] } });
    assert.equal(validateCardPlay(room, 1, c("D", 4)), null);
  });

  test("Masada 4 kart varken (el toplanırken) kart atılamaz — hızlı oynama hatası", () => {
    const room = makeRoom({ turnIndex: 3, trick: trickOf(c("S", 2), c("S", 3), c("S", 4), c("S", 5)), hands: { 3: [c("S", 9)] } });
    assert.match(validateCardPlay(room, 3, c("S", 9)), /El toplanıyor/);
  });

  test("Sıra başkasındaysa, oyuncu kopuksa veya el açma oylaması sürüyorsa kart atılamaz", () => {
    const room = makeRoom({ hands: { 0: [c("S", 9)], 1: [c("S", 2)] } });
    assert.match(validateCardPlay(room, 1, c("S", 2)), /Sıra sende değil/);
    assert.match(validateCardPlay({ ...room, players: { ...room.players, 2: { name: "C", online: false } } }, 0, c("S", 9)), /Bağlantısı kopan/);
    assert.match(validateCardPlay({ ...room, claim: { status: "pending" } }, 0, c("S", 9)), /oylaması sürüyor/);
  });
});

describe("Büyük kartın altına ceza kartı atma zorunluluğu", () => {
  const room = (trick, hand, type = "no_queens") => makeRoom({ currentGame: penaltyGame(type), turnIndex: trick.length, trick, hands: { [trick.length]: hand } });
  const hand = [c("S", 12), c("S", 5), c("D", 12)];

  test("Kız Almaz: papaz veya As yerdeyken aynı renkten kız varsa atmak zorunlu", () => {
    for (const trick of [trickOf(c("S", 13)), trickOf(c("S", 14)), trickOf(c("S", 3), c("S", 13)), trickOf(c("S", 13), c("S", 14))]) {
      const r = room(trick, hand);
      assert.match(validateCardPlay(r, trick.length, c("S", 5)), /Maça Kızını \(Q\) atmalısın/);
      assert.equal(validateCardPlay(r, trick.length, c("S", 12)), null);
      assert.deepEqual([...getPlayableCardIds(r, trick.length)], ["S_12"], "yalnız kız vurgulanmalı");
    }
  });

  test("Kız Almaz: büyük kart yoksa, başka renktense, kız elde yoksa veya başka oyundaysa zorunluluk yok", () => {
    assert.equal(validateCardPlay(room(trickOf(c("S", 9)), hand), 1, c("S", 5)), null);
    assert.equal(validateCardPlay(room(trickOf(c("S", 9), c("H", 13)), hand), 2, c("S", 5)), null);
    assert.equal(validateCardPlay(room(trickOf(c("S", 13)), [c("S", 5), c("D", 12)]), 1, c("S", 5)), null);
    assert.equal(validateCardPlay(room(trickOf(c("S", 13)), hand, "no_tricks"), 1, c("S", 5)), null);
  });

  test("Erkek Almaz: daha büyük kartın altına erkek atmak zorunlu", () => {
    const ids = (trick, hand) => [...(getPlayableCardIds(room(trick, hand, "no_men"), trick.length) || ["serbest"])];
    const jack = [c("S", 11), c("S", 5), c("D", 11)];
    const king = [c("S", 13), c("S", 5)];
    for (const rank of [12, 13, 14]) assert.deepEqual(ids(trickOf(c("S", rank)), jack), ["S_11"], `vale, yerde ${rank}`);
    assert.deepEqual(ids(trickOf(c("S", 14)), king), ["S_13"], "As'ın altına papaz");
    assert.deepEqual(ids(trickOf(c("S", 12)), king), ["serbest"], "papaz kızın üstünde: zorunlu değil");
    assert.deepEqual(ids(trickOf(c("S", 10)), [c("S", 11), c("S", 5)]), ["serbest"], "vale eli alır: zorunlu değil");
    assert.deepEqual(ids(trickOf(c("S", 14)), [...king, c("S", 11)]), ["S_13", "S_11"], "iki erkekten biri seçilebilir");
    assert.match(validateCardPlay(room(trickOf(c("S", 14)), king, "no_men"), 1, c("S", 5)), /Maça Erkeğini \(J\/K\) atmalısın/);
  });
});

describe("El sonucu ve puanlar", () => {
  test("Kupa Almaz: kupa başına -30, ceza kartları alana yazılır", () => {
    const room = makeRoom({ currentGame: penaltyGame("no_hearts") });
    const r = computeTrickResult(room, trickOf(c("D", 10), c("H", 2), c("D", 14), c("H", 9)));
    assert.equal(r.winner.seat, 2);
    assert.deepEqual(r.handPoints, [0, 0, -60, 0]);
    assert.deepEqual(r.handPenaltyCards[2].map(x => x.id), ["H_2", "H_9"]);
    assert.equal(r.heartBroken, true);
    assert.equal(r.endsHand, false);
  });

  test("Erkek Almaz -60 ve Kız Almaz -100 (kart başına)", () => {
    const men = computeTrickResult(makeRoom({ currentGame: penaltyGame("no_men") }), trickOf(c("C", 14), c("C", 11), c("D", 13), c("C", 2)));
    assert.deepEqual(men.handPoints, [-120, 0, 0, 0]);
    const queens = computeTrickResult(makeRoom({ currentGame: penaltyGame("no_queens") }), trickOf(c("C", 3), c("C", 12), c("D", 12), c("C", 2)));
    assert.deepEqual(queens.handPoints, [0, -200, 0, 0]);
  });

  test("Rıfkı: K♥ alan -320 yer ve oyun hemen biter", () => {
    const r = computeTrickResult(makeRoom({ currentGame: penaltyGame("rifki"), trickNumber: 4 }), trickOf(c("H", 2), c("H", 13), c("H", 14), c("S", 5)));
    assert.deepEqual(r.handPoints, [0, 0, -320, 0]);
    assert.equal(r.endsHand, true);
  });

  test("Son İki: yalnız 12. ve 13. el -180", () => {
    const trick = trickOf(c("S", 2), c("S", 3), c("S", 4), c("S", 5));
    const game = penaltyGame("last_two");
    assert.equal(computeTrickResult(makeRoom({ currentGame: game, trickNumber: 11 }), trick).trickPoints, 0);
    assert.equal(computeTrickResult(makeRoom({ currentGame: game, trickNumber: 12 }), trick).trickPoints, -180);
    const last = computeTrickResult(makeRoom({ currentGame: game, trickNumber: 13 }), trick);
    assert.equal(last.trickPoints, -180);
    assert.equal(last.endsHand, true);
  });

  test("El Almaz: her el -50", () => {
    const r = computeTrickResult(makeRoom({ currentGame: penaltyGame("no_tricks") }), trickOf(c("S", 2), c("S", 3), c("S", 4), c("S", 5)));
    assert.deepEqual(r.handPoints, [0, 0, 0, -50]);
  });

  test("Kız Almaz: dört kız da alınınca oyun erken biter", () => {
    const room = makeRoom({ currentGame: penaltyGame("no_queens"),
      handPenaltyCards: { 0: [c("S", 12)], 1: [c("H", 12)], 2: [], 3: [c("D", 12)] } });
    const r = computeTrickResult(room, trickOf(c("C", 3), c("C", 12), c("C", 4), c("C", 2)));
    assert.equal(r.endsHand, true);
  });

  test("Koz: el başına +50; '+ için koz' seçende 2'şer, diğerlerinde 1'er düşer", () => {
    const room = makeRoom({ currentGame: trumpGame("S", 1), remainingToPositive: [0, 3, 1, 0] });
    const bySelector = computeTrickResult(room, trickOf(c("D", 2), c("S", 3), c("D", 4), c("D", 5)));
    assert.deepEqual(bySelector.handPoints, [0, 50, 0, 0]);
    assert.deepEqual(bySelector.remainingToPositive, [0, 1, 1, 0]);
    const byOther = computeTrickResult(room, trickOf(c("D", 2), c("D", 3), c("S", 4), c("D", 5)));
    assert.deepEqual(byOther.remainingToPositive, [0, 3, 0, 0]);
  });
});

describe("Ceza kartı listeleri", () => {
  test("Kalan ceza kartları: 13 kupa / 8 erkek / 4 kız, alınanlar düşülür", () => {
    assert.equal(getRemainingPenaltyCards(makeRoom({ currentGame: penaltyGame("no_hearts") })).length, 13);
    assert.equal(getRemainingPenaltyCards(makeRoom({ currentGame: penaltyGame("no_men") })).length, 8);
    const queens = makeRoom({ currentGame: penaltyGame("no_queens"), handPenaltyCards: { 0: [c("S", 12)], 1: [], 2: [], 3: [] } });
    assert.deepEqual(getRemainingPenaltyCards(queens).map(x => x.id), ["H_12", "D_12", "C_12"]);
    assert.deepEqual(getRemainingPenaltyCards(makeRoom({ currentGame: trumpGame("S") })), []);
  });

  test("Alana uçan kartlar: ceza kartları, El Almaz'da tüm el, kozda hiçbiri", () => {
    const mode = MODES.super_bloody;
    const trick = trickOf(c("H", 2), c("S", 12), c("H", 13), c("C", 11));
    const ids = (type, trickNo = 1) => getTrickPenaltyCards(trick, penaltyGame(type), trickNo, mode).map(x => x.id);
    assert.deepEqual(ids("no_hearts"), ["H_2", "H_13"]);
    assert.deepEqual(ids("no_queens"), ["S_12"]);
    assert.deepEqual(ids("no_men"), ["H_13", "C_11"]);
    assert.deepEqual(ids("rifki"), ["H_13"]);
    assert.equal(ids("no_tricks").length, 4);
    assert.equal(ids("last_two", 5).length, 0);
    assert.equal(ids("last_two", 12).length, 4);
    assert.deepEqual(getTrickPenaltyCards(trick, trumpGame("S"), 1, mode), []);
  });
});

describe("Dağıtım ve el sonu", () => {
  test("Dağıtım: 4 oyuncuya 13'er, toplam 52 farklı kart", () => {
    const hands = dealHands();
    const all = Object.values(hands).flat();
    assert.deepEqual(Object.values(hands).map(h => h.length), [13, 13, 13, 13]);
    assert.equal(new Set(all.map(x => x.id)).size, 52);
  });

  test("El sonu: seçenin puanı 2x yazılır ve sonraki ele geçilir", () => {
    const room = makeRoom({ handNumber: 5, currentGame: penaltyGame("no_hearts", 2) });
    const f = buildHandFinishFields(room, [-30, -60, -90, -210], { claimedBy: 1 });
    assert.deepEqual(f.scoreboard.at(-1).points, [-30, -60, -180, -210]);
    assert.equal(f.scoreboard.at(-1).claimedBy, 1);
    assert.equal(f.status, "round_summary");
    assert.equal(f.nextHandNo, 6);
  });

  test("Son el bitince oyun biter", () => {
    const f = buildHandFinishFields(makeRoom({ handNumber: 20, currentGame: trumpGame("S") }), [0, 0, 0, 650]);
    assert.equal(f.status, "finished");
  });

  test("'+ için koz' başlangıç değeri toplam puana göre", () => {
    const room = makeRoom({ scoreboard: [{ points: [-120, 0, 30, -50] }] });
    assert.deepEqual([0, 1, 2, 3].map(s => getInitialTricksToPositive(room, s)), [3, 1, 0, 2]);
  });

  test("'+ için koz' el başında önceki elin (tabloya yazılmış) puanlarını tekrar saymaz", () => {
    // 12. ceza eli bitti: puanı tabloda, handPoints hâlâ aynı elin ham puanını taşıyor
    const room = makeRoom({ scoreboard: [{ points: [-2300, -100, 0, 0] }], handPoints: [-300, 0, 0, 0] });
    assert.equal(getInitialTricksToPositive(room, 0), 47);
    assert.equal(getInitialTricksToPositive(room, 1), 3);
  });
});

test("Her koz türü TRUMP_GAMES'te tanımlı", () => {
  assert.deepEqual(Object.values(TRUMP_GAMES).map(t => t.suit).sort(), ["C", "D", "H", "S"]);
});

describe("Atılabilir kart vurgusu", () => {
  test("Yerdeki rengi takip eden kartlar vurgulanır, sıra beklenirken de", () => {
    const hand = [c("S", 9), c("S", 4), c("D", 2)];
    const room = makeRoom({ turnIndex: 2, trick: [{ seat: 0, card: c("S", 5) }], hands: { 1: hand } });
    assert.deepEqual([...getPlayableCardIds(room, 1)].sort(), [hand[0].id, hand[1].id].sort());
  });
  test("Tüm kartlar atılabiliyorsa, yerde kart yoksa veya oyuncu attıysa vurgu yok", () => {
    const room = makeRoom({ turnIndex: 1, trick: [{ seat: 0, card: c("C", 5) }], hands: { 1: [c("S", 9), c("D", 2)] } });
    assert.equal(getPlayableCardIds(room, 1), null);
    assert.equal(getPlayableCardIds({ ...room, trick: [] , turnIndex: 2 }, 1), null);
    assert.equal(getPlayableCardIds({ ...room, trick: [{ seat: 1, card: c("S", 3) }] }, 1), null);
  });
  test("El başlatırken kupa kısıtı vurgulanır", () => {
    const hand = [c("H", 5), c("S", 3)];
    const room = makeRoom({ currentGame: penaltyGame("no_hearts"), hands: { 0: hand } });
    assert.deepEqual([...getPlayableCardIds(room, 0)], [hand[1].id]);
  });
  test("Kart yardımı seçenekleri: kapalı / sadece sıramda / her zaman", () => {
    const hand = [c("S", 9), c("S", 4), c("D", 2)];
    const waiting = makeRoom({ turnIndex: 2, trick: [{ seat: 0, card: c("S", 5) }], hands: { 1: hand } });
    const myTurn = { ...waiting, turnIndex: 1 };
    assert.equal(getPlayableCardIds(myTurn, 1, "off"), null);
    assert.equal(getPlayableCardIds(waiting, 1, "turn"), null);
    assert.equal(getPlayableCardIds(myTurn, 1, "turn").size, 2);
    assert.equal(getPlayableCardIds(waiting, 1, "full").size, 2);
    assert.equal(getPlayableCardIds(myTurn, 1, "full").size, 2);
  });
});

describe("Puan tablosu takip işaretleri", () => {
  test("Taslakta seçilen eller, el başlayana kadar işaretlenmez", () => {
    const room = makeRoom({ status: "draft_penalties", currentGame: null,
      plannedPenalties: [{ type: "no_hearts", selectorIndex: 0 }] });
    const { penaltyPerPlayer, trumpPerPlayer, marks } = getSelectionMarks(room);
    assert.equal(penaltyPerPlayer, 3);
    assert.equal(trumpPerPlayer, 2);
    assert.ok(marks.every(m => m.penalty === 0 && m.trump === 0));
  });
  test("Biten eller ve oynanan el seçen oyuncuya ceza/koz olarak yazılır", () => {
    const room = makeRoom({
      handNumber: 14, currentGame: trumpGame("S", 2),
      scoreboard: [
        { handNo: 1, selectorIndex: 0, points: [0, 0, 0, 0] },
        { handNo: 2, selectorIndex: 0, points: [0, 0, 0, 0] },
        { handNo: 13, selectorIndex: 1, points: [0, 0, 0, 0] }
      ]
    });
    const { marks } = getSelectionMarks(room);
    assert.deepEqual(marks, [
      { penalty: 2, trump: 0 }, { penalty: 0, trump: 1 }, { penalty: 0, trump: 1 }, { penalty: 0, trump: 0 }
    ]);
  });
});

describe("Yeni oyun", async () => {
  const { buildNewGameRoom } = await import("../js/rules.js");

  test("Aynı oyuncularla sıfırdan başlar, eski oyundan veri kalmaz", () => {
    const old = makeRoom({
      status: "finished", handNumber: 20, currentGame: trumpGame("S"), scoreboard: [{ points: [1, 2, 3, 4] }],
      plannedPenalties: [{}], plannedTrumps: [{}], penaltyCounts: { rifki: 2 }, openHands: { 1: true }, claim: { id: "x" }
    });
    const next = buildNewGameRoom(old, dealHands());
    assert.equal(next.status, "draft_penalties");
    assert.equal(next.code, old.code);
    assert.equal(next.handNumber, 1);
    assert.equal(next.gameNo, 2);
    assert.deepEqual(Object.values(next.players).map(p => p.name).sort(), ["A", "B", "C", "D"]);
    assert.ok(Object.values(next.penaltyCounts).every(n => n === 0));
    for (const key of ["scoreboard", "plannedPenalties", "plannedTrumps", "currentGame", "openHands", "claim"]) {
      assert.equal(next[key], undefined, `${key} temizlenmeli`);
    }
    assert.equal(buildNewGameRoom({ ...old, gameNo: 2 }, {}).gameNo, 3);
  });
});

describe("Oturma düzeni", async () => {
  const { shuffleSeats, findSeatByName } = await import("../js/rules.js");
  const { PLAYERS, seededRandom } = await import("./helpers.js");

  test("shuffleSeats aynı 4 oyuncuyu 0-3 koltuklarına dağıtır, girdiyi değiştirmez", () => {
    const before = JSON.stringify(PLAYERS);
    const seated = shuffleSeats(PLAYERS, seededRandom(7));
    assert.deepEqual(Object.keys(seated), ["0", "1", "2", "3"]);
    assert.deepEqual(Object.values(seated).map(p => p.name).sort(), ["A", "B", "C", "D"]);
    assert.equal(JSON.stringify(PLAYERS), before);
  });

  test("shuffleSeats farklı düzenler üretir (giriş sırasına bağlı kalmaz)", () => {
    const rnd = seededRandom(42);
    const orders = new Set();
    for (let i = 0; i < 50; i++) orders.add(Object.values(shuffleSeats(PLAYERS, rnd)).map(p => p.name).join(""));
    assert.ok(orders.size > 5);
  });

  test("Firebase'in dizi olarak döndürdüğü oyuncu listesiyle de çalışır", () => {
    const seated = shuffleSeats(Object.values(PLAYERS), seededRandom(1));
    assert.equal(Object.keys(seated).length, 4);
  });

  test("findSeatByName büyük/küçük harf duyarsız koltuk bulur", () => {
    assert.equal(findSeatByName(PLAYERS, "c"), 2);
    assert.equal(findSeatByName(PLAYERS, "Z"), -1);
  });
});
