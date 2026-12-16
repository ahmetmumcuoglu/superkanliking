// 9. PUAN TABLOSU POP-UP
// =========================================================
// Puan tablosu butonlarını bağlar
import { getMode, getSelectionMarks } from "../rules.js";
import { state } from "../state.js";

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

export function renderScoreboard(room) {
  const players = room.players || {};
  const board = room.scoreboard || [];
  const table = document.getElementById("scoreboard-table");

  const { penaltyPerPlayer, trumpPerPlayer, marks } = getSelectionMarks(room);
  const shapes = (count, used, cls, label) =>
    Array.from({ length: count }, (_, i) =>
      `<span class="${cls} ${i < used ? "used" : ""}" title="${label}"></span>`).join("");

  table.querySelector("thead").innerHTML = `
    <tr>
      <th>El</th>
      <th>Oyun</th>
      ${[0, 1, 2, 3].map(i => `
        <th>
          <div>${players[i]?.name || i + 1}</div>
          <div class="selection-marks" aria-label="Ceza: ${marks[i].penalty}/${penaltyPerPlayer}, Koz: ${marks[i].trump}/${trumpPerPlayer}">
            ${shapes(penaltyPerPlayer, marks[i].penalty, "mark-penalty", "Ceza")}
            ${shapes(trumpPerPlayer, marks[i].trump, "mark-trump", "Koz")}
          </div>
        </th>`).join("")}
    </tr>
  `;

  const totals = [0, 0, 0, 0];
  table.querySelector("tbody").innerHTML = board.map(row => {
    row.points.forEach((p, idx) => (totals[idx] += p));
    return `
      <tr>
        <td>${row.handNo}</td>
        <td>${row.gameLabel}${row.manual ? `<span class="manual-tag">(manuel)</span>` : ""}${row.claimedBy != null ? `<span class="claim-tag">(${(room.players || {})[row.claimedBy]?.name || "?"} el açtı)</span>` : ""}</td>
        ${row.points.map((pts, idx) => {
          const is2xCell = row.is2x && row.selectorIndex === idx;
          return `<td>${pts}${is2xCell ? `<span class="x2-tag">${getMode(room).selectorMultiplier}x</span>` : ""}</td>`;
        }).join("")}
      </tr>
    `;
  }).join("");

  table.querySelector("tfoot").innerHTML = `
    <tr>
      <td colspan="2">TOPLAM</td>
      <td>${totals[0]}</td>
      <td>${totals[1]}</td>
      <td>${totals[2]}</td>
      <td>${totals[3]}</td>
    </tr>
  `;
}
