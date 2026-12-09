// ============================================================
// RentUp — Apple Fluid Motion & Gesture Engine
// Based on WWDC Designing Fluid Interfaces:
// - Interruptible closed-form springs (damping ratio + response)
// - 1:1 Pointer Events with grab-offset & velocity history
// - Velocity handoff & exponential momentum projection (d=0.998)
// - Rubber-band boundary resistance
// - Trigger-anchored popovers/modals & swipeable bottom sheets
// - Reduced-motion & reduced-transparency compliance
// ============================================================

const AppleFluid = (() => {
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedTransparencyQuery = window.matchMedia('(prefers-reduced-transparency: reduce)');
  const mobileQuery = window.matchMedia('(max-width: 768px)');

  const prefersReducedMotion = () => reducedMotionQuery.matches;
  const prefersReducedTransparency = () => reducedTransparencyQuery.matches;
  const isMobileViewport = () => mobileQuery.matches;

  // Apple exponential scroll/gesture projection:
  // projectedEndpoint = current + (v / 1000) * d / (1 - d)
  function project(velocityPxPerSec, decelerationRate = 0.998) {
    return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
  }

  // Progressive resistance past boundaries
  function rubberband(overshoot, dimension, constant = 0.55) {
    const dim = Math.max(dimension || 1, 1);
    return (overshoot * dim * constant) / (dim + constant * Math.abs(overshoot));
  }

  // Subtle causal haptic cue when supported
  function triggerHaptic(kind = 'tap') {
    if (prefersReducedMotion()) return;
    if (typeof navigator.vibrate !== 'function') return;
    try {
      if (kind === 'snap' || kind === 'toggle') navigator.vibrate(8);
      else if (kind === 'success') navigator.vibrate([8, 30, 12]);
      else if (kind === 'dismiss') navigator.vibrate(6);
    } catch {}
  }

  // Rolling pointer history for accurate release velocity (px/s)
  class VelocityTracker {
    constructor(windowMs = 110) {
      this.windowMs = windowMs;
      this.samples = [];
    }

    reset(x, y, t = performance.now()) {
      this.samples = [{ x, y, t }];
    }

    add(x, y, t = performance.now()) {
      this.samples.push({ x, y, t });
      const cutoff = t - this.windowMs;
      while (this.samples.length > 2 && this.samples[0].t < cutoff) {
        this.samples.shift();
      }
      if (this.samples.length > 10) this.samples.shift();
    }

    getVelocity() {
      if (this.samples.length < 2) return { vx: 0, vy: 0 };
      const now = performance.now();
      const latest = this.samples[this.samples.length - 1];
      // If pointer paused > 75ms before release, velocity decayed to ~0
      if (now - latest.t > 75) return { vx: 0, vy: 0 };

      let anchor = this.samples[0];
      for (let i = this.samples.length - 2; i >= 0; i--) {
        if (latest.t - this.samples[i].t >= 18) {
          anchor = this.samples[i];
          break;
        }
      }
      const dt = (latest.t - anchor.t) / 1000;
      if (dt <= 0.002) return { vx: 0, vy: 0 };
      const vx = Math.max(-4500, Math.min(4500, (latest.x - anchor.x) / dt));
      const vy = Math.max(-4500, Math.min(4500, (latest.y - anchor.y) / dt));
      return { vx, vy };
    }
  }

  // Closed-form analytical spring solver parameterized by (damping, response)
  // Supports mid-flight retargeting & interruption with exact velocity handoff.
  class Spring {
    constructor({
      value = 0,
      damping = 1.0,
      response = 0.35,
      precision = 0.25,
      velocityPrecision = 1.0,
      onUpdate = null,
      onComplete = null,
    } = {}) {
      this.value = value;
      this.velocity = 0;
      this.target = value;
      this.startValue = value;
      this.startVelocity = 0;
      this.damping = damping;
      this.response = response;
      this.precision = precision;
      this.velocityPrecision = velocityPrecision;
      this.onUpdate = onUpdate;
      this.onComplete = onComplete;
      this.rafId = null;
      this.startTime = 0;
      this.running = false;
    }

    _evaluateAt(tSec) {
      const y0 = this.startValue - this.target;
      const v0 = this.startVelocity;
      const zeta = Math.max(0.05, this.damping);
      const wn = (2 * Math.PI) / Math.max(0.05, this.response);

      if (Math.abs(zeta - 1) < 1e-4) {
        const exp = Math.exp(-wn * tSec);
        const c1 = y0;
        const c2 = v0 + wn * y0;
        const y = (c1 + c2 * tSec) * exp;
        const v = (c2 - wn * (c1 + c2 * tSec)) * exp;
        return { value: this.target + y, velocity: v };
      } else if (zeta < 1) {
        const wd = wn * Math.sqrt(1 - zeta * zeta);
        const exp = Math.exp(-zeta * wn * tSec);
        const A = y0;
        const B = (zeta * wn * y0 + v0) / wd;
        const cos = Math.cos(wd * tSec);
        const sin = Math.sin(wd * tSec);
        const y = exp * (A * cos + B * sin);
        const v = exp * ((-zeta * wn * A + wd * B) * cos + (-zeta * wn * B - wd * A) * sin);
        return { value: this.target + y, velocity: v };
      } else {
        const sq = Math.sqrt(zeta * zeta - 1);
        const r1 = -wn * (zeta - sq);
        const r2 = -wn * (zeta + sq);
        const c2 = (v0 - r1 * y0) / (r2 - r1);
        const c1 = y0 - c2;
        const e1 = Math.exp(r1 * tSec);
        const e2 = Math.exp(r2 * tSec);
        const y = c1 * e1 + c2 * e2;
        const v = c1 * r1 * e1 + c2 * r2 * e2;
        return { value: this.target + y, velocity: v };
      }
    }

    _sampleNow() {
      if (!this.running) return { value: this.value, velocity: this.velocity };
      const elapsed = Math.max(0, (performance.now() - this.startTime) / 1000);
      return this._evaluateAt(elapsed);
    }

    setValue(v) {
      this.stop();
      this.value = v;
      this.target = v;
      this.velocity = 0;
      if (this.onUpdate) this.onUpdate(this.value, 0);
    }

    to(target, opts = {}) {
      const sample = this._sampleNow();
      const currentVal = opts.from !== undefined ? opts.from : sample.value;
      const currentVel = opts.velocity !== undefined ? opts.velocity : sample.velocity;

      if (opts.damping !== undefined) this.damping = opts.damping;
      if (opts.response !== undefined) this.response = opts.response;
      if (opts.onUpdate !== undefined) this.onUpdate = opts.onUpdate;
      if (opts.onComplete !== undefined) this.onComplete = opts.onComplete;

      if (prefersReducedMotion()) {
        this.stop();
        this.value = target;
        this.target = target;
        this.velocity = 0;
        if (this.onUpdate) this.onUpdate(target, 0);
        if (this.onComplete) this.onComplete();
        return;
      }

      this.startValue = currentVal;
      this.startVelocity = currentVel;
      this.target = target;
      this.value = currentVal;
      this.velocity = currentVel;
      this.startTime = performance.now();

      if (!this.running) {
        this.running = true;
        const step = (now) => {
          if (!this.running) return;
          const elapsed = Math.max(0, (now - this.startTime) / 1000);
          const state = this._evaluateAt(elapsed);
          this.value = state.value;
          this.velocity = state.velocity;

          const settled =
            Math.abs(state.value - this.target) <= this.precision &&
            Math.abs(state.velocity) <= this.velocityPrecision;

          if (settled) {
            this.value = this.target;
            this.velocity = 0;
            this.running = false;
            this.rafId = null;
            if (this.onUpdate) this.onUpdate(this.target, 0);
            if (this.onComplete) this.onComplete();
            return;
          }

          if (this.onUpdate) this.onUpdate(state.value, state.velocity);
          this.rafId = requestAnimationFrame(step);
        };
        this.rafId = requestAnimationFrame(step);
      }
    }

    stop() {
      const sample = this._sampleNow();
      this.value = sample.value;
      this.velocity = sample.velocity;
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      return sample;
    }
  }

  // ── 1. Instant Pointer-Down Feedback with ~10px Drag-Out Cancel Hysteresis ──
  function initPressFeedback() {
    const selector =
      '.btn, .top-bar-btn, .auth-tab, .status-toggle, .nav-link, .user-info, .modal-close, .hamburger, .stat-card, .item-card';
    let activeTarget = null;
    let activePointerId = null;

    function isInsideWithPadding(el, clientX, clientY, pad = 10) {
      const r = el.getBoundingClientRect();
      return (
        clientX >= r.left - pad &&
        clientX <= r.right + pad &&
        clientY >= r.top - pad &&
        clientY <= r.bottom + pad
      );
    }

    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const target = e.target.closest(selector);
        if (!target || target.disabled) return;
        if (activeTarget && activeTarget !== target) {
          activeTarget.classList.remove('is-pressed');
        }
        activeTarget = target;
        activePointerId = e.pointerId;
        target.classList.add('is-pressed');
      },
      { passive: true }
    );

    document.addEventListener(
      'pointermove',
      (e) => {
        if (!activeTarget || e.pointerId !== activePointerId) return;
        const inside = isInsideWithPadding(activeTarget, e.clientX, e.clientY, 10);
        activeTarget.classList.toggle('is-pressed', inside);
      },
      { passive: true }
    );

    const clearPress = (e) => {
      if (!activeTarget || (e.pointerId !== undefined && e.pointerId !== activePointerId)) return;
      activeTarget.classList.remove('is-pressed');
      activeTarget = null;
      activePointerId = null;
    };

    document.addEventListener('pointerup', clearPress, { passive: true });
    document.addEventListener('pointercancel', clearPress, { passive: true });
  }

  // ── 2. Track Last Trigger Origin for Spatial Consistency ──
  let lastTriggerRect = null;
  let lastTriggerEl = null;

  function initTriggerTracking() {
    document.addEventListener(
      'pointerdown',
      (e) => {
        const trigger = e.target.closest('button, a, [role="button"], .status-toggle');
        if (trigger && !trigger.closest('.modal')) {
          lastTriggerEl = trigger;
          lastTriggerRect = trigger.getBoundingClientRect();
        }
      },
      { capture: true, passive: true }
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          const trigger = document.activeElement;
          if (trigger && trigger.matches('button, a, [role="button"]') && !trigger.closest('.modal')) {
            lastTriggerEl = trigger;
            lastTriggerRect = trigger.getBoundingClientRect();
          }
        }
      },
      { capture: true, passive: true }
    );
  }

  // ── 3. Interruptible Gesture-Driven Mobile Sidebar Drawer ──
  function initSidebarDrawer() {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebar-toggle');
    const overlay = document.getElementById('sidebar-overlay');
    if (!sidebar || !toggle || !overlay) return;

    const getWidth = () => sidebar.getBoundingClientRect().width || 260;
    let currentX = -getWidth();
    let isOpen = false;
    let dragging = false;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let grabOffset = 0;
    let directionLocked = null; // 'h' | 'v' | null
    const tracker = new VelocityTracker();

    const spring = new Spring({
      value: currentX,
      damping: 1.0,
      response: 0.34,
      precision: 0.3,
      velocityPrecision: 1.5,
      onUpdate: (x) => applyX(x),
      onComplete: () => {
        if (!isOpen && isMobileViewport()) {
          document.body.classList.remove('sidebar-open');
          sidebar.style.visibility = '';
          overlay.style.display = '';
          overlay.style.opacity = '';
          sidebar.style.transform = '';
        }
      },
    });

    function applyX(x) {
      currentX = x;
      if (!isMobileViewport()) return;
      const w = getWidth();
      const clampedProgress = Math.max(0, Math.min(1, 1 + x / w));
      sidebar.style.transition = 'none';
      sidebar.style.transform = `translate3d(${x}px, 0, 0)`;
      sidebar.style.visibility = clampedProgress > 0.002 || dragging ? 'visible' : '';
      overlay.style.display = clampedProgress > 0.002 || dragging ? 'block' : 'none';
      overlay.style.opacity = String(clampedProgress);
      document.documentElement.style.setProperty('--drawer-progress', clampedProgress.toFixed(4));
    }

    function openDrawer(velocity = 0, isFlick = false) {
      if (!isMobileViewport()) return;
      const w = getWidth();
      if (!isOpen && currentX <= -w + 1) {
        currentX = -w;
      }
      isOpen = true;
      document.body.classList.add('sidebar-open');
      toggle.classList.add('active');
      toggle.setAttribute('aria-expanded', 'true');
      sidebar.style.visibility = 'visible';
      overlay.style.display = 'block';
      spring.to(0, {
        from: currentX,
        velocity,
        damping: isFlick ? 0.86 : 1.0,
        response: isFlick ? 0.31 : 0.34,
      });
    }

    function closeDrawer(velocity = 0, isFlick = false) {
      if (!isMobileViewport()) return;
      const w = getWidth();
      isOpen = false;
      toggle.classList.remove('active');
      toggle.setAttribute('aria-expanded', 'false');
      spring.to(-w, {
        from: currentX,
        velocity,
        damping: 1.0,
        response: isFlick ? 0.28 : 0.32,
      });
    }

    // Intercept hamburger & overlay clicks on mobile for spring physics
    // Capture phase ensures we control the mobile drawer cleanly without fighting utils.js
    toggle.addEventListener(
      'click',
      (e) => {
        if (!isMobileViewport()) return;
        e.stopImmediatePropagation();
        if (isOpen) closeDrawer();
        else openDrawer();
      },
      true
    );

    overlay.addEventListener(
      'click',
      (e) => {
        if (!isMobileViewport()) return;
        e.stopImmediatePropagation();
        closeDrawer();
      },
      true
    );

    sidebar.querySelectorAll('.nav-link').forEach((link) => {
      link.addEventListener(
        'click',
        () => {
          if (isMobileViewport() && isOpen) closeDrawer();
        },
        true
      );
    });

    // Edge-swipe to open + drag anywhere on open drawer to dismiss (1:1 tracking)
    document.addEventListener('pointerdown', (e) => {
      if (!isMobileViewport()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (document.querySelector('.modal-overlay.active')) return;

      const w = getWidth();
      const inOpenSidebar = isOpen && (sidebar.contains(e.target) || overlay.contains(e.target));
      const inLeftEdge = !isOpen && e.clientX <= 26 && !e.target.closest('.chart-scroll, table');
      if (!inOpenSidebar && !inLeftEdge) return;

      // Interrupt any running animation at its exact presentation value
      const stopped = spring.stop();
      currentX = isOpen ? stopped.value : Math.max(-w, stopped.value);
      if (!isOpen && !document.body.classList.contains('sidebar-open')) {
        currentX = -w;
      }

      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      grabOffset = e.clientX - currentX;
      directionLocked = null;
      dragging = false;
      tracker.reset(e.clientX, e.clientY);
    });

    document.addEventListener(
      'pointermove',
      (e) => {
        if (pointerId === null || e.pointerId !== pointerId || !isMobileViewport()) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (!directionLocked) {
          if (Math.hypot(dx, dy) < 10) return;
          if (Math.abs(dy) > Math.abs(dx) * 1.15) {
            pointerId = null;
            return;
          }
          directionLocked = 'h';
          dragging = true;
          document.body.classList.add('sidebar-open');
          try {
            sidebar.setPointerCapture(e.pointerId);
          } catch {}
        }

        tracker.add(e.clientX, e.clientY);
        const w = getWidth();
        let nextX = e.clientX - grabOffset;
        if (nextX > 0) {
          nextX = rubberband(nextX, w, 0.45);
        } else if (nextX < -w) {
          nextX = -w;
        }
        applyX(nextX);
      },
      { passive: true }
    );

    const endDrag = (e) => {
      if (pointerId === null || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      const wasDragging = dragging;
      const pid = pointerId;
      pointerId = null;
      dragging = false;
      directionLocked = null;
      try {
        if (sidebar.hasPointerCapture && sidebar.hasPointerCapture(pid)) {
          sidebar.releasePointerCapture(pid);
        }
      } catch {}

      if (!wasDragging) return;
      const { vx } = tracker.getVelocity();
      const w = getWidth();
      const projected = currentX + project(vx, 0.9975);
      const shouldOpen = projected > -w * 0.48;
      const isFlick = Math.abs(vx) > 250;
      if (shouldOpen) {
        openDrawer(vx, isFlick);
        if (isFlick) triggerHaptic('snap');
      } else {
        closeDrawer(vx, isFlick);
        if (isFlick) triggerHaptic('dismiss');
      }
    };

    document.addEventListener('pointerup', endDrag, { passive: true });
    document.addEventListener('pointercancel', endDrag, { passive: true });

    // Escape closes mobile drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isMobileViewport() && isOpen) {
        closeDrawer();
      }
    });

    // Clear inline mobile styles when resizing back to desktop
    mobileQuery.addEventListener('change', (ev) => {
      spring.stop();
      document.documentElement.style.removeProperty('--drawer-progress');
      sidebar.style.transform = '';
      sidebar.style.transition = '';
      sidebar.style.visibility = '';
      overlay.style.display = '';
      overlay.style.opacity = '';
      if (!ev.matches) {
        isOpen = false;
        document.body.classList.remove('sidebar-open');
        const collapsed = document.body.classList.contains('sidebar-collapsed');
        toggle.classList.toggle('active', collapsed);
        toggle.setAttribute('aria-expanded', String(!collapsed));
      } else {
        currentX = -getWidth();
        toggle.classList.remove('active');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    initSidebarDrawer._toggle = () => {
      if (isOpen) closeDrawer();
      else openDrawer();
    };
    initSidebarDrawer._close = () => {
      if (isOpen) closeDrawer();
    };
  }
  function bindModal(overlay) {
    if (!overlay || overlay.dataset.fluidModalBound) return;
    const modal = overlay.querySelector('.modal');
    if (!modal) return;
    overlay.dataset.fluidModalBound = '1';

      // Ensure bottom-sheet grabber pill exists for touch/mobile
      if (!modal.querySelector('.sheet-grabber')) {
        const grabber = document.createElement('div');
        grabber.className = 'sheet-grabber';
        grabber.setAttribute('aria-hidden', 'true');
        modal.prepend(grabber);
      }

      // Accessible dialog semantics
      const titleEl = modal.querySelector('.modal-header h2, .modal-header h1');
      if (!overlay.hasAttribute('role')) overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      if (titleEl) {
        if (!titleEl.id) titleEl.id = (overlay.id || 'dialog') + '-title';
        overlay.setAttribute('aria-labelledby', titleEl.id);
      }

      let returnFocusEl = null;
      let progress = 0; // 0 = closed, 1 = open
      let dragY = 0;
      let isDragging = false;
      let activePid = null;
      let startY = 0;
      let startX = 0;
      let grabDeltaY = 0;
      let locked = false;
      const tracker = new VelocityTracker();

      const updateBackdropAndDepth = (p) => {
        const clamped = Math.max(0, Math.min(1, p));
        overlay.style.setProperty('--backdrop-alpha', clamped.toFixed(4));
      };

      const applyDesktopState = (p) => {
        progress = p;
        const clamped = Math.max(0, Math.min(1, p));
        if (prefersReducedMotion()) {
          modal.style.opacity = String(clamped);
          modal.style.transform = '';
          modal.style.filter = '';
        } else {
          const scale = 0.92 + p * 0.08;
          const y = (1 - p) * 14;
          const blur = Math.max(0, (1 - p) * 7);
          modal.style.opacity = String(clamped);
          modal.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
          modal.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : '';
        }
        updateBackdropAndDepth(clamped);
      };

      const applyMobileSheetState = (yOffset) => {
        dragY = yOffset;
        const h = Math.max(modal.getBoundingClientRect().height || 420, 200);
        const p = Math.max(0, Math.min(1, 1 - yOffset / h));
        progress = p;
        if (prefersReducedMotion()) {
          modal.style.opacity = String(p);
          modal.style.transform = '';
        } else {
          modal.style.opacity = String(Math.min(1, p * 1.4));
          modal.style.transform = `translate3d(0, ${yOffset.toFixed(2)}px, 0)`;
        }
        modal.style.filter = '';
        updateBackdropAndDepth(p);
      };

      const desktopSpring = new Spring({
        value: 0,
        damping: 1.0,
        response: 0.34,
        precision: 0.002,
        velocityPrecision: 0.01,
        onUpdate: (v) => applyDesktopState(v),
        onComplete: () => {
          if (!overlay.classList.contains('active')) finishClose();
          else {
            modal.style.transform = '';
            modal.style.filter = '';
          }
        },
      });

      const sheetSpring = new Spring({
        value: 420,
        damping: 0.88,
        response: 0.34,
        precision: 0.4,
        velocityPrecision: 1.5,
        onUpdate: (y) => applyMobileSheetState(y),
        onComplete: () => {
          if (!overlay.classList.contains('active')) finishClose();
          else modal.style.transform = '';
        },
      });

      function computeTriggerOrigin() {
        if (!lastTriggerRect || isMobileViewport()) {
          modal.style.transformOrigin = 'center center';
          return;
        }
        const mr = modal.getBoundingClientRect();
        if (!mr.width || !mr.height) return;
        const tx = lastTriggerRect.left + lastTriggerRect.width / 2;
        const ty = lastTriggerRect.top + lastTriggerRect.height / 2;
        const ox = Math.max(-60, Math.min(mr.width + 60, tx - mr.left));
        const oy = Math.max(-60, Math.min(mr.height + 60, ty - mr.top));
        modal.style.transformOrigin = `${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
      }

      function finishClose() {
        overlay.classList.remove('is-closing');
        overlay.style.removeProperty('--backdrop-alpha');
        modal.style.opacity = '';
        modal.style.transform = '';
        modal.style.filter = '';
        modal.style.transformOrigin = '';
        if (returnFocusEl && typeof returnFocusEl.focus === 'function' && document.contains(returnFocusEl)) {
          returnFocusEl.focus({ preventScroll: true });
        }
        returnFocusEl = null;
      }

      function handleOpen() {
        overlay.classList.remove('is-closing');
        returnFocusEl = lastTriggerEl || document.activeElement;
        if (isMobileViewport()) {
          desktopSpring.stop();
          const stopped = sheetSpring.stop();
          const h = Math.max(modal.getBoundingClientRect().height || 440, 260);
          const start = dragY > 0 && dragY < h ? dragY : h;
          applyMobileSheetState(start);
          sheetSpring.to(0, { from: start, velocity: stopped.velocity, damping: 0.88, response: 0.34 });
        } else {
          sheetSpring.stop();
          const stopped = desktopSpring.stop();
          computeTriggerOrigin();
          const start = progress > 0 && progress < 1 ? progress : 0;
          applyDesktopState(start);
          desktopSpring.to(1, { from: start, velocity: stopped.velocity, damping: 1.0, response: 0.33 });
        }

        requestAnimationFrame(() => {
          const firstField = modal.querySelector(
            'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
          );
          if (firstField) firstField.focus({ preventScroll: true });
        });
      }

      function handleClose(velocityY = 0, fromFlick = false) {
        overlay.classList.add('is-closing');
        if (prefersReducedMotion()) {
          desktopSpring.stop();
          sheetSpring.stop();
          modal.style.transition = 'opacity 150ms ease';
          modal.style.opacity = '0';
          overlay.style.setProperty('--backdrop-alpha', '0');
          setTimeout(() => {
            if (!overlay.classList.contains('active')) {
              modal.style.transition = '';
              finishClose();
            }
          }, 155);
          return;
        }
        if (isMobileViewport()) {
          const stopped = desktopSpring.stop();
          const h = Math.max(modal.getBoundingClientRect().height || 440, 260);
          sheetSpring.to(h + 24, {
            from: dragY,
            velocity: Math.max(0, velocityY || stopped.velocity),
            damping: 1.0,
            response: fromFlick ? 0.25 : 0.3,
          });
        } else {
          sheetSpring.stop();
          const stopped = desktopSpring.stop();
          computeTriggerOrigin();
          desktopSpring.to(0, {
            from: progress,
            velocity: stopped.velocity,
            damping: 1.0,
            response: 0.24,
          });
        }
      }

      // Observe .active class changes so all existing jQuery .addClass('active') / .removeClass('active') work natively!
      let wasActive = overlay.classList.contains('active');
      const observer = new MutationObserver(() => {
        const isActive = overlay.classList.contains('active');
        if (isActive === wasActive) return;
        wasActive = isActive;
        if (isActive) {
          handleOpen();
        } else {
          handleClose(lastDismissVelocity, lastDismissWasFlick);
          lastDismissVelocity = 0;
          lastDismissWasFlick = false;
        }
      });
      observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });

      let lastDismissVelocity = 0;
      let lastDismissWasFlick = false;

      // Backdrop click-outside light dismiss (requires BOTH pointerdown and pointerup outside modal)
      let pressedOutside = false;
      overlay.addEventListener('pointerdown', (e) => {
        if (!overlay.classList.contains('active')) return;
        const r = modal.getBoundingClientRect();
        pressedOutside =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      });
      overlay.addEventListener('pointerup', (e) => {
        if (!pressedOutside || !overlay.classList.contains('active')) return;
        pressedOutside = false;
        const r = modal.getBoundingClientRect();
        const stillOutside =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (stillOutside) overlay.classList.remove('active');
      });

      // Mobile bottom sheet 1:1 drag-to-dismiss (interruptible mid-flight)
      modal.addEventListener('pointerdown', (e) => {
        if (!isMobileViewport()) return;
        if (!overlay.classList.contains('active') && !overlay.classList.contains('is-closing')) return;
        if (e.target.closest('button, input, select, textarea, a') && !e.target.closest('.sheet-grabber')) {
          return;
        }
        const inHeaderOrGrabber = Boolean(e.target.closest('.sheet-grabber, .modal-header'));
        if (!inHeaderOrGrabber && modal.scrollTop > 2) return;

        // Interrupt running close/open spring cleanly!
        if (overlay.classList.contains('is-closing')) {
          overlay.classList.remove('is-closing');
          overlay.classList.add('active');
          wasActive = true;
        }
        const stopped = sheetSpring.stop();
        dragY = stopped.value;
        activePid = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        grabDeltaY = e.clientY - dragY;
        locked = false;
        isDragging = false;
        tracker.reset(e.clientX, e.clientY);
      });

      modal.addEventListener(
        'pointermove',
        (e) => {
          if (activePid === null || e.pointerId !== activePid || !isMobileViewport()) return;
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;

          if (!locked) {
            if (Math.hypot(dx, dy) < 8) return;
            if (Math.abs(dx) > Math.abs(dy) * 1.2 || (dy < 0 && modal.scrollTop > 0)) {
              activePid = null;
              return;
            }
            locked = true;
            isDragging = true;
            try {
              modal.setPointerCapture(e.pointerId);
            } catch {}
          }

          tracker.add(e.clientX, e.clientY);
          const h = Math.max(modal.getBoundingClientRect().height || 420, 200);
          let nextY = e.clientY - grabDeltaY;
          if (nextY < 0) {
            nextY = rubberband(nextY, h, 0.35);
          }
          applyMobileSheetState(nextY);
        },
        { passive: true }
      );

      const finishSheetDrag = (e) => {
        if (activePid === null || (e.pointerId !== undefined && e.pointerId !== activePid)) return;
        const wasDragging = isDragging;
        const pid = activePid;
        activePid = null;
        isDragging = false;
        locked = false;
        try {
          if (modal.hasPointerCapture && modal.hasPointerCapture(pid)) {
            modal.releasePointerCapture(pid);
          }
        } catch {}

        if (!wasDragging) return;
        const { vy } = tracker.getVelocity();
        const h = Math.max(modal.getBoundingClientRect().height || 420, 200);
        const projectedY = dragY + project(vy, 0.9975);
        if (projectedY > h * 0.36) {
          lastDismissVelocity = vy;
          lastDismissWasFlick = vy > 250;
          if (lastDismissWasFlick) triggerHaptic('dismiss');
          overlay.classList.remove('active');
        } else {
          sheetSpring.to(0, {
            from: dragY,
            velocity: vy,
            damping: Math.abs(vy) > 250 ? 0.8 : 1.0,
            response: 0.3,
          });
        }
      };

      modal.addEventListener('pointerup', finishSheetDrag, { passive: true });
      modal.addEventListener('pointercancel', finishSheetDrag, { passive: true });
  }

  function initFluidModals() {
    document.querySelectorAll('.modal-overlay').forEach(bindModal);

    // Global Escape key dismisses active modal
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModal = document.querySelector('.modal-overlay.active');
      if (openModal) {
        e.preventDefault();
        openModal.classList.remove('active');
      }
    });
  }

  // ── 5. Apple Segmented Control Sliding Pill (Auth Tabs) ──
  function initSegmentedControls() {
    const container = document.querySelector('.auth-tabs');
    if (!container) return;

    let indicator = container.querySelector('.auth-tab-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'auth-tab-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      container.prepend(indicator);
    }

    const xSpring = new Spring({
      value: 0,
      damping: 0.88,
      response: 0.3,
      precision: 0.2,
      onUpdate: (x) => {
        indicator.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      },
    });
    const wSpring = new Spring({
      value: 0,
      damping: 0.92,
      response: 0.3,
      precision: 0.2,
      onUpdate: (w) => {
        indicator.style.width = `${w.toFixed(2)}px`;
      },
    });

    function syncIndicator(immediate = false) {
      const active = container.querySelector('.auth-tab.active');
      if (!active) return;
      const targetX = active.offsetLeft - 4; // matches 4px container padding
      const targetW = active.offsetWidth;
      if (immediate || prefersReducedMotion()) {
        xSpring.setValue(targetX);
        wSpring.setValue(targetW);
      } else {
        xSpring.to(targetX);
        wSpring.to(targetW);
      }
    }

    syncIndicator(true);
    container.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        requestAnimationFrame(() => syncIndicator(false));
      });
    });
    window.addEventListener('resize', () => syncIndicator(true), { passive: true });
  }

  // ── 6. Swipeable, Spring-Animated Notifications (Toasts) ──
  function initToastPhysics() {
    const attach = (toast) => {
      if (toast.dataset.fluidBound) return;
      toast.dataset.fluidBound = '1';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');

      let pid = null;
      let startX = 0;
      let startY = 0;
      let offsetX = 0;
      let dragging = false;
      const tracker = new VelocityTracker();
      const spring = new Spring({
        value: 0,
        damping: 0.85,
        response: 0.28,
        onUpdate: (x) => {
          toast.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
          toast.style.opacity = String(Math.max(0.15, 1 - Math.abs(x) / 220));
        },
      });

      toast.addEventListener('pointerdown', (e) => {
        pid = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        offsetX = spring.stop().value;
        dragging = false;
        tracker.reset(e.clientX, e.clientY);
        try {
          toast.setPointerCapture(e.pointerId);
        } catch {}
      });

      toast.addEventListener(
        'pointermove',
        (e) => {
          if (pid === null || e.pointerId !== pid) return;
          const dx = e.clientX - startX;
          if (!dragging && Math.abs(dx) < 8) return;
          dragging = true;
          tracker.add(e.clientX, e.clientY);
          offsetX = dx < 0 ? rubberband(dx, 160, 0.35) : dx;
          toast.style.transform = `translate3d(${offsetX.toFixed(1)}px, 0, 0)`;
          toast.style.opacity = String(Math.max(0.2, 1 - Math.abs(offsetX) / 220));
        },
        { passive: true }
      );

      const finish = (e) => {
        if (pid === null || (e.pointerId !== undefined && e.pointerId !== pid)) return;
        pid = null;
        if (!dragging) return;
        dragging = false;
        const { vx } = tracker.getVelocity();
        if (offsetX + project(vx, 0.996) > 95) {
          spring.to(320, {
            from: offsetX,
            velocity: vx,
            damping: 1.0,
            response: 0.22,
            onComplete: () => toast.remove(),
          });
        } else {
          spring.to(0, { from: offsetX, velocity: vx, damping: 0.82, response: 0.28 });
        }
      };

      toast.addEventListener('pointerup', finish, { passive: true });
      toast.addEventListener('pointercancel', finish, { passive: true });
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            if (node.classList.contains('toast')) attach(node);
            else node.querySelectorAll?.('.toast').forEach(attach);
          }
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ── 7. Scroll Edge Effects & Momentum Chart Drag-Scroll ──
  function initScrollEnhancements() {
    // Translucent top-bar scroll elevation state (no hard border dividers!)
    const topBar = document.querySelector('.top-bar');
    if (topBar) {
      const updateScrolled = () => {
        topBar.classList.toggle('is-scrolled', window.scrollY > 8);
      };
      updateScrolled();
      window.addEventListener('scroll', updateScrolled, { passive: true });
    }

    // Horizontal chart scrollers: scroll-edge fade masks + pointer drag inertia for desktop mice
    document.querySelectorAll('.chart-scroll').forEach((scroller) => {
      const updateEdges = () => {
        const max = scroller.scrollWidth - scroller.clientWidth;
        scroller.classList.toggle('can-scroll-left', scroller.scrollLeft > 4);
        scroller.classList.toggle('can-scroll-right', max > 4 && scroller.scrollLeft < max - 4);
      };
      updateEdges();
      scroller.addEventListener('scroll', updateEdges, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(updateEdges).observe(scroller);
      }

      // Desktop mouse drag-to-scroll with exponential momentum projection
      let isMouseDragging = false;
      let startX = 0;
      let startScroll = 0;
      let inertiaRaf = null;
      const tracker = new VelocityTracker();

      scroller.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (inertiaRaf) {
          cancelAnimationFrame(inertiaRaf);
          inertiaRaf = null;
        }
        isMouseDragging = true;
        startX = e.clientX;
        startScroll = scroller.scrollLeft;
        tracker.reset(e.clientX, e.clientY);
        scroller.classList.add('is-dragging');
        try {
          scroller.setPointerCapture(e.pointerId);
        } catch {}
      });

      scroller.addEventListener(
        'pointermove',
        (e) => {
          if (!isMouseDragging) return;
          tracker.add(e.clientX, e.clientY);
          scroller.scrollLeft = startScroll - (e.clientX - startX);
        },
        { passive: true }
      );

      const stopMouseDrag = () => {
        if (!isMouseDragging) return;
        isMouseDragging = false;
        scroller.classList.remove('is-dragging');
        if (prefersReducedMotion()) return;
        let { vx } = tracker.getVelocity();
        if (Math.abs(vx) < 80) return;
        let lastT = performance.now();
        const step = (now) => {
          const dt = Math.min(32, now - lastT);
          lastT = now;
          const factor = Math.pow(0.994, dt);
          vx *= factor;
          scroller.scrollLeft -= (vx * dt) / 1000;
          if (Math.abs(vx) > 20) {
            inertiaRaf = requestAnimationFrame(step);
          } else {
            inertiaRaf = null;
          }
        };
        inertiaRaf = requestAnimationFrame(step);
      };

      scroller.addEventListener('pointerup', stopMouseDrag, { passive: true });
      scroller.addEventListener('pointercancel', stopMouseDrag, { passive: true });
    });
  }

  // ── 8. Status Toggle Subtle Spring Feedback ──
  function initStatusCommitFeedback() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.status-toggle');
      if (btn) triggerHaptic('toggle');
    });
  }

  function init() {
    initTriggerTracking();
    initPressFeedback();
    initSidebarDrawer();
    initFluidModals();
    initSegmentedControls();
    initToastPhysics();
    initScrollEnhancements();
    initStatusCommitFeedback();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  const api = {
    Spring,
    VelocityTracker,
    project,
    rubberband,
    triggerHaptic,
    prefersReducedMotion,
    prefersReducedTransparency,
    bindModal,
    toggleMobileDrawer: () => initSidebarDrawer._toggle?.(),
    closeMobileDrawer: () => initSidebarDrawer._close?.(),
  };
  window.AppleFluid = api;
  return api;
})();
