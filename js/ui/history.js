// =========================================================
// GEÇMİŞ OYUNLAR PENCERESİ (lobi ve oyun içi üst bar)
// Her mod için ayrı sekme: çıkma/batma tablosu, achievementlar ve biten oyunlar.
// =========================================================
import { db } from "../firebase.js";
import { ACHIEVEMENT_CATEGORIES, getAchievements } from "../achievements.js";
import { MODES, getMode } from "../rules.js";
import { getPlayerStats, isUp, sortHistory } from "../history.js";
import { escapeHTML, renderPlayerLink } from "./common.js";

const formatDate = ms => ms
  ? new Date(ms).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "Tarih yok";

function renderAchievementsHTML(records, modeId) {
  const all = getAchievements(records, modeId);
  return ACHIEVEMENT_CATEGORIES.map(category => `
    <h5 class="achievement-category">${category.title}</h5>
    <ul class="achievement-list">${renderAchievementItemsHTML(all.filter(a => a.category === category.id))}</ul>`).join("");
}

function renderAchievementItemsHTML(achievements) {
  return achievements.map(({ icon, title, desc, ranking }) => {
    const best = ranking[0]?.value;
    const leaders = ranking.filter(r => r.value === best);
    const others = ranking.filter(r => r.value !== best);
    return `
      <li class="achievement ${ranking.length ? "" : "empty"}">
        <span class="achievement-icon" aria-hidden="true">${icon}</span>
        <div>
          <div class="achievement-title">${title}</div>
          <div class="achievement-desc">${desc}</div>
          ${ranking.length
            ? `<div class="achievement-best">${leaders.map(r => renderPlayerLink(r.name)).join(", ")} <strong>${best}</strong></div>`
            : `<div class="achievement-desc">Henüz kimse yok</div>`}
          ${others.length ? `<div class="achievement-desc">${others.map(r => `${renderPlayerLink(r.name)} ${r.value}`).join(" · ")}</div>` : ""}
        </div>
      </li>`;
  }).join("");
}

// modeId verilmezse en son oynanan modun sekmesi açılır. Hiç oyun yokken de achievementlar listelenir.
export function renderHistoryHTML(allRecords, modeId = null) {
  const activeId = modeId || getMode(sortHistory(allRecords)[0]).id;
  const tabs = `
    <div class="history-tabs">
      ${Object.values(MODES).map(m => `<button type="button" class="btn small ${m.id === activeId ? "active" : ""}" data-history-mode="${m.id}" aria-pressed="${m.id === activeId}">${m.label}</button>`).join("")}
    </div>`;
  const records = allRecords.filter(r => getMode(r).id === activeId);
  const achievements = `
    <h4 class="history-heading">Achievementlar</h4>
    ${renderAchievementsHTML(records, activeId)}`;
  if (records.length === 0) return `${tabs}<p class="modal-desc">Bu modda henüz biten oyun yok. Biten oyunlar burada listelenir.</p>${achievements}`;

  const statsRows = getPlayerStats(records).map(p => `
    <tr>
      <td>${renderPlayerLink(p.name)}</td>
      <td><strong>${p.ups}</strong></td>
      <td>${p.downs}</td>
      <td>${p.games}</td>
    </tr>`).join("");

  const games = sortHistory(records).map(record => {
    const order = [0, 1, 2, 3].sort((a, b) => record.totals[b] - record.totals[a]);
    return `
      <li class="history-game">
        <div class="history-meta">${formatDate(record.finishedAt)} · Oda ${escapeHTML(record.code)}</div>
        <div class="history-scores">
          ${order.map(i => `<span class="${isUp(record, i) ? "up" : ""}">${escapeHTML(record.players[i])} <strong>${Number(record.totals[i])}</strong></span>`).join("")}
        </div>
      </li>`;
  }).join("");

  return `${tabs}
    <h4 class="history-heading">Çıkma ve batma</h4>
    <table class="score-table">
      <thead><tr><th>Oyuncu</th><th>Çıkma</th><th>Batma</th><th>Oyun</th></tr></thead>
      <tbody>${statsRows}</tbody>
    </table>${achievements}
    <h4 class="history-heading">Oyunlar (${records.length})</h4>
    <ul class="history-list">${games}</ul>`;
}

export async function loadHistoryRecords() {
  const snap = await db.ref("history").once("value");
  return Object.values(snap.val() || {});
}

export function initHistory() {
  const modal = document.getElementById("history-modal");
  const content = document.getElementById("history-content");
  let records = [];

  content.addEventListener("click", e => {
    const tab = e.target.closest("[data-history-mode]");
    if (tab) content.innerHTML = renderHistoryHTML(records, tab.dataset.historyMode);
  });

  const open = async () => {
    content.innerHTML = `<p class="modal-desc">Yükleniyor...</p>`;
    modal.classList.remove("hidden");
    try {
      records = await loadHistoryRecords();
      content.innerHTML = renderHistoryHTML(records);
    } catch (err) {
      console.error(err);
      content.innerHTML = `<p class="modal-desc">Geçmiş oyunlar okunamadı. Bağlantını kontrol edip tekrar dene.</p>`;
    }
  };
  document.getElementById("btn-open-history").addEventListener("click", open);
  document.getElementById("btn-open-history-game").addEventListener("click", open);
  document.getElementById("btn-close-history").addEventListener("click", () => modal.classList.add("hidden"));
}
