// 9. PUAN TABLOSU POP-UP
// =========================================================
// Puan tablosu butonlarını bağlar
import { getMode } from "../rules.js";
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

  table.querySelector("thead").innerHTML = `
    <tr>
      <th>El</th>
      <th>Oyun</th>
      <th>${players[0]?.name || "1"}</th>
      <th>${players[1]?.name || "2"}</th>
      <th>${players[2]?.name || "3"}</th>
      <th>${players[3]?.name || "4"}</th>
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
