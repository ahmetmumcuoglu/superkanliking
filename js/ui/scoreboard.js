// 9. PUAN TABLOSU POP-UP
// =========================================================
// Puan tablosu butonlarını bağlar
import { getMode, getRemainingPenaltyGames, getSelectionMarks, isPerHandSelection, isTrumpRow } from "../rules.js";
import { state } from "../state.js";
import { penaltyIconSVG } from "./penalty-icons.js";
import { prefersReducedMotion } from "./penalty-effects.js";
import { escapeHTML, renderAvatarHTML, renderSelectionMarksHTML } from "./common.js";

export function initScoreboard() {
  document.getElementById("btn-open-scoreboard").addEventListener("click", () => {
    if (!state.currentRoomData) return;
    renderScoreboard(state.currentRoomData);
    document.getElementById("scoreboard-modal").classList.remove("hidden");
  });

  document.getElementById("btn-close-scoreboard").addEventListener("click", () => {
    document.getElementById("scoreboard-modal").classList.add("hidden");
  });
}

// Oyunun el başında seçildiği modlarda (Klasik King, Çift Ceza) hangi cezanın kaç kez daha oynanacağı:
// her ceza hakkı bir imge, oynananlar soluk.
// Süper Kanlı'da tüm sıra baştan bellidir, üst bardaki listede görünür.
function renderRemainingGamesHTML(room) {
  if (!isPerHandSelection(getMode(room)) || room.status === "finished") return "";
  return `
    <section class="remaining-games">
      <h4>Kalan Cezalar</h4>
      <ul>
        ${getRemainingPenaltyGames(room).map(({ type, label, quota, left }) => `
          <li role="img" aria-label="${label}: ${left} kaldı" title="${label}: ${left} kaldı">
            ${Array.from({ length: quota }, (_, i) => penaltyIconSVG(type, i < left ? "" : "used")).join("")}
          </li>`).join("")}
      </ul>
    </section>`;
}

// Ceza elleri ve koz elleri iki ayrı tabloda yan yana; her tablonun altında kendi toplamı,
// en altta genel toplam. Dar ekranda tablolar alt alta iner.
export function renderScoreboard(room) {
  const players = room.players || {};
  const board = room.scoreboard || [];
  const mode = getMode(room);
  const { penaltyPerPlayer, trumpPerPlayer, marks } = getSelectionMarks(room);

  const penaltyRows = board.filter(row => !isTrumpRow(mode, row));
  const trumpRows = board.filter(row => isTrumpRow(mode, row));
  const sum = rows => [0, 1, 2, 3].map(i => rows.reduce((t, row) => t + (row.points?.[i] || 0), 0));
  const penaltyTotals = sum(penaltyRows);
  const trumpTotals = sum(trumpRows);
  const grandTotals = penaltyTotals.map((p, i) => p + trumpTotals[i]);

  const nameOf = i => escapeHTML(players[i]?.name || i + 1);
  const signClass = total => (total > 0 ? "up" : total < 0 ? "down" : "");

  const header = (title, penaltyMarks, trumpMarks) => `
    <tr>
      <th class="col-no">El</th>
      <th class="col-game">${title}</th>
      ${[0, 1, 2, 3].map(i => `
        <th>
          <div class="score-avatar">${renderAvatarHTML(players[i]?.name || "?")}</div>
          <div class="score-name">${nameOf(i)}</div>
          ${renderSelectionMarksHTML(marks[i], penaltyMarks, trumpMarks)}
        </th>`).join("")}
    </tr>`;

  const rowHTML = row => `
    <tr>
      <td>${row.handNo}</td>
      <td>${row.gameLabel}${row.manual ? `<span class="manual-tag">(manuel)</span>` : ""}${row.claimedBy != null ? `<span class="claim-tag">(${nameOf(row.claimedBy)} el açtı)</span>` : ""}</td>
      ${row.points.map((pts, idx) => {
        const is2xCell = row.is2x && row.selectorIndex === idx;
        return `<td>${pts}${is2xCell ? `<span class="x2-tag">${mode.selectorMultiplier}x</span>` : ""}</td>`;
      }).join("")}
    </tr>`;

  const table = (title, rows, totals, totalLabel, penaltyMarks, trumpMarks, emptyText) => `
    <div class="table-wrapper">
      <table class="score-table">
        <thead>${header(title, penaltyMarks, trumpMarks)}</thead>
        <tbody>${rows.length ? rows.map(rowHTML).join("") : `<tr class="empty-row"><td colspan="6">${emptyText}</td></tr>`}</tbody>
        <tfoot>
          <tr>
            <td colspan="2">${totalLabel}</td>
            ${totals.map(t => `<td>${t}</td>`).join("")}
          </tr>
        </tfoot>
      </table>
    </div>`;

  document.getElementById("scoreboard-content").innerHTML = `
    <div class="score-tables">
      ${table("Ceza", penaltyRows, penaltyTotals, "CEZA TOPLAMI", penaltyPerPlayer, 0, "Henüz ceza eli oynanmadı")}
      <div>
        ${table("Koz", trumpRows, trumpTotals, "KOZ TOPLAMI", 0, trumpPerPlayer, "Henüz koz eli oynanmadı")}
        ${renderRemainingGamesHTML(room)}
      </div>
    </div>
    <table class="score-table score-grand-total">
      <tbody>
        <tr>
          <td class="grand-label">GENEL TOPLAM</td>
          ${[0, 1, 2, 3].map(i => `<td class="${signClass(grandTotals[i])}"><span class="grand-name">${nameOf(i)}</span><span class="grand-value">${grandTotals[i]}</span></td>`).join("")}
        </tr>
      </tbody>
    </table>
  `;
}

// El sonunda açılan tabloda genel toplamlar, bu elin puanı eklenmeden önceki değerden sayarak değişir.
// Oda bu sırada güncellenirse tablo yeniden çizilir, sayım kaldığı yerden sürer.
const COUNT_MS = 900;
let countKey = null;
let countStart = 0;

export function countUpTotals(room) {
  const board = room.scoreboard || [];
  if (!board.length || prefersReducedMotion()) return;
  const key = `${room.code}|${room.gameNo || 1}|${board.length}`;
  const isNew = key !== countKey;
  if (isNew) {
    countKey = key;
    countStart = performance.now();
  }
  const to = [0, 1, 2, 3].map(i => board.reduce((t, row) => t + (row.points?.[i] || 0), 0));
  const from = to.map((total, i) => total - (board.at(-1).points?.[i] || 0));

  const step = () => {
    if (key !== countKey) return; // başka bir elin sayımı başladı
    const p = Math.min(1, Math.max(0, (performance.now() - countStart) / COUNT_MS));
    const eased = 1 - (1 - p) ** 3;
    document.querySelectorAll(".score-grand-total .grand-value").forEach((el, i) => {
      // Puanlar onun katıdır; sayarken de öyle görünür
      el.textContent = p === 1 ? to[i] : Math.round((from[i] + (to[i] - from[i]) * eased) / 10) * 10;
    });
    if (p < 1 && isNew) requestAnimationFrame(step);
  };
  step();
}
