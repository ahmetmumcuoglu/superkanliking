// =========================================================
// OYUNCU PROFİLİ (saf hesap)
// Geçmiş kayıtlarından bir oyuncunun özeti. modeId verilmezse tüm modlar birlikte hesaplanır.
// =========================================================
import { getAchievements, getRifki, multiplier, readGame } from "./achievements.js";
import { isDown, isUp, sortHistory } from "./history.js";
import { getNameKey, getPlayer } from "./players.js";
import { MODES, getMode } from "./rules.js";

const LAST_GAMES = 5;
const average = values => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

export function getProfile(allRecords, name, modeId = null) {
  const key = getNameKey(name);
  const records = sortHistory(allRecords).filter(r => !modeId || getMode(r).id === modeId);
  const played = records.map(record => ({ record, game: readGame(record), seat: record.players.findIndex(p => getNameKey(p) === key) }))
    .filter(({ seat }) => seat >= 0);
  const hands = played.flatMap(({ game, seat }) => game.hands.map(hand => ({ hand, game, seat })));
  const rifkis = hands.map(({ hand, game, seat }) => ({ ...getRifki(hand, game.mode), seat })).filter(r => r.to != null);

  return {
    ...getPlayer(name),
    games: played.length,
    ups: played.filter(({ record, seat }) => isUp(record, seat)).length,
    downs: played.filter(({ record, seat }) => isDown(record, seat)).length,
    // Koz eli başına alınan el; elle girilen puandan el sayısı kesin bilinmediği için o eller sayılmaz
    avgTricks: average(hands.filter(({ hand }) => hand.isTrump && !hand.manual)
      .map(({ hand, game, seat }) => hand.points[seat] / (game.mode.points.trump * multiplier(game, hand, seat)))),
    avgPenalty: average(hands.filter(({ hand }) => !hand.isTrump).map(({ hand, seat }) => hand.points[seat])),
    rifkiTaken: rifkis.filter(r => r.to === r.seat).length,
    // Başkasına çaktığı Rıfkı; eski kayıtlarda kimin attığı yoktur, hiç bilinmiyorsa null
    rifkiGiven: rifkis.some(r => r.from != null) ? rifkis.filter(r => r.from === r.seat && r.to !== r.seat).length : null,
    // Eskiden yeniye: 1 çıktı, -1 battı, 0 tam sıfır
    lastGames: played.slice(0, LAST_GAMES).map(({ record, seat }) => Math.sign(record.totals[seat])).reverse(),
    badges: getBadges(records, key, modeId)
  };
}

// Oyuncunun (tek başına veya ortak) birinci olduğu achievementlar; modlar ayrı ayrı sayılır
function getBadges(records, key, modeId) {
  const badges = new Map();
  for (const mode of Object.values(MODES).filter(m => !modeId || m.id === modeId)) {
    const modeRecords = records.filter(r => getMode(r).id === mode.id);
    for (const { id, icon, title, desc, ranking } of getAchievements(modeRecords, mode.id)) {
      const own = ranking.find(r => getNameKey(r.name) === key);
      if (!own || own.value !== ranking[0].value) continue;
      if (!badges.has(id)) badges.set(id, { id, icon, title, desc, modes: [] });
      badges.get(id).modes.push({ label: mode.label, value: own.value });
    }
  }
  return [...badges.values()];
}
