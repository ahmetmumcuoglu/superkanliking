// SON EL BUTONU (sürüklenebilir, üzerine gelince 4 kartı açar)
// =========================================================
import { getTrickWinner } from "../rules.js";
import { state } from "../state.js";
import { getSeatMap, renderCardHTML } from "./common.js";

export const LAST_TRICK_POS_KEY = "king.lastTrickPos"; // Konum bu cihazda saklanır
let lastTrickRenderedKey = null;
let lastTrickPinned = false;
let lastTrickHideTimer = null;

export function updateLastTrickWidget(room) {
  const widget = document.getElementById("last-trick-widget");
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");

  if (room.status !== "playing") {
    widget.classList.add("hidden");
    hideLastTrickPopover(true);
    lastTrickRenderedKey = null;
    return;
  }

  const wasHidden = widget.classList.contains("hidden");
  widget.classList.remove("hidden");
  if (wasHidden) applyLastTrickPosition();

  const lastTrick = Array.isArray(room.lastTrick) ? room.lastTrick : [];
  const hasTrick = lastTrick.length > 0;
  btn.classList.toggle("empty", !hasTrick);
  if (!hasTrick) hideLastTrickPopover(true);

  const key = lastTrick.map(t => `${t.seat}:${t.card.id}`).join("|");
  if (key === lastTrickRenderedKey) return;
  lastTrickRenderedKey = key;

  if (!hasTrick) {
    popover.innerHTML = "";
    return;
  }

  const players = room.players || {};
  const winner = getTrickWinner(lastTrick, room.currentGame);
  // Oyuncunun bakış açısına göre: kendisi güney, karşısı kuzey, sağı doğu, solu batı
  const seatMap = getSeatMap();
  const directions = [
    { pos: "top", cls: "dir-north" },
    { pos: "left", cls: "dir-west" },
    { pos: "right", cls: "dir-east" },
    { pos: "bottom", cls: "dir-south" }
  ];
  popover.innerHTML = `
    <div class="last-trick-popover-title">Son El</div>
    <div class="last-trick-compass">
      ${directions.map(({ pos, cls }) => {
        const seat = seatMap[pos];
        const item = lastTrick.find(t => t.seat === seat);
        if (!item) return "";
        const isWinner = seat === winner.seat;
        const name = seat === state.mySeatIndex ? "Sen" : (players[seat]?.name || "?");
        return `
          <div class="last-trick-item ${cls} ${isWinner ? "winner" : ""}">
            ${renderCardHTML(item.card, false, false)}
            <div class="last-trick-name">${name}</div>
            ${isWinner ? `<div class="last-trick-won">Aldı</div>` : ""}
          </div>
        `;
      }).join("")}
    </div>
  `;
  if (!popover.classList.contains("hidden")) positionLastTrickPopover();
}

export function showLastTrickPopover() {
  clearTimeout(lastTrickHideTimer);
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");
  if (btn.classList.contains("empty")) return;
  popover.classList.remove("hidden");
  positionLastTrickPopover();
}

export function hideLastTrickPopover(force = false) {
  clearTimeout(lastTrickHideTimer);
  if (lastTrickPinned && !force) return;
  if (force) lastTrickPinned = false;
  document.getElementById("last-trick-popover").classList.add("hidden");
}

// Açılan kartları butonun üstüne (yer yoksa altına) ve ekranın içinde kalacak şekilde yerleştir
export function positionLastTrickPopover() {
  const btnRect = document.getElementById("last-trick-btn").getBoundingClientRect();
  const popover = document.getElementById("last-trick-popover");
  const pRect = popover.getBoundingClientRect();
  const margin = 8;

  let top = btnRect.top - pRect.height - margin;
  if (top < margin) top = btnRect.bottom + margin;
  top = Math.min(Math.max(margin, top), window.innerHeight - pRect.height - margin);

  let left = btnRect.left + btnRect.width / 2 - pRect.width / 2;
  left = Math.min(Math.max(margin, left), window.innerWidth - pRect.width - margin);

  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

export function readLastTrickPosition() {
  try {
    const pos = JSON.parse(localStorage.getItem(LAST_TRICK_POS_KEY));
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) return pos;
  } catch (e) { /* geçersiz kayıt: varsayılana dön */ }
  return null;
}

// Konum ekran oranı olarak saklanır; pencere boyutu değişince de ekranın içinde kalır
export function applyLastTrickPosition(pos = readLastTrickPosition()) {
  const widget = document.getElementById("last-trick-widget");
  const w = widget.offsetWidth || 90;
  const h = widget.offsetHeight || 40;
  const maxX = Math.max(0, window.innerWidth - w);
  const maxY = Math.max(0, window.innerHeight - h);

  const x = pos ? pos.x * window.innerWidth : maxX - 16; // varsayılan: sağ alt, masa ile kendi ismin arası
  const y = pos ? pos.y * window.innerHeight : (window.innerHeight < 500 ? maxY - 8 : window.innerHeight * 0.72); // yatay telefonda en altta

  widget.style.left = `${Math.min(Math.max(0, x), maxX)}px`;
  widget.style.top = `${Math.min(Math.max(0, y), maxY)}px`;
}

export function initLastTrickWidget() {
  const widget = document.getElementById("last-trick-widget");
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");
  let drag = null;

  // Fare ile üzerine gelince aç, çıkınca kapat
  [btn, popover].forEach(el => {
    el.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse" && !drag?.moved) showLastTrickPopover();
    });
    el.addEventListener("pointerleave", e => {
      if (e.pointerType === "mouse") {
        lastTrickHideTimer = setTimeout(() => hideLastTrickPopover(), 150);
      }
    });
  });

  // Sürükle-bırak (fare ve dokunmatik); sürüklemeden tıklamak kartları sabitler/kapatır
  btn.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const rect = widget.getBoundingClientRect();
    drag = { startX: e.clientX, startY: e.clientY, offX: e.clientX - rect.left, offY: e.clientY - rect.top, moved: false };
    btn.setPointerCapture(e.pointerId);
  });

  btn.addEventListener("pointermove", e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      widget.classList.add("dragging");
      hideLastTrickPopover(true);
    }
    applyLastTrickPosition({
      x: (e.clientX - drag.offX) / window.innerWidth,
      y: (e.clientY - drag.offY) / window.innerHeight
    });
  });

  const endDrag = e => {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    widget.classList.remove("dragging");
    if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);

    if (wasDrag) {
      const rect = widget.getBoundingClientRect();
      localStorage.setItem(LAST_TRICK_POS_KEY, JSON.stringify({
        x: rect.left / window.innerWidth,
        y: rect.top / window.innerHeight
      }));
      return;
    }

    if (e.type !== "pointerup") return;
    // Tıklama: kartları açık sabitle / kapat (dokunmatik ekranlarda açmanın yolu)
    if (lastTrickPinned) {
      hideLastTrickPopover(true);
    } else {
      lastTrickPinned = true;
      showLastTrickPopover();
    }
  };
  btn.addEventListener("pointerup", endDrag);
  btn.addEventListener("pointercancel", endDrag);

  // Dışarı tıklayınca sabitlenmiş kartları kapat
  document.addEventListener("pointerdown", e => {
    if (lastTrickPinned && !widget.contains(e.target)) hideLastTrickPopover(true);
  });

  window.addEventListener("resize", () => {
    if (widget.classList.contains("hidden")) return;
    applyLastTrickPosition();
    if (!popover.classList.contains("hidden")) positionLastTrickPopover();
  });
}

