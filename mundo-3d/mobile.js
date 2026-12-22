/** Virtual 360° analog joystick + touch action/camera bindings for Colina da Barreira 64. */
(() => {
  const getTouch = () => (window.__MUNDO3D_TOUCH__ ||= { mx: 0, mz: 0, jump: false, sweep: false, action: false, camLeft: false, camRight: false });

  // Virtual analog stick
  const zone = document.getElementById('joy-zone');
  const stick = document.getElementById('joy-stick');
  if (zone && stick) {
    let activeId = null;
    const maxR = 38;
    const updateStick = (clientX, clientY) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      stick.style.transform = `translate(${dx}px, ${dy}px)`;
      const t = getTouch();
      t.mx = dx / maxR;
      t.mz = dy / maxR;
    };
    const release = () => {
      activeId = null;
      stick.style.transform = 'translate(0px, 0px)';
      const t = getTouch();
      t.mx = 0;
      t.mz = 0;
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activeId = e.pointerId;
      zone.setPointerCapture?.(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => {
      zone.addEventListener(ev, (e) => { if (e.pointerId === activeId) release(); });
    });
  }

  // Action buttons
  document.querySelectorAll('[data-btn]').forEach((btn) => {
    const key = btn.dataset.btn;
    const set = (v) => {
      getTouch()[key] = v;
      btn.classList.toggle('is-held', v);
    };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); set(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => {
      btn.addEventListener(ev, () => set(false));
    });
  });

  // Camera buttons
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    const key = btn.dataset.cam === 'left' ? 'camLeft' : 'camRight';
    const set = (v) => {
      getTouch()[key] = v;
      btn.classList.toggle('is-held', v);
    };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); set(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => {
      btn.addEventListener(ev, () => set(false));
    });
  });
})();
