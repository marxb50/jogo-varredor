/**
 * Main entrypoint for Faxineiro Acrobático — Remaster (2.5D WebGL).
 */

import { STAGES, toWorldX, toWorldY } from './levels.js';
import { GameSimulation } from './physics.js';
import { Renderer25D } from './renderer3d.js';
import { sound } from './audio.js';

const STORAGE_KEY = 'faxineiro_acrobatico_remaster_best';

const $ = (id) => document.getElementById(id);
const canvas = $('webglCanvas');
const renderer = new Renderer25D(canvas);

let stageIndex = 0;
let uiState = 'TITLE'; // TITLE | PLAYING | STAGE_CLEAR
let sim = new GameSimulation(STAGES[0], onGameEvent);

const keys = new Set();
const keyMap = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump',
  KeyX: 'sweep', KeyK: 'sweep',
  KeyC: 'spin', KeyL: 'spin',
  KeyV: 'super', KeyE: 'super',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

function readBest() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}
function saveBest(id, rank, timeSec) {
  const order = { B: 1, A: 2, S: 3, SS: 4 };
  const all = readBest();
  const prev = all[id];
  if (!prev || order[rank] > order[prev.rank] || (order[rank] === order[prev.rank] && timeSec < prev.time)) {
    all[id] = { rank, time: Math.round(timeSec) };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch {}
  }
  refreshBestBadges();
}
function refreshBestBadges() {
  const all = readBest();
  document.querySelectorAll('[data-best]').forEach((el) => {
    const b = all[el.dataset.best];
    el.textContent = b ? `Recorde: ${b.rank} • ${fmtTime(b.time)}` : 'Novo!';
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function spawnPopup(wx, wy, text, isEnemy = false) {
  const layer = $('popup-layer');
  if (!layer) return;
  const pt = renderer.projectToScreen(wx, wy);
  const el = document.createElement('div');
  el.className = 'fx-popup' + (isEnemy ? ' is-enemy' : '');
  el.textContent = text;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 860);
}

function onGameEvent(type, payload = {}) {
  const wx = toWorldX(payload.x ?? sim.player.x);
  const wy = toWorldY(payload.y ?? sim.player.y);
  switch (type) {
    case 'jump':
      sound.playJump(payload.isDouble);
      renderer.emitBurst(wx, wy, 8, 0xe8f5d8, 2.8);
      break;
    case 'sweep':
      if (!payload.auto) sound.playSweep(payload.hit || 1);
      renderer.emitBurst(wx, wy, payload.hit === 3 ? 16 : 6, payload.hit === 3 ? 0xffd438 : 0x8eff1a, payload.auto ? 2.8 : 3.8);
      break;
    case 'spin':
      sound.playSpinDash();
      renderer.emitBurst(wx, wy, 14, 0x22d3ee, 4.4);
      break;
    case 'dive_land':
      sound.playSweep(3);
      renderer.emitBurst(wx, wy, 20, 0xffd438, 5.2);
      spawnPopup(wx, wy + 1.2, 'MERGULHO!', true);
      break;
    case 'pogo':
      sound.playPogo();
      renderer.emitBurst(wx, wy, 12, 0x8eff1a, 4.0);
      spawnPopup(wx, wy + 1.1, 'POGO!');
      break;
    case 'clean':
      sound.playClean(payload.combo);
      renderer.emitBurst(wx, wy, 12, 0xffd438, 3.6);
      spawnPopup(wx, wy + 0.85, payload.combo >= 3 ? `LIMPO! ${payload.combo}×` : '+120 LIMPO!');
      break;
    case 'enemy_hit':
      sound.playEnemyHit();
      renderer.emitBurst(wx, wy, 18, 0xe87a24, 5.0);
      spawnPopup(wx, wy + 1.2, `VARRIDO! ${payload.combo}×`, true);
      break;
    case 'super':
      sound.playSuper();
      renderer.emitBurst(wx, wy, 40, 0xffd438, 8.2);
      spawnPopup(wx, wy + 1.6, 'SUPER LIMPEZA!', true);
      break;
    case 'hurt':
      sound.playHurt();
      renderer.emitBurst(wx, wy, 12, 0xff4d4d, 3.8);
      break;
    case 'victory':
      sound.playVictory();
      renderer.emitBurst(wx, wy + 1.0, 50, 0x8eff1a, 7.5);
      renderer.emitBurst(wx, wy + 1.2, 40, 0xffd438, 8.2);
      saveBest(sim.stage.id, payload.rank, sim.elapsed);
      showClearOverlay();
      break;
  }
}

function getInput() {
  const touch = window.__VARREDOR_TOUCH__ || {};
  const inp = { left: false, right: false, up: false, down: false, jump: false, sweep: false, spin: false, super: false, sprint: false };
  for (const code of keys) {
    const act = keyMap[code];
    if (act) inp[act] = true;
  }
  if (keys.has('ArrowUp') || keys.has('KeyW')) inp.jump = true;
  for (const k of Object.keys(inp)) {
    if (touch[k]) inp[k] = true;
  }
  return inp;
}

function loadStage(idx) {
  stageIndex = ((idx % STAGES.length) + STAGES.length) % STAGES.length;
  sim = new GameSimulation(STAGES[stageIndex], onGameEvent);
  renderer.buildStage(sim);
  $('stage-label').textContent = `${STAGES[stageIndex].code} • ${STAGES[stageIndex].name.toUpperCase()} — REMASTER`;
  $('clear-overlay').classList.add('is-hidden');
  updateHud();
}

function startGame() {
  sound.unlock();
  uiState = 'PLAYING';
  $('title-overlay').classList.add('is-hidden');
  $('clear-overlay').classList.add('is-hidden');
  loadStage(stageIndex);
}

function showClearOverlay() {
  uiState = 'STAGE_CLEAR';
  $('clear-title').textContent = `${sim.stage.name} Concluída!`;
  $('clear-rank').textContent = sim.rank;
  $('clear-clean').textContent = `${sim.getCleanPct()}%`;
  $('clear-combo').textContent = `${sim.maxCombo}×`;
  $('clear-score').textContent = String(sim.score);
  $('clear-time').textContent = fmtTime(sim.elapsed);
  $('btn-next').textContent = stageIndex < STAGES.length - 1 ? 'Próxima Fase →' : 'Voltar à Fase 1 ↻';
  $('clear-overlay').classList.remove('is-hidden');
}

function updateHud() {
  const pct = sim.getCleanPct();
  $('clean-pct').textContent = `${pct}%`;
  $('clean-bar').style.width = `${pct}%`;
  const sc = Math.round(sim.superCharge);
  $('super-pct').textContent = `${sc}%`;
  $('super-bar').style.width = `${sc}%`;
  const superCard = document.querySelector('.meter-super');
  const touchSuper = $('btn-touch-super');
  if (sc >= 100) {
    superCard?.classList.add('is-ready');
    touchSuper?.classList.remove('is-locked');
    touchSuper?.classList.add('is-ready');
  } else {
    superCard?.classList.remove('is-ready');
    touchSuper?.classList.add('is-locked');
    touchSuper?.classList.remove('is-ready');
  }
  $('combo-val').textContent = `${sim.combo}×`;
  $('combo-pill').classList.toggle('is-hot', sim.combo >= 3);
  $('score-val').textContent = String(sim.score);
  $('time-val').textContent = fmtTime(sim.elapsed);
}

// --- Input bindings ---
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (uiState === 'PLAYING' || uiState === 'STAGE_CLEAR') sound.unlock();
  if (e.code === 'KeyM') {
    const m = sound.toggleMute();
    $('btn-mute').textContent = m ? '🔇' : '🔊';
  }
  if (e.code === 'KeyR' && uiState !== 'TITLE') {
    uiState = 'PLAYING';
    loadStage(stageIndex);
  }
  if (e.code === 'Enter' && uiState === 'TITLE') startGame();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

document.querySelectorAll('.stage-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stage-btn').forEach((b) => b.classList.remove('is-selected'));
    btn.classList.add('is-selected');
    stageIndex = Number(btn.dataset.stage || 0);
    loadStage(stageIndex);
  });
});

$('btn-play').addEventListener('click', startGame);
$('btn-replay').addEventListener('click', () => { uiState = 'PLAYING'; loadStage(stageIndex); });
$('btn-next').addEventListener('click', () => { uiState = 'PLAYING'; loadStage((stageIndex + 1) % STAGES.length); });
$('btn-restart').addEventListener('click', () => { uiState = 'PLAYING'; loadStage(stageIndex); });
$('btn-mute').addEventListener('click', () => {
  sound.unlock();
  const m = sound.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
});
$('btn-help').addEventListener('click', () => $('help-overlay').classList.remove('is-hidden'));
$('btn-close-help').addEventListener('click', () => $('help-overlay').classList.add('is-hidden'));

// Expose helpers for deterministic testing/debugging
window.__VARREDOR_CONTROL__ = {
  startStage: (idx) => { stageIndex = idx; startGame(); },
  getSim: () => sim,
};

// --- Fixed timestep main loop ---
let lastTime = performance.now();
let accum = 0;
const FIXED = 1 / 60;

function tick(now) {
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (uiState === 'PLAYING' || uiState === 'STAGE_CLEAR') {
    accum += rawDt;
    const inp = getInput();
    while (accum >= FIXED) {
      sim.step(FIXED, inp);
      accum -= FIXED;
    }
    updateHud();
  }
  renderer.render(rawDt, sim);
  window.__VARREDOR_25D_DEBUG__ = {
    uiState,
    ...renderer.getDebugInfo(sim),
  };
  requestAnimationFrame(tick);
}

(async function boot() {
  refreshBestBadges();
  await renderer.loadAssets();
  loadStage(0);
  requestAnimationFrame(tick);
})();
