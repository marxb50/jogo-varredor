(() => {
  'use strict';
  const touchState = { left: false, right: false, up: false, down: false, jump: false, sweep: false, spin: false, super: false };
  const heldCount = new Map();
  const pointerAction = new Map();
  window.__VARREDOR_TOUCH__ = touchState;

  function setAct(act, down) {
    const prev = heldCount.get(act) || 0;
    const next = Math.max(0, prev + (down ? 1 : -1));
    heldCount.set(act, next);
    touchState[act] = next > 0;
  }

  function releasePointer(pid) {
    const entry = pointerAction.get(pid);
    if (!entry) return;
    setAct(entry.act, false);
    entry.btn.classList.remove('is-held');
    pointerAction.delete(pid);
  }

  document.querySelectorAll('[data-action]').forEach((btn) => {
    const act = btn.dataset.action;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      pointerAction.set(e.pointerId, { act, btn });
      btn.classList.add('is-held');
      setAct(act, true);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => {
      btn.addEventListener(ev, (e) => {
        e.preventDefault();
        releasePointer(e.pointerId);
      });
    });
  });

  function clearAll() {
    Object.keys(touchState).forEach((k) => { touchState[k] = false; });
    heldCount.clear();
    pointerAction.clear();
    document.querySelectorAll('.is-held').forEach((el) => el.classList.remove('is-held'));
  }

  window.addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  const fsBtn = document.getElementById('fullscreen-button');
  fsBtn?.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        await screen.orientation?.lock?.('landscape');
      } else {
        await document.exitFullscreen?.();
      }
    } catch (_) {
      // Optional on mobile browsers
    }
  });
})();
