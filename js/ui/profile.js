// =========================================================
// OYUNCU PROFİLİ PENCERESİ
// data-player taşıyan her isim (masa, Geçmiş Oyunlar) tıklanınca açılır.
// =========================================================
import { getProfile } from "../profile.js";
import { MODES } from "../rules.js";
import { escapeHTML } from "./common.js";
import { loadHistoryRecords } from "./history.js";

const formatNumber = (value, digits) => (value == null ? "–"
  : value.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits }));

const stat = (value, label, extraClass = "", title = "") => `
  <div class="profile-stat ${extraClass}" ${title ? `title="${title}"` : ""}>
    <strong>${value}</strong><span>${label}</span>
  </div>`;

function renderLastGamesHTML(lastGames) {
  if (!lastGames.length) return "";
  const names = { 1: "Çıktı", "-1": "Battı", 0: "Sıfır" };
  return `
    <div class="profile-section">
      <h4>Son ${lastGames.length} oyun <small>eskiden yeniye</small></h4>
      <div class="profile-form">
        ${lastGames.map(r => `<span class="${r > 0 ? "up" : r < 0 ? "down" : ""}">${names[r]}</span>`).join("")}
      </div>
    </div>`;
}

function renderBadgesHTML(badges, modeId) {
  if (!badges.length) return "";
  return `
    <div class="profile-section">
      <h4>Lider olduğu achievementlar</h4>
      <div class="profile-badges">
        ${badges.map(b => {
          const values = b.modes.map(m => (modeId ? m.value : `${m.label} ${m.value}`)).join(" · ");
          return `<button type="button" class="profile-badge" aria-label="${escapeHTML(`${b.title}: ${b.desc}. ${values}`)}"
            data-title="${escapeHTML(b.title)}" data-desc="${escapeHTML(b.desc)}" data-values="${escapeHTML(values)}">${b.icon}</button>`;
        }).join("")}
      </div>
      <div id="profile-badge-info" class="profile-badge-info">Ne olduğunu görmek için üzerine gel veya dokun.</div>
    </div>`;
}

export function renderProfileHTML(records, name, modeId = null) {
  const p = getProfile(records, name, modeId);
  const tabs = [{ id: "", label: "Tümü" }, ...Object.values(MODES)];
  return `
    <div class="history-tabs profile-tabs">
      ${tabs.map(t => `<button type="button" class="btn small ${t.id === (modeId || "") ? "active" : ""}" data-profile-mode="${t.id}" aria-pressed="${t.id === (modeId || "")}">${t.label}</button>`).join("")}
    </div>
    <div class="profile-head">
      <div class="profile-photo">
        ${p.photo ? `<img src="${escapeHTML(p.photo)}" alt="" />` : `<span aria-hidden="true">${escapeHTML([...p.name][0]?.toLocaleUpperCase("tr") || "?")}</span>`}
      </div>
      <div class="profile-names">
        <h3>${escapeHTML(p.name)}</h3>
        ${p.nick ? `<div class="profile-nick">${escapeHTML(p.nick)}</div>` : ""}
      </div>
      <div class="profile-stats main">
        ${stat(p.games, "Oyun")}${stat(p.ups, "Çıkma", "up")}${stat(p.downs, "Batma", "down")}
      </div>
    </div>
    <hr class="profile-divider" />
    <div class="profile-stats">
      ${stat(formatNumber(p.avgTricks, 1), "Ort. Koz", "", "Koz eli başına aldığı el")}
      ${stat(formatNumber(p.avgPenalty, 0), "Ort. Ceza", "", "Ceza eli başına yediği ceza puanı")}
      ${stat(p.rifkiTaken, "Alınan Rıfkı", "", "Yediği Rıfkı")}
      ${stat(formatNumber(p.rifkiGiven, 0), "Çakılan Rıfkı", "", "Başkasına yedirdiği Rıfkı")}
    </div>
    ${p.games ? "" : `<p class="modal-desc">${modeId ? "Bu modda henüz" : "Henüz"} biten oyunu yok.</p>`}
    ${renderLastGamesHTML(p.lastGames)}
    ${renderBadgesHTML(p.badges, modeId)}`;
}

export function initProfile() {
  const modal = document.getElementById("profile-modal");
  const content = document.getElementById("profile-content");
  let records = [];
  let openName = null;

  const open = async name => {
    openName = name;
    content.innerHTML = `<p class="modal-desc">Yükleniyor...</p>`;
    modal.classList.remove("hidden");
    try {
      const loaded = await loadHistoryRecords();
      if (openName !== name) return; // bu arada kapatıldı veya başka profil açıldı
      records = loaded;
      content.innerHTML = renderProfileHTML(records, name);
    } catch (err) {
      console.error(err);
      if (openName === name) content.innerHTML = `<p class="modal-desc">Profil okunamadı. Bağlantını kontrol edip tekrar dene.</p>`;
    }
  };
  const close = () => {
    openName = null;
    modal.classList.add("hidden");
  };

  // Masa her güncellemede yeniden çizildiği için isimler tek yerden dinlenir
  document.addEventListener("click", e => {
    const link = e.target.closest("[data-player]");
    if (link) open(link.dataset.player);
  });
  modal.addEventListener("click", e => { if (e.target === modal) close(); });
  document.getElementById("btn-close-profile").addEventListener("click", close);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && openName) close(); });

  content.addEventListener("click", e => {
    const tab = e.target.closest("[data-profile-mode]");
    if (tab) content.innerHTML = renderProfileHTML(records, openName, tab.dataset.profileMode || null);
  });
  const showBadge = e => {
    const badge = e.target.closest(".profile-badge");
    if (!badge) return;
    content.querySelectorAll(".profile-badge").forEach(b => b.classList.toggle("active", b === badge));
    const { title, desc, values } = badge.dataset;
    document.getElementById("profile-badge-info").innerHTML =
      `<strong>${escapeHTML(title)}</strong> ${escapeHTML(desc)} <em>${escapeHTML(values)}</em>`;
  };
  ["mouseover", "focusin", "click"].forEach(type => content.addEventListener(type, showBadge));
}
