// =========================================================
// GEÇMİŞ OYUNLAR (veri)
// Biten her oyunun özeti history/<kimlik> altına bir kez yazılır; oda silinse veya aynı
// odada yeni oyun başlasa da kalır. Kimlik oyunun içeriğinden hesaplandığı için dört
// oyuncunun tarayıcısı da aynı kaydı üretir ve oyun iki kez sayılmaz.
// =========================================================
import { getMode, getTotalScoreboardPoints } from "./rules.js";
import { state } from "./state.js";

export function buildHistoryRecord(room) {
  return {
    code: room.code,
    gameNo: room.gameNo || 1,
    mode: getMode(room).id,
    finishedAt: room.finishedAt || 0, // 0: tarih tutulmadan önce bitmiş oyun
    players: [0, 1, 2, 3].map(i => room.players?.[i]?.name || "?"),
    totals: getTotalScoreboardPoints(room),
    hands: (room.scoreboard || []).map(buildHandRecord)
  };
}

// Achievementlar bu ayrıntılardan hesaplanır (js/achievements.js). Olmayan alanlar hiç yazılmaz:
// Firebase undefined kabul etmez.
function buildHandRecord(row) {
  const hand = { label: row.gameLabel, type: row.gameType, isTrump: row.isTrump, selector: row.selectorIndex,
    points: row.points, manual: row.manual, claimedBy: row.claimedBy, tricks: row.tricks, bluffs: row.bluffs,
    cards: row.cards, left: row.left };
  return Object.fromEntries(Object.entries(hand).filter(([, value]) => value != null));
}

// Aynı kişi ada göre tanınır (büyük/küçük harf fark etmez)
export const getNameKey = name => name.trim().toLocaleLowerCase("tr");

export function getHistoryId(room) {
  const names = [0, 1, 2, 3].map(i => room.players?.[i]?.name);
  const text = JSON.stringify([names, (room.scoreboard || []).map(row => row.points)]);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return `${room.code}-${room.gameNo || 1}-${hash.toString(36)}`;
}

// En yüksek toplamı alan(lar); beraberlikte hepsi kazanmış sayılır
export function getWinnerSeats(totals) {
  const best = Math.max(...totals);
  return totals.map((_, i) => i).filter(i => totals[i] === best);
}

// Yeniden eskiye; tarihi olmayanlar en sonda
export function sortHistory(records) {
  return [...records].sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
}

// Oyuncu başına oyun ve galibiyet sayısı. Aynı kişi ada göre tanınır (büyük/küçük harf fark etmez).
export function getPlayerStats(records) {
  const stats = new Map();
  for (const record of sortHistory(records)) {
    const winners = getWinnerSeats(record.totals);
    record.players.forEach((name, seat) => {
      const key = getNameKey(name);
      if (!stats.has(key)) stats.set(key, { name: name.trim(), games: 0, wins: 0 });
      const entry = stats.get(key);
      entry.games++;
      if (winners.includes(seat)) entry.wins++;
    });
  }
  return [...stats.values()].sort((a, b) =>
    b.wins - a.wins || a.games - b.games || a.name.localeCompare(b.name, "tr"));
}

const handledIds = new Set();

// Oda "finished" olduğunda her tarayıcıda çağrılır; kayıt yoksa yazar.
// Hata oyunu etkilemez (örn. Firebase kurallarında history izni yoksa).
export async function saveFinishedGame(room) {
  if (room.status !== "finished" || !(room.scoreboard || []).length) return;
  const id = getHistoryId(room);
  if (handledIds.has(id)) return;
  handledIds.add(id);
  try {
    const ref = state.roomRef.root.child(`history/${id}`);
    if ((await ref.once("value")).exists()) return;
    await ref.set(buildHistoryRecord(room));
  } catch (err) {
    // Başka oyuncu aynı anda yazdıysa kural ikinci yazmayı reddeder; bu da buraya düşer
    console.warn("Oyun geçmişe yazılamadı:", err);
  }
}
