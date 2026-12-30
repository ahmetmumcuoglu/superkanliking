// =========================================================
// GEÇMİŞ OYUNLAR PENCERESİ (lobi)
// Kim kaç kez kazandı tablosu ve biten oyunların listesi.
// =========================================================
import { db } from "../firebase.js";
import { MODES } from "../rules.js";
import { getPlayerStats, getWinnerSeats, sortHistory } from "../history.js";

const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

const formatDate = ms => ms
  ? new Date(ms).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "Tarih yok";

export function renderHistoryHTML(records) {
  if (records.length === 0) return `<p class="modal-desc">Henüz kayıtlı oyun yok. Biten oyunlar burada listelenir.</p>`;

  const statsRows = getPlayerStats(records).map(p => `
    <tr>
      <td>${escapeHTML(p.name)}</td>
      <td><strong>${p.wins}</strong></td>
      <td>${p.games}</td>
      <td>%${Math.round((p.wins / p.games) * 100)}</td>
    </tr>`).join("");

  const games = sortHistory(records).map(record => {
    const winners = getWinnerSeats(record.totals);
    const order = [0, 1, 2, 3].sort((a, b) => record.totals[b] - record.totals[a]);
    return `
      <li class="history-game">
        <div class="history-meta">${formatDate(record.finishedAt)} · Oda ${escapeHTML(record.code)}${MODES[record.mode] ? ` · ${MODES[record.mode].label}` : ""}</div>
        <div class="history-scores">
          ${order.map(i => `<span class="${winners.includes(i) ? "winner" : ""}">${winners.includes(i) ? "🏆 " : ""}${escapeHTML(record.players[i])} <strong>${Number(record.totals[i])}</strong></span>`).join("")}
        </div>
      </li>`;
  }).join("");

  return `
    <h4 class="history-heading">Kim kaç kez kazandı</h4>
    <table class="score-table">
      <thead><tr><th>Oyuncu</th><th>Galibiyet</th><th>Oyun</th><th>Oran</th></tr></thead>
      <tbody>${statsRows}</tbody>
    </table>
    <h4 class="history-heading">Oyunlar (${records.length})</h4>
    <ul class="history-list">${games}</ul>`;
}

export function initHistory() {
  const modal = document.getElementById("history-modal");
  const content = document.getElementById("history-content");

  document.getElementById("btn-open-history").addEventListener("click", async () => {
    content.innerHTML = `<p class="modal-desc">Yükleniyor...</p>`;
    modal.classList.remove("hidden");
    try {
      const snap = await db.ref("history").once("value");
      content.innerHTML = renderHistoryHTML(Object.values(snap.val() || {}));
    } catch (err) {
      console.error(err);
      content.innerHTML = `<p class="modal-desc">Geçmiş oyunlar okunamadı. Bağlantını kontrol edip tekrar dene.</p>`;
    }
  });
  document.getElementById("btn-close-history").addEventListener("click", () => modal.classList.add("hidden"));
}
