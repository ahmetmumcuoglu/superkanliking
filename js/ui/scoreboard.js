// 9. PUAN TABLOSU POP-UP
// =========================================================
// Puan tablosu butonlarını bağlar
import { getMode, getSelectionMarks, isTrumpRow } from "../rules.js";
import { state } from "../state.js";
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
      ${table("Koz", trumpRows, trumpTotals, "KOZ TOPLAMI", 0, trumpPerPlayer, "Henüz koz eli oynanmadı")}
    </div>
    <table class="score-table score-grand-total">
      <tbody>
        <tr>
          <td class="grand-label">GENEL TOPLAM</td>
          ${[0, 1, 2, 3].map(i => `<td class="${signClass(grandTotals[i])}"><span class="grand-name">${nameOf(i)}</span>${grandTotals[i]}</td>`).join("")}
        </tr>
      </tbody>
    </table>
  `;
}
