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

// Aynı kişinin farklı oyunlarda kullandığı adlar (küçük harfle): istatistiklerde tek oyuncu sayılır
const NAME_ALIASES = { mandalina: "Ahmet", menemen: "Ahmet", gokce: "gg", "gökçe": "gg", karpuz: "gg", karpuzz: "gg" };

// İstatistiklerde gösterilecek ad
export const getPlayerName = name => NAME_ALIASES[name.trim().toLocaleLowerCase("tr")] || name.trim();

// Aynı kişi ada göre tanınır (büyük/küçük harf fark etmez, takma adlar birleştirilir)
export const getNameKey = name => getPlayerName(name).toLocaleLowerCase("tr");

export function getHistoryId(room) {
  const names = [0, 1, 2, 3].map(i => room.players?.[i]?.name);
  const text = JSON.stringify([names, (room.scoreboard || []).map(row => row.points)]);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return `${room.code}-${room.gameNo || 1}-${hash.toString(36)}`;
}

// Çıkma: oyunu artı puanla bitirmek; batma: eksi puanla bitirmek
export const isUp = (record, seat) => record.totals[seat] > 0;
export const isDown = (record, seat) => record.totals[seat] < 0;

// Yeniden eskiye; tarihi olmayanlar en sonda. order: sonradan eklenen tarihsiz oyunların kendi arasındaki sırası
export function sortHistory(records) {
  return [...records].sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0) || (b.order || 0) - (a.order || 0));
}

// Oyuncu başına oyun, çıkma ve batma sayısı. Aynı kişi ada göre tanınır (büyük/küçük harf fark etmez).
export function getPlayerStats(records) {
  const stats = new Map();
  for (const record of sortHistory(records)) {
    record.players.forEach((name, seat) => {
      const key = getNameKey(name);
      if (!stats.has(key)) stats.set(key, { name: getPlayerName(name), games: 0, ups: 0, downs: 0 });
      const entry = stats.get(key);
      entry.games++;
      if (isUp(record, seat)) entry.ups++;
      if (isDown(record, seat)) entry.downs++;
    });
  }
  return [...stats.values()].sort((a, b) =>
    b.ups - a.ups || a.downs - b.downs || a.name.localeCompare(b.name, "tr"));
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
