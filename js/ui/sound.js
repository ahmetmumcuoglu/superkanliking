// =========================================================
// SESLER
// Ses dosyası yoktur, kısa sesler tarayıcıda üretilir. Başta kapalıdır; her oyuncu
// ⋯ menüsünden kendi tarayıcısı için açar.
// =========================================================
const KEY = "sound";
let enabled = false;
let ctx = null;

// Tarayıcılar sesi ancak bir dokunuştan sonra açar: ilk dokunuşta hazırlanır
function unlock() {
  if (!enabled) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx ||= new AudioCtx();
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}

function envelope(at, length, volume) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ctx.destination);
  return gain;
}

// Kartın çuhaya sürtünmesi: süzülmüş kısa hışırtı
function swish(at, length, frequency, volume) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  filter.Q.value = 0.8;
  source.connect(filter).connect(envelope(at, length, volume));
  source.start(at);
}

function tone(at, length, frequency, volume) {
  const osc = ctx.createOscillator();
  osc.frequency.value = frequency;
  osc.connect(envelope(at, length, volume));
  osc.start(at);
  osc.stop(at + length);
}

const SOUNDS = {
  card: t => { swish(t, 0.07, 1800, 0.5); tone(t, 0.06, 150, 0.25); },
  take: t => [0, 0.06, 0.12].forEach(d => swish(t + d, 0.12, 1100, 0.3)),
  turn: t => { tone(t, 0.22, 660, 0.16); tone(t + 0.12, 0.35, 880, 0.16); }
};

export function playSound(name) {
  if (!enabled || ctx?.state !== "running") return;
  SOUNDS[name](ctx.currentTime);
}

export function initSound() {
  const toggle = document.getElementById("sound-toggle");
  try { enabled = localStorage.getItem(KEY) === "on"; } catch { /* gizli sekme vb. */ }
  toggle.checked = enabled;
  toggle.addEventListener("change", () => {
    enabled = toggle.checked;
    try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch { /* yalnız bu açılışta geçerli olur */ }
    if (!enabled) return;
    unlock();
    setTimeout(() => playSound("turn"), 80); // açıldığı duyulsun
  });
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("keydown", unlock);
}
