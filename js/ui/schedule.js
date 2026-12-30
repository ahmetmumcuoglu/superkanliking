// =========================================================
// OYUN SIRASI (üst bar)
// Üst barda oynanan oyun ve seçen kişi yazar: "1. Kupa Almaz (Selim)".
// Mod önceden belirlenmiş bir sıra kullanıyorsa (Süper Kanlı gibi) düğmeye
// tıklanınca tüm ceza ve koz elleri seçenlerin isimleriyle listelenir.
// Sıra önceden belirlenmeyen modlarda yalnızca mevcut oyun görünür.
// =========================================================
import { getFirstTrumpHand, getMode, isTrumpHand } from "../rules.js";

let popoverOpen = false;

export function initGameSchedule() {
  const btn = document.getElementById("hud-current-game");
  const popover = document.getElementById("game-schedule-popover");

  btn.addEventListener("click", e => {
    e.stopPropagation();
    if (btn.disabled) return;
    setPopoverOpen(!popoverOpen);
  });
  popover.addEventListener("click", e => e.stopPropagation());
  document.addEventListener("click", () => setPopoverOpen(false));
  btn.addEventListener("keydown", e => {
    if (e.key === "Escape") setPopoverOpen(false);
  });
  popover.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      setPopoverOpen(false);
      btn.focus();
    }
  });
}

function setPopoverOpen(open) {
  const btn = document.getElementById("hud-current-game");
  const popover = document.getElementById("game-schedule-popover");
  popoverOpen = open && !btn.disabled;
  popover.classList.toggle("hidden", !popoverOpen);
  btn.setAttribute("aria-expanded", String(popoverOpen));
}

// Önceden belirlenen sıra: her öğe için el numarası, listedeki sırası ve durumu
export function getSchedule(room) {
  const mode = getMode(room);
  const firstTrump = getFirstTrumpHand(mode);
  const build = (items, firstHand) => (items || []).map((item, idx) => {
    const handNo = firstHand + idx;
    return {
      no: idx + 1,
      handNo,
      label: item.label,
      selectorIndex: item.selectorIndex,
      status: handNo < room.handNumber ? "done" : handNo === room.handNumber ? "current" : "upcoming"
    };
  });
  return {
    penalties: build(room.plannedPenalties, 1),
    trumps: build(room.plannedTrumps, firstTrump)
  };
}

// Üst bardaki metin: "1. Kupa Almaz (Selim)"
export function getCurrentGameText(room) {
  const players = room.players || {};
  const game = room.currentGame;
  if (room.status === "select_game") return `${players[room.selectorIndex ?? 0]?.name || "?"} oyun seçiyor`;
  if (!game) return "Seçim Aşaması";

  const name = players[game.selectorIndex]?.name || "";
  const schedule = getSchedule(room);
  const list = isTrumpHand(getMode(room), room.handNumber) ? schedule.trumps : schedule.penalties;
  const current = list.find(item => item.handNo === room.handNumber);
  const prefix = current ? `${current.no}. ` : "";
  return `${prefix}${game.label}${name ? ` (${name})` : ""}`;
}

export function renderGameSchedule(room) {
  const btn = document.getElementById("hud-current-game");
  const popover = document.getElementById("game-schedule-popover");
  const players = room.players || {};
  const schedule = getSchedule(room);
  const hasSchedule = schedule.penalties.length > 0 || schedule.trumps.length > 0;

  btn.querySelector(".hud-game-text").textContent = getCurrentGameText(room);
  btn.disabled = !hasSchedule;
  btn.classList.toggle("has-schedule", hasSchedule);
  if (!hasSchedule) {
    setPopoverOpen(false);
    popover.innerHTML = "";
    return;
  }

  const section = (title, items) => {
    if (!items.length) return "";
    return `
      <div class="schedule-section">
        <div class="schedule-title">${title}</div>
        <ol class="schedule-list">
          ${items.map(item => `
            <li class="schedule-item ${item.status}"${item.status === "current" ? ` aria-current="step"` : ""}>
              <span class="schedule-no">${item.no}.</span>
              <span class="schedule-label">${escapeHTML(item.label)}</span>
              <span class="schedule-name">${escapeHTML(players[item.selectorIndex]?.name || "")}</span>
            </li>`).join("")}
        </ol>
      </div>`;
  };

  popover.innerHTML = section("Cezalar", schedule.penalties) + section("Kozlar", schedule.trumps);
}

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, ch => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}
