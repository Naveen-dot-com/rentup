// ============================================================
// RentUp — Shared Utilities, Profile Sheet & Apple PDF Engine
// ============================================================
const CURRENCY_SYMBOLS = { INR: '₹', PKR: '₨', USD: '$', EUR: '€', GBP: '£' };
const Utils = (() => {
  let _currency = localStorage.getItem('rentup_currency') || 'INR';

  function initTheme() {
    const s = localStorage.getItem('rentup_theme') || 'light';
    document.documentElement.setAttribute('data-theme', s);
    updateThemeColorMeta(s);
    return s;
  }

  function updateThemeColorMeta(theme) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#f5f5f7');
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('rentup_theme', theme);
    updateThemeColorMeta(theme);
    updateTopBarIcons();
    document.dispatchEvent(new CustomEvent('rentup:themechange', { detail: { theme } }));
  }

  function toggleTheme() {
    const n = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(n);
    return n;
  }

  function toggleLang() {
    const n = getLang() === 'en' ? 'hi' : 'en';
    setLang(n);
    updateTopBarIcons();
    location.reload();
  }

  function initTopBar() {
    updateTopBarIcons();
    $('#btn-toggle-theme').off('click').on('click', toggleTheme);
    $('#btn-toggle-lang').off('click').on('click', toggleLang);
  }

  function updateTopBarIcons() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('#btn-toggle-theme i').attr('data-lucide', isDark ? 'sun' : 'moon');
    $('#btn-toggle-lang').text(getLang() === 'en' ? 'हि' : 'EN');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function showToast(message, type = 'info') {
    let c = document.querySelector('.toast-container');
    if (!c) {
      c = document.createElement('div');
      c.className = 'toast-container';
      document.body.appendChild(c);
    }
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    const icons = { success: '✓', error: '✗', info: 'ℹ' };
    toast.innerHTML = '<span>' + (icons[type] || '') + '</span><span>' + escapeHtml(message) + '</span>';
    c.appendChild(toast);
    if (type === 'success' && window.AppleFluid) AppleFluid.triggerHaptic('success');
    setTimeout(() => {
      toast.classList.add('removing');
      setTimeout(() => toast.remove(), 260);
    }, 3500);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setCurrency(c) {
    const valid = CURRENCY_SYMBOLS[c] ? c : 'INR';
    _currency = valid;
    localStorage.setItem('rentup_currency', valid);
  }
  function getCurrencySymbol() { return CURRENCY_SYMBOLS[_currency] || _currency; }
  function formatCurrency(amount) { return getCurrencySymbol() + ' ' + parseFloat(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function formatCurrencyNum(amount) { return parseFloat(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function getCurrentMonth() { const n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'); }
  function formatMonth(monthStr) {
    if (!monthStr) return '';
    const [y, m] = monthStr.split('-');
    if (getLang() === 'hi') {
      const ms = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
      return ms[parseInt(m, 10) - 1] + ' ' + y;
    }
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][parseInt(m, 10) - 1] + ' ' + y;
  }
  function formatMonthFull(monthStr) {
    if (!monthStr) return '';
    const [y, m] = monthStr.split('-');
    if (getLang() === 'hi') {
      const ms = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
      return ms[parseInt(m, 10) - 1] + ' ' + y;
    }
    return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][parseInt(m, 10) - 1] + ' ' + y;
  }
  function formatDate(dateStr) { if (!dateStr) return ''; return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
  function getPrevMonth(monthStr) { const [y, m] = monthStr.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function requireAuth() { if (!API.getToken()) { window.location.href = 'index.html'; return false; } return true; }

  // ── User Display Photo Helpers ──
  const SAFE_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
  function isSafeAvatarUrl(url) {
    return typeof url === 'string' && SAFE_AVATAR_RE.test(url) && url.length <= 262144;
  }

  function getAvatarStorageKey() {
    const user = API.getUser();
    const id = user && (user.email || user.id || user.name) ? String(user.email || user.id || user.name).toLowerCase() : 'default';
    return 'rentup_avatar_' + id;
  }

  function getUserAvatar() {
    const user = API.getUser();
    if (user && isSafeAvatarUrl(user.avatar)) return user.avatar;
    try {
      const stored = localStorage.getItem(getAvatarStorageKey()) || '';
      return isSafeAvatarUrl(stored) ? stored : '';
    } catch { return ''; }
  }

  function setUserAvatar(dataUrl) {
    const safeUrl = isSafeAvatarUrl(dataUrl) ? dataUrl : '';
    const key = getAvatarStorageKey();
    const user = API.getUser();
    try {
      if (safeUrl) localStorage.setItem(key, safeUrl);
      else localStorage.removeItem(key);
    } catch {}
    if (user) {
      if (safeUrl) user.avatar = safeUrl;
      else delete user.avatar;
      API.setUser(user);
    }
    renderUserAvatar();
  }

  function renderUserAvatar() {
    const user = API.getUser();
    const initial = ((user && user.name) || '?').charAt(0).toUpperCase();
    const avatarUrl = getUserAvatar();
    $('.user-avatar').each(function () {
      const el = $(this);
      if (avatarUrl) {
        el.html(`<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml((user && user.name) || 'Profile')}">`).addClass('has-photo');
      } else {
        el.text(initial).removeClass('has-photo');
      }
    });
  }

  function compressAvatarImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = (img.naturalWidth - minSide) / 2;
          const sy = (img.naturalHeight - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ── Account & Profile Modal (Photo + Change Password) ──
  function initProfileModal() {
    if (!$('.sidebar').length) return;
    if (!document.getElementById('profile-modal')) {
      const user = API.getUser() || {};
      const modalHtml = `
        <div class="modal-overlay" id="profile-modal">
          <div class="modal glass-static">
            <div class="sheet-grabber" aria-hidden="true"></div>
            <div class="modal-header">
              <h2 id="profile-modal-title" data-i18n="profile_title">${escapeHtml(t('profile_title'))}</h2>
              <button type="button" class="modal-close" aria-label="Close" data-close-modal="profile-modal">✕</button>
            </div>
            <div class="profile-sheet-user">
              <div class="profile-avatar-wrap">
                <div class="user-avatar profile-avatar-lg" id="profile-avatar-preview"></div>
                <div class="profile-user-meta">
                  <div class="profile-user-name">${escapeHtml(user.name || 'User')}</div>
                  <div class="profile-user-email">${escapeHtml(user.email || '')}</div>
                  <div class="profile-photo-actions">
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-choose-photo"><i data-lucide="camera"></i> <span data-i18n="profile_photo_choose">${escapeHtml(t('profile_photo_choose'))}</span></button>
                    <button type="button" class="btn btn-danger btn-sm" id="btn-remove-photo" style="display:none"><i data-lucide="trash-2"></i> <span data-i18n="profile_photo_remove">${escapeHtml(t('profile_photo_remove'))}</span></button>
                  </div>
                </div>
              </div>
              <input type="file" id="profile-photo-input" accept="image/*" hidden>
            </div>
            <form id="profile-password-form" class="profile-password-section">
              <div class="profile-section-heading"><i data-lucide="key-round"></i> <span data-i18n="profile_password_section">${escapeHtml(t('profile_password_section'))}</span></div>
              <div class="form-group">
                <label for="profile-current-password" data-i18n="profile_current_password">${escapeHtml(t('profile_current_password'))}</label>
                <input type="password" id="profile-current-password" class="form-control" autocomplete="current-password" required>
              </div>
              <div class="form-group">
                <label for="profile-new-password" data-i18n="profile_new_password">${escapeHtml(t('profile_new_password'))}</label>
                <input type="password" id="profile-new-password" class="form-control" minlength="8" autocomplete="new-password" required>
              </div>
              <div class="form-group">
                <label for="profile-confirm-password" data-i18n="profile_confirm_password">${escapeHtml(t('profile_confirm_password'))}</label>
                <input type="password" id="profile-confirm-password" class="form-control" minlength="8" autocomplete="new-password" required>
              </div>
              <div class="profile-sync-note" id="profile-backend-note" style="display:none"></div>
              <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-close-modal="profile-modal" data-i18n="cancel">${escapeHtml(t('cancel'))}</button>
                <button type="submit" class="btn btn-primary" id="btn-save-password" data-i18n="profile_password_save">${escapeHtml(t('profile_password_save'))}</button>
              </div>
            </form>
          </div>
        </div>
      `;
      document.body.insertAdjacentHTML('beforeend', modalHtml);
      if (window.AppleFluid?.bindModal) {
        AppleFluid.bindModal(document.getElementById('profile-modal'));
      }
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    const syncRemoveVisibility = () => {
      $('#btn-remove-photo').toggle(Boolean(getUserAvatar()));
    };

    const syncProfileFromServer = async () => {
      if (cacheGet('profile')) return;
      try {
        const res = await API.getProfile();
        if (res && res.data) {
          cacheSet('profile', res.data);
          const cur = API.getUser() || {};
          const merged = { ...cur, ...res.data };
          API.setUser(merged);
          $('.user-name').text(merged.name || 'User');
          $('.user-email').text(merged.email || '');
          $('.profile-user-name').text(merged.name || 'User');
          $('.profile-user-email').text(merged.email || '');
          setUserAvatar(merged.avatar || '');
          syncRemoveVisibility();
        }
      } catch {}
    };
    syncProfileFromServer();

    const openProfile = () => {
      if (window.innerWidth <= 768 && window.AppleFluid?.closeMobileDrawer) {
        AppleFluid.closeMobileDrawer();
      }
      const user = API.getUser() || {};
      $('.profile-user-name').text(user.name || 'User');
      $('.profile-user-email').text(user.email || '');
      $('#profile-password-form')[0].reset();
      $('#profile-backend-note').hide().text('');
      renderUserAvatar();
      syncRemoveVisibility();
      $('#profile-modal').addClass('active');
    };

    $(document).off('click.profileBtn', '.user-info').on('click.profileBtn', '.user-info', openProfile);
    $(document).off('click.choosePhoto', '#btn-choose-photo, #profile-avatar-preview').on('click.choosePhoto', '#btn-choose-photo, #profile-avatar-preview', () => {
      document.getElementById('profile-photo-input')?.click();
    });

    $(document).off('change.photoInput', '#profile-photo-input').on('change.photoInput', '#profile-photo-input', async function () {
      const file = this.files && this.files[0];
      if (!file) return;
      try {
        const dataUrl = await compressAvatarImage(file);
        setUserAvatar(dataUrl);
        syncRemoveVisibility();
        try {
          const res = await API.updateProfile({ avatar: dataUrl });
          if (res && res.data) {
            API.setUser({ ...(API.getUser() || {}), ...res.data });
            cacheSet('profile', res.data);
          }
          showToast(t('profile_photo_saved'), 'success');
        } catch (err) {
          if (err && (err.status === 404 || err.status === 405 || err.status === 501)) {
            showToast(t('profile_photo_local_only'), 'info');
          } else {
            showToast(t('profile_photo_saved'), 'success');
          }
        }
      } catch (e) {
        showToast(e.message, 'error');
      } finally {
        this.value = '';
      }
    });

    $(document).off('click.removePhoto', '#btn-remove-photo').on('click.removePhoto', '#btn-remove-photo', async () => {
      setUserAvatar('');
      syncRemoveVisibility();
      try {
        const res = await API.updateProfile({ avatar: null });
        if (res && res.data) {
          API.setUser({ ...(API.getUser() || {}), ...res.data });
          cacheSet('profile', res.data);
        }
      } catch {}
      showToast(t('profile_photo_removed'), 'info');
    });

    $(document).off('submit.profilePwd', '#profile-password-form').on('submit.profilePwd', '#profile-password-form', async function (e) {
      e.preventDefault();
      const currentPassword = $('#profile-current-password').val();
      const newPassword = $('#profile-new-password').val();
      const confirmPassword = $('#profile-confirm-password').val();
      const noteEl = $('#profile-backend-note');
      noteEl.hide().text('');

      if (newPassword.length < 8) {
        showToast(t('profile_password_min'), 'error');
        return;
      }
      if (newPassword !== confirmPassword) {
        showToast(t('auth_passwords_mismatch'), 'error');
        return;
      }

      const btn = $('#btn-save-password');
      btn.prop('disabled', true).text(t('profile_password_updating'));
      try {
        const res = await API.changePassword({ current_password: currentPassword, new_password: newPassword });
        if (res && res.token) API.setToken(res.token);
        showToast(t('profile_password_updated'), 'success');
        $('#profile-password-form')[0].reset();
        $('#profile-modal').removeClass('active');
      } catch (err) {
        if (err && (err.status === 404 || err.status === 405 || err.status === 501)) {
          noteEl.text(t('profile_password_backend_required')).show();
          showToast(t('profile_password_backend_required'), 'error');
        } else {
          showToast(err.message || 'Password update failed', 'error');
        }
      } finally {
        btn.prop('disabled', false).text(t('profile_password_save'));
      }
    });
  }

  // ── RentUp AI Assistant Drawer (Liquid Glass Launcher + Static Mobile Full-Screen) ──
  const ASSISTANT_STORE_KEY = 'assistant_chat_state';

  function initAssistantDrawer(options = {}) {
    const isTenant = options && options.mode === 'tenant';
    const compactByDefault = Boolean(isTenant || (options && options.compactByDefault));
    const tenantToken = isTenant ? String(options.token || '').trim() : '';
    const tenantApiBase = String((options && options.apiBase) || 'https://rentup-api.n-k-dubey1997.workers.dev').replace(/\/+$/, '');
    const tenantUserName = isTenant ? String(options.userName || '').trim() : '';
    const storeKey = isTenant
      ? `assistant_tenant_chat_${tenantToken.slice(0, 12)}`
      : ASSISTANT_STORE_KEY;

    if (isTenant) {
      if (!tenantToken || document.getElementById('assistant-drawer')) return;
    } else if (!$('.sidebar').length || document.getElementById('assistant-drawer')) {
      return;
    }

    const isMobileView = () => window.innerWidth <= 768;
    const getUserName = () => isTenant ? tenantUserName : ((API.getUser() || {}).name || '').trim();
    const buildGreeting = () => {
      const name = getUserName();
      if (isTenant) {
        return name
          ? t('tenant_assistant_greeting', { name })
          : t('tenant_assistant_greeting_anon');
      }
      return name
        ? `Hi ${name}! Ask me anything about your properties, rooms, or monthly bills.`
        : `Hi there! Ask me anything about your properties, rooms, or monthly bills.`;
    };
    const makeSessionId = () => (isTenant ? 'tenant_' : 'rentup_') + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

    const loadState = () => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storeKey) || 'null');
        if (saved && saved.sessionId && Array.isArray(saved.messages) && saved.messages.length) {
          return saved;
        }
      } catch {}
      return { sessionId: makeSessionId(), sessionReady: false, messages: [{ role: 'bot', text: buildGreeting() }] };
    };

    const saveState = (st) => {
      try { sessionStorage.setItem(storeKey, JSON.stringify(st)); } catch {}
    };

    const formatReplyHtml = (text) =>
      escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    const drawerHtml = `
      <button type="button" class="btn btn-primary assistant-fab" id="assistant-fab" aria-label="Open RentUp Assistant" aria-expanded="false" aria-controls="assistant-drawer">
        <span class="assistant-fab-icon" aria-hidden="true"><i data-lucide="sparkles"></i></span>
        <span class="assistant-fab-label">RentUp Assistant</span>
      </button>
      <section class="glass-static assistant-drawer" id="assistant-drawer" role="dialog" aria-label="RentUp Assistant" aria-hidden="true">
        <div class="modal-header" id="assistant-header">
          <div class="assistant-header-brand">
            <span class="badge badge-accent" style="width:2.125rem;height:2.125rem;padding:0;justify-content:center;flex-shrink:0" aria-hidden="true"><i data-lucide="sparkles" style="width:16px;height:16px"></i></span>
            <div>
              <h2>RentUp Assistant</h2>
              <div class="assistant-status" id="assistant-status">Ready</div>
            </div>
          </div>
          <div class="assistant-header-actions">
            <button type="button" class="modal-close" id="assistant-reset" title="New chat" aria-label="New chat"><i data-lucide="rotate-ccw"></i></button>
            <button type="button" class="modal-close" id="assistant-close" title="Close" aria-label="Close">✕</button>
          </div>
        </div>
        <div class="assistant-messages" id="assistant-messages" aria-live="polite"></div>
        <div class="assistant-voice-bar" id="assistant-voice-bar" hidden></div>
        <form class="assistant-form" id="assistant-form" autocomplete="off">
          <input type="text" class="form-control" id="assistant-input" placeholder="${escapeHtml(isTenant ? t('tenant_assistant_placeholder') : 'Ask about rent, unpaid bills, rooms...')}" enterkeyhint="send" required>
          <button type="button" class="btn btn-secondary btn-icon assistant-mic-btn" id="assistant-mic" aria-label="${escapeHtml(t('voice_mic_start'))}" aria-pressed="false" title="${escapeHtml(t('voice_mic_start'))}">
            <i data-lucide="mic"></i>
          </button>
          <button type="submit" class="btn btn-primary btn-icon" id="assistant-send" aria-label="Send message">
            <i data-lucide="send"></i>
          </button>
        </form>
      </section>
    `;

    document.body.insertAdjacentHTML('beforeend', drawerHtml);
    if (typeof lucide !== 'undefined') lucide.createIcons();

    let state = loadState();
    let isBusy = false;
    let warmupPromise = null;
    let savedScrollY = 0;
    let mobileLocked = false;
    let baseViewportHeight = window.innerHeight;

    const $fab = $('#assistant-fab');
    const $drawer = $('#assistant-drawer');
    const $messages = $('#assistant-messages');
    const $input = $('#assistant-input');
    const $send = $('#assistant-send');
    const $status = $('#assistant-status');
    const micBtn = document.getElementById('assistant-mic');
    const voiceBar = document.getElementById('assistant-voice-bar');
    const drawerEl = $drawer[0];

    const scrollToBottom = () => {
      const el = $messages[0];
      if (el) el.scrollTop = el.scrollHeight;
    };

    let voiceCtrl = null;
    const ensureVoiceCtrl = () => {
      if (voiceCtrl) return voiceCtrl;
      if (window.RentUpVoice && micBtn && voiceBar) {
        const transcribe = async (blob, signal) => {
          if (isTenant) {
            const ct = (blob && blob.type) ? blob.type.split(';')[0] : 'audio/webm';
            const res = await fetch(`${tenantApiBase}/api/tenant/${encodeURIComponent(tenantToken)}/transcribe`, {
              method: 'POST',
              headers: { 'Content-Type': ct },
              body: blob,
              signal,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              const err = new Error(data.error || `Transcription failed (${res.status})`);
              err.status = res.status;
              throw err;
            }
            return data;
          }
          return API.transcribeAudio(blob, signal);
        };
        voiceCtrl = window.RentUpVoice.createController({
          inputEl: $input[0],
          micBtn,
          voiceBar,
          statusEl: $status[0],
          messagesEl: $messages[0],
          onScrollToBottom: scrollToBottom,
          transcribe,
          onToast: (msg, type) => showToast(msg, type),
          onSubmitRequested: () => {
            if ($input.val().trim()) $('#assistant-form').trigger('submit');
          },
        });
      }
      return voiceCtrl;
    };
    if (micBtn && voiceBar) {
      ensureVoiceCtrl();
      micBtn.addEventListener('click', () => {
        if (isBusy) return;
        const ctrl = ensureVoiceCtrl();
        if (!ctrl) {
          showToast(t('voice_error_generic'), 'error');
          return;
        }
        ctrl.toggle();
      });
    }

    const appendBubble = (role, text) => {
      const cls = role === 'user' ? 'assistant-msg assistant-msg-user' : 'assistant-msg assistant-msg-bot';
      $messages.append(`<div class="${cls}">${formatReplyHtml(text)}</div>`);
      scrollToBottom();
    };

    const renderMessages = () => {
      $messages.empty();
      state.messages.forEach((m) => appendBubble(m.role, m.text));
    };

    // Collapse "RentUp Assistant" label cleanly to a circle on non-dashboard screens,
    // whenever any modal is open, when scrolled down, or while the drawer is open.
    const isAnyModalOpen = () => Boolean(document.querySelector('.modal-overlay.active'));
    const updateFabCompact = () => {
      const scrollTop = mobileLocked ? savedScrollY : (window.scrollY || document.documentElement.scrollTop || 0);
      const compact = compactByDefault || scrollTop > 24 || $drawer.hasClass('active') || isAnyModalOpen();
      $fab.toggleClass('is-compact', compact);
    };

    if (typeof MutationObserver === 'function') {
      const modalObserver = new MutationObserver(() => updateFabCompact());
      document.querySelectorAll('.modal-overlay').forEach((overlay) => {
        modalObserver.observe(overlay, { attributes: true, attributeFilter: ['class'] });
      });
    }

    let scrollRaf = 0;
    window.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        updateFabCompact();
      });
    }, { passive: true });

    // Pin full-screen drawer to the exact visualViewport above the iOS keyboard
    const syncMobileViewport = () => {
      if (!mobileLocked || !$drawer.hasClass('active')) return;
      const vv = window.visualViewport;
      const vh = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      if (!vv || vh > baseViewportHeight) baseViewportHeight = Math.max(baseViewportHeight, vh);
      const keyboardOpen = (baseViewportHeight - vh) > 110;

      drawerEl.style.height = vh + 'px';
      drawerEl.style.top = offsetTop + 'px';
      drawerEl.style.bottom = 'auto';
      $drawer.toggleClass('is-keyboard-open', keyboardOpen);

      if (offsetTop > 0) window.scrollTo(0, 0);
      scrollToBottom();
    };

    const lockMobilePage = () => {
      if (mobileLocked) return;
      savedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      baseViewportHeight = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
      mobileLocked = true;
      document.documentElement.classList.add('assistant-mobile-open');
      document.body.classList.add('assistant-mobile-open');
      document.body.style.top = `-${savedScrollY}px`;
      syncMobileViewport();
    };

    const unlockMobilePage = () => {
      if (!mobileLocked) return;
      mobileLocked = false;
      $drawer.removeClass('is-keyboard-open');
      drawerEl.style.height = '';
      drawerEl.style.top = '';
      drawerEl.style.bottom = '';
      document.documentElement.classList.remove('assistant-mobile-open');
      document.body.classList.remove('assistant-mobile-open');
      document.body.style.top = '';

      const prevBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, savedScrollY);
      requestAnimationFrame(() => {
        document.documentElement.style.scrollBehavior = prevBehavior;
      });
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncMobileViewport);
      window.visualViewport.addEventListener('scroll', syncMobileViewport);
    }
    window.addEventListener('resize', () => {
      if (!$drawer.hasClass('active')) return;
      if (isMobileView()) {
        lockMobilePage();
        syncMobileViewport();
      } else {
        unlockMobilePage();
      }
    });

    // Prevent rubber-band page drag when touching header or input bar on iOS
    const preventBgDrag = (e) => {
      if (mobileLocked) e.preventDefault();
    };
    document.getElementById('assistant-header')?.addEventListener('touchmove', preventBgDrag, { passive: false });
    document.getElementById('assistant-form')?.addEventListener('touchmove', preventBgDrag, { passive: false });

    const ensureSession = (forceNew = false) => {
      if (forceNew) {
        state.sessionId = makeSessionId();
        state.sessionReady = false;
        warmupPromise = null;
        saveState(state);
      }
      return Promise.resolve();
    };

    const callAgent = async (text) => {
      if (isTenant) {
        const res = await fetch(`${tenantApiBase}/api/tenant/${encodeURIComponent(tenantToken)}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            sessionId: state.sessionId,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = new Error(
            res.status === 404
              ? (data.error || 'Link invalid or disabled')
              : (data.error || `Assistant unavailable (${res.status})`)
          );
          err.status = res.status;
          throw err;
        }
        if (data && typeof data.sessionId === 'string' && data.sessionId) {
          state.sessionId = data.sessionId;
          saveState(state);
        }
        return (data && typeof data.reply === 'string' && data.reply.trim())
          ? data.reply.trim()
          : "I couldn't get a reply right now. Please try again.";
      }

      const data = await API.chatAssistant({
        message: text,
        sessionId: state.sessionId,
      });
      if (data && typeof data.sessionId === 'string' && data.sessionId) {
        state.sessionId = data.sessionId;
        state.sessionReady = true;
        saveState(state);
      }
      return (data && typeof data.reply === 'string' && data.reply.trim())
        ? data.reply.trim()
        : "I couldn't get a reply right now. Please try again.";
    };

    const setOpen = (open) => {
      if (open && state.messages.length === 1 && state.messages[0].role === 'bot') {
        const freshGreeting = buildGreeting();
        if (state.messages[0].text !== freshGreeting) {
          state.messages[0].text = freshGreeting;
          saveState(state);
          renderMessages();
        }
      }

      if (open && isMobileView()) {
        if (window.AppleFluid?.closeMobileDrawer) AppleFluid.closeMobileDrawer();
        lockMobilePage();
      } else if (!open) {
        if (voiceCtrl && voiceCtrl.isActive()) voiceCtrl.cancel();
        $input.trigger('blur');
        unlockMobilePage();
      }

      $drawer.toggleClass('active', open).attr('aria-hidden', String(!open));
      $fab.attr('aria-expanded', String(open));
      updateFabCompact();

      if (open) {
        if (isMobileView()) requestAnimationFrame(syncMobileViewport);
        scrollToBottom();
        ensureSession(false).catch(() => {});
        if (!isMobileView()) {
          requestAnimationFrame(() => $input.trigger('focus'));
        }
      }
    };

    renderMessages();
    updateFabCompact();

    $input.on('focus', () => {
      if (mobileLocked) {
        setTimeout(syncMobileViewport, 60);
        setTimeout(syncMobileViewport, 280);
      }
    });

    $input.on('blur', () => {
      if (mobileLocked) {
        setTimeout(syncMobileViewport, 80);
      }
    });

    $fab.on('click', () => setOpen(!$drawer.hasClass('active')));
    $('#assistant-close').on('click', () => setOpen(false));
    $('#assistant-reset').on('click', () => {
      if (isBusy) return;
      if (voiceCtrl && voiceCtrl.isActive()) voiceCtrl.cancel();
      state = { sessionId: makeSessionId(), sessionReady: false, messages: [{ role: 'bot', text: buildGreeting() }] };
      warmupPromise = null;
      saveState(state);
      renderMessages();
      ensureSession(false).catch(() => {});
    });

    $(document).off('keydown.assistantEsc').on('keydown.assistantEsc', (e) => {
      if (e.key === 'Escape' && $drawer.hasClass('active')) setOpen(false);
    });

    $('#assistant-send').on('click', (e) => {
      if (voiceCtrl && voiceCtrl.isRecording()) {
        e.preventDefault();
        voiceCtrl.stop(true);
      }
    });

    $('#assistant-form').on('submit', async (e) => {
      e.preventDefault();
      if (voiceCtrl && voiceCtrl.isRecording()) {
        voiceCtrl.stop(true);
        return;
      }
      if (voiceCtrl && voiceCtrl.isActive()) {
        voiceCtrl.cancel();
      }
      const text = $input.val().trim();
      if (!text || isBusy) return;

      isBusy = true;
      $input.val('');
      $send.prop('disabled', true);
      $status.text('Thinking...');

      state.messages.push({ role: 'user', text });
      saveState(state);
      appendBubble('user', text);

      const $typing = $('<div class="assistant-msg assistant-msg-bot assistant-typing" aria-label="Typing"><span></span><span></span><span></span></div>');
      $messages.append($typing);
      scrollToBottom();

      try {
        const reply = await callAgent(text);
        $typing.remove();
        state.messages.push({ role: 'bot', text: reply });
        saveState(state);
        appendBubble('bot', reply);
      } catch (err) {
        $typing.remove();
        const errText = err && ((isTenant && err.status === 404) || err.status === 429)
          ? err.message
          : 'Sorry, I could not reach the assistant right now. Please try again in a moment.';
        appendBubble('bot', errText);
      } finally {
        isBusy = false;
        $send.prop('disabled', false);
        $status.text('Ready');
        if (!isMobileView()) $input.trigger('focus');
      }
    });
  }

  function initSidebar(activePage) {
    const user = API.getUser();
    if (user) {
      $('.user-name').text(user.name || 'User');
      $('.user-email').text(user.email || '');
    }
    renderUserAvatar();
    $('[data-i18n]').each(function () { $(this).text(t($(this).data('i18n'))); });
    $('.nav-link[data-page="' + activePage + '"]').addClass('active');
    const savedState = localStorage.getItem('rentup_sidebar_state');
    if (window.innerWidth > 768 && savedState === 'collapsed') {
      $('.sidebar, .main-content').css('transition', 'none');
      $('body').addClass('sidebar-collapsed');
      $('#sidebar-toggle').addClass('active').attr('aria-expanded', 'false');
      setTimeout(() => { $('.sidebar, .main-content').css('transition', ''); }, 50);
    } else if (window.innerWidth > 768) {
      $('#sidebar-toggle').attr('aria-expanded', 'true');
    }
    $('#sidebar-toggle').off('click').on('click', function () {
      if (window.innerWidth <= 768) {
        if (window.AppleFluid?.toggleMobileDrawer) {
          AppleFluid.toggleMobileDrawer();
        } else {
          $('body').toggleClass('sidebar-open');
          $(this).toggleClass('active');
        }
      } else {
        const isCollapsed = $('body').toggleClass('sidebar-collapsed').hasClass('sidebar-collapsed');
        $(this).toggleClass('active').attr('aria-expanded', String(!isCollapsed));
        localStorage.setItem('rentup_sidebar_state', isCollapsed ? 'collapsed' : 'open');
      }
    });
    $('.sidebar-overlay').off('click').on('click', function () {
      if (window.AppleFluid?.closeMobileDrawer) {
        AppleFluid.closeMobileDrawer();
      } else {
        $('body').removeClass('sidebar-open');
        $('#sidebar-toggle').removeClass('active');
      }
    });
    $('.sidebar .nav-link').on('click', function () {
      if (window.innerWidth <= 768) {
        if (window.AppleFluid?.closeMobileDrawer) {
          AppleFluid.closeMobileDrawer();
        } else {
          $('body').removeClass('sidebar-open');
          $('#sidebar-toggle').removeClass('active');
        }
      }
    });
    $(document).off('click.logoutBtn', '#btn-logout').on('click.logoutBtn', '#btn-logout', logout);
    initProfileModal();
    initAssistantDrawer({ compactByDefault: activePage !== 'dashboard' });
  }

  function logout() { API.clearToken(); window.location.href = 'index.html'; }
  function confirm(msg) { return window.confirm(msg); }
  function cacheSet(key, data) { try { sessionStorage.setItem('rentup_' + key, JSON.stringify({ ts: Date.now(), data })); } catch { } }
  function cacheGet(key, maxAge = 60000) { try { const item = JSON.parse(sessionStorage.getItem('rentup_' + key)); if (item && (Date.now() - item.ts) < maxAge) return item.data; } catch { } return null; }
  function cacheClear(prefix) { Object.keys(sessionStorage).forEach(k => { if (k.startsWith('rentup_' + (prefix || ''))) sessionStorage.removeItem(k); }); }
  function getStatusLabel(isPaid) { return isPaid === 1 ? t('status_paid') : isPaid === 2 ? t('status_partial') : t('status_unpaid'); }
  function getStatusClass(isPaid) { return isPaid === 1 ? 'badge-success' : isPaid === 2 ? 'badge-warning' : 'badge-danger'; }

  function pdfNum(amount) {
    const n = parseFloat(amount || 0);
    const parts = n.toFixed(n % 1 === 0 ? 0 : 2).split('.');
    parts[0] = parts[0].replace(/(\d)(?=(\d\d)+(\d)(?!\d))/g, '$1,');
    return parts.join('.');
  }

  function pdfSym() {
    const map = { INR: 'Rs.', PKR: 'Rs.', USD: '$', EUR: 'EUR', GBP: 'GBP' };
    return map[_currency] || _currency;
  }

  function pdfBrandRow() {
    const homeSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5856d6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>' +
      '<path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' +
      '</svg>';
    const iconUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(homeSvg);
    return `<div class="pdf-brand-row"><img class="pdf-brand-icon" src="${iconUri}" alt="RentUp" width="24" height="24"><span class="pdf-brand-name">RentUp</span></div>`;
  }

  // ── Apple-Designed PDF Renderer (Hindi Devanagari + ₹ + Smart A4 Pagination) ──
  async function generateApplePDF(bodyHtml, filename, isLandscape = false) {
    if (typeof html2canvas === 'undefined' || !window.jspdf) {
      throw new Error('PDF libraries not loaded');
    }

    const pxWidth = isLandscape ? 1123 : 794;
    const pxHeight = isLandscape ? 794 : 1123;
    const fontUrl = new URL('fonts/NotoSansDevanagari-Regular.ttf', window.location.href).href;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText =
      'position:fixed;top:0;left:-' + (pxWidth + 80) + 'px;' +
      'width:' + pxWidth + 'px;height:' + pxHeight + 'px;' +
      'border:none;pointer-events:none;opacity:0;z-index:-1;background:#ffffff;';
    document.body.appendChild(iframe);

    const safeLang = getLang() === 'hi' ? 'hi' : 'en';
    const safeFontUrl = escapeHtml(fontUrl);

    const iDoc = iframe.contentDocument;
    iDoc.open();
    iDoc.write(`<!DOCTYPE html>
<html lang="${safeLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @font-face {
      font-family: 'RentUpDevanagari';
      src: url('${safeFontUrl}') format('truetype');
      font-weight: 100 900;
      font-style: normal;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: ${pxWidth}px;
      background: #ffffff;
      color: #1d1d1f;
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, 'RentUpDevanagari', Arial, sans-serif;
      font-size: 12.5px;
      line-height: 18px;
      letter-spacing: normal;
      word-spacing: normal;
      -webkit-text-size-adjust: 100% !important;
      text-size-adjust: 100% !important;
      -webkit-font-smoothing: subpixel-antialiased;
    }
    * {
      box-sizing: border-box;
      letter-spacing: normal;
      word-spacing: normal;
      -webkit-text-size-adjust: 100% !important;
      text-size-adjust: 100% !important;
      max-height: 999999px;
    }
    *::before, *::after {
      display: none !important;
      content: none !important;
    }
    .pdf-page {
      width: ${pxWidth}px;
      padding: 36px 40px 44px;
      background: #ffffff;
    }
    .pdf-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
      padding-bottom: 18px;
      margin-bottom: 20px;
      border-bottom: 1px solid #e5e5ea;
    }
    .pdf-brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
    }
    .pdf-brand-icon {
      width: 24px;
      height: 24px;
      display: block;
      flex-shrink: 0;
    }
    .pdf-brand-name {
      font-size: 21px;
      line-height: 25px;
      font-weight: 700;
      color: #1d1d1f;
      letter-spacing: -0.022em;
    }
    .pdf-doc-title {
      font-size: 14.5px;
      line-height: 20px;
      font-weight: 600;
      color: #515154;
      margin-top: 2px;
    }
    .pdf-header-right {
      text-align: right;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }
    .pdf-meta-date {
      font-size: 11.5px;
      line-height: 16px;
      color: #6e6e73;
    }
    .pdf-pill {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11.5px;
      line-height: 15px;
      font-weight: 600;
    }
    .pdf-pill-accent { background: #eeeeff; color: #4a47c7; }
    .pdf-pill-success { background: #e6f7ec; color: #1b8a3e; }
    .pdf-pill-warning { background: #fff4df; color: #a65e00; }
    .pdf-pill-danger { background: #ffebe9; color: #d72b20; }
    .pdf-info-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }
    .pdf-info-grid-2 {
      grid-template-columns: repeat(2, 1fr);
    }
    .pdf-info-grid-3 {
      grid-template-columns: repeat(3, 1fr);
    }
    .pdf-card {
      background: #f5f5f7;
      border: 1px solid #e8e8ed;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .pdf-card-label {
      font-size: 11px;
      line-height: 15px;
      font-weight: 600;
      color: #6e6e73;
      margin-bottom: 4px;
    }
    .pdf-card-value {
      font-size: 13.5px;
      line-height: 19px;
      font-weight: 600;
      color: #1d1d1f;
      font-variant-numeric: tabular-nums;
    }
    .pdf-card-value-lg {
      font-size: 17px;
      line-height: 22px;
      font-weight: 700;
      color: #1d1d1f;
      font-variant-numeric: tabular-nums;
    }
    .pdf-callout {
      background: #f5f5ff;
      border: 1px solid #e2e1fb;
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 12px;
      line-height: 18px;
      color: #423fb3;
      margin-bottom: 18px;
    }
    .pdf-callout div, .pdf-callout td {
      font-size: 12px;
      line-height: 18px;
      color: #423fb3;
    }
    .pdf-box-table {
      display: table !important;
      width: 100% !important;
      border-collapse: collapse !important;
      border: none !important;
      margin: 0 !important;
    }
    .pdf-box-table td {
      display: table-cell !important;
      padding: 0 !important;
      border: none !important;
      background: transparent !important;
      text-align: left !important;
      vertical-align: top !important;
    }
    .pdf-section-title {
      font-size: 13.5px;
      line-height: 19px;
      font-weight: 700;
      color: #1d1d1f;
      margin: 18px 0 10px;
    }
    .pdf-table-wrap {
      border: 1px solid #e5e5ea;
      border-radius: 12px;
      overflow: hidden;
      background: #ffffff;
    }
    table {
      display: table !important;
      width: 100% !important;
      border-collapse: collapse !important;
      table-layout: auto !important;
    }
    thead { display: table-header-group !important; }
    tbody { display: table-row-group !important; }
    tfoot { display: table-footer-group !important; }
    tr { display: table-row !important; }
    th, td {
      display: table-cell !important;
      padding: 10px 12px;
      text-align: left;
      vertical-align: middle;
      font-variant-numeric: tabular-nums;
    }
    thead th {
      background: #f5f5f7;
      color: #515154;
      font-size: 11.5px;
      line-height: 16px;
      font-weight: 600;
      border-bottom: 1px solid #e5e5ea;
    }
    tbody td {
      font-size: 12.5px;
      line-height: 18px;
      color: #1d1d1f;
      border-bottom: 1px solid #f0f0f3;
    }
    tbody tr:last-child td { border-bottom: none; }
    tfoot td {
      background: #f5f5ff;
      color: #1d1d1f;
      font-size: 13.5px;
      line-height: 19px;
      font-weight: 700;
      border-top: 1px solid #d9d8f7;
      padding: 12px;
    }
    tfoot .pdf-accent-text {
      font-size: 14px;
      line-height: 19px;
    }
    .pdf-num {
      text-align: right;
      font-weight: 600;
      white-space: nowrap;
    }
    .pdf-accent-text { color: #4a47c7; font-weight: 700; }
    .pdf-charts-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .pdf-chart-box {
      border: 1px solid #e5e5ea;
      border-radius: 12px;
      padding: 12px;
      background: #ffffff;
    }
    .pdf-chart-box-title {
      font-size: 12px;
      line-height: 17px;
      font-weight: 600;
      color: #515154;
      margin-bottom: 8px;
    }
    .pdf-chart-box img {
      width: 100%;
      height: auto;
      display: block;
    }
    .pdf-notes-box {
      margin-top: 16px;
      background: #f5f5f7;
      border: 1px solid #e8e8ed;
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 12.5px;
      line-height: 18px;
      color: #515154;
    }
    .pdf-notes-box div:not(.pdf-card-label), .pdf-notes-box td {
      font-size: 12.5px;
      line-height: 18px;
      color: #515154;
    }
    .pdf-notes-box .pdf-card-label {
      font-size: 11px;
      line-height: 15px;
      color: #6e6e73;
    }
  </style>
</head>
<body><div class="pdf-page">${bodyHtml}</div></body>
</html>`);
    iDoc.close();

    // Wait for fonts (including local NotoSansDevanagari) & images
    try {
      await Promise.race([
        Promise.all([
          iDoc.fonts.load('14px RentUpDevanagari').catch(() => {}),
          iDoc.fonts.ready,
          ...Array.from(iDoc.images).map(img => img.complete ? Promise.resolve() : new Promise(res => { img.onload = res; img.onerror = res; })),
        ]),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    } catch {}
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    // Wrap callout & notes blocks inside table cells to defeat iOS Safari block-text autosizing
    iDoc.querySelectorAll('.pdf-callout, .pdf-notes-box').forEach((box) => {
      if (box.querySelector('.pdf-box-table')) return;
      const tbl = iDoc.createElement('table');
      tbl.className = 'pdf-box-table';
      const tbody = iDoc.createElement('tbody');
      const tr = iDoc.createElement('tr');
      const td = iDoc.createElement('td');
      while (box.firstChild) td.appendChild(box.firstChild);
      tr.appendChild(td);
      tbody.appendChild(tr);
      tbl.appendChild(tbody);
      box.appendChild(tbl);
    });

    // Normalize any browser font-boosting so every text element matches exact target px
    const iWin = iDoc.defaultView || window;
    const targetTypography = [
      ['.pdf-brand-name', 21, 25],
      ['.pdf-doc-title', 14.5, 20],
      ['.pdf-meta-date', 11.5, 16],
      ['.pdf-pill', 11.5, 15],
      ['.pdf-card-label', 11, 15],
      ['.pdf-card-value', 13.5, 19],
      ['.pdf-card-value-lg', 17, 22],
      ['.pdf-callout, .pdf-callout div, .pdf-callout td', 12, 18],
      ['.pdf-section-title', 13.5, 19],
      ['.pdf-chart-box-title', 12, 17],
      ['thead th', 11.5, 16],
      ['tbody td', 12.5, 18],
      ['tfoot td', 13.5, 19],
      ['tfoot .pdf-accent-text', 14, 19],
      ['.pdf-notes-box, .pdf-notes-box td, .pdf-notes-box div:not(.pdf-card-label)', 12.5, 18],
      ['.pdf-notes-box .pdf-card-label', 11, 15],
    ];
    for (let pass = 0; pass < 2; pass++) {
      targetTypography.forEach(([selector, targetFs, targetLh]) => {
        iDoc.querySelectorAll(selector).forEach((el) => {
          const actual = parseFloat(iWin.getComputedStyle(el).fontSize);
          if (actual && Math.abs(actual - targetFs) > 0.35) {
            const currentSet = parseFloat(el.style.fontSize) || targetFs;
            const compensated = Math.max(6, (currentSet * targetFs) / actual);
            el.style.setProperty('font-size', compensated.toFixed(2) + 'px', 'important');
            el.style.setProperty('line-height', ((compensated / targetFs) * targetLh).toFixed(2) + 'px', 'important');
          }
        });
      });
    }

    // Smart row-aware pagination so no row or card is sliced across A4 boundaries
    const usableBottomMargin = 36;
    const avoidEls = Array.from(iDoc.querySelectorAll('.pdf-avoid-break, .pdf-table-wrap tbody tr, .pdf-table-wrap tfoot tr'));
    for (const el of avoidEls) {
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0 || rect.height >= pxHeight - 80) continue;
      const startPage = Math.floor(rect.top / pxHeight);
      const effectiveBottom = rect.bottom + usableBottomMargin;
      const endPage = Math.floor((effectiveBottom - 1) / pxHeight);
      if (endPage > startPage) {
        const pushPx = (startPage + 1) * pxHeight - rect.top + 32;
        if (el.tagName === 'TR') {
          const spacer = iDoc.createElement('tr');
          spacer.className = 'pdf-page-spacer';
          spacer.innerHTML = `<td colspan="99" style="height:${Math.ceil(pushPx)}px;padding:0;border:none;background:transparent;"></td>`;
          el.parentNode.insertBefore(spacer, el);
        } else {
          const curMargin = parseFloat(getComputedStyle(el).marginTop) || 0;
          el.style.marginTop = (curMargin + Math.ceil(pushPx)) + 'px';
        }
      }
    }

    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const contentHeight = Math.max(iDoc.body.scrollHeight, pxHeight);
    iframe.style.height = contentHeight + 'px';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    let canvas;
    try {
      canvas = await html2canvas(iDoc.body, {
        scale: 1.85,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: pxWidth,
        windowWidth: pxWidth,
        windowHeight: contentHeight,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });
    } finally {
      document.body.removeChild(iframe);
    }

    const mmWidth = isLandscape ? 297 : 210;
    const mmHeight = isLandscape ? 210 : 297;
    const scaleFactor = canvas.width / pxWidth;
    const pageHeightPx = pxHeight * scaleFactor;
    const totalPages = Math.max(1, Math.ceil((canvas.height - 4) / pageHeightPx));

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    for (let page = 0; page < totalPages; page++) {
      if (page > 0) pdf.addPage();
      const srcY = page * pageHeightPx;
      const srcH = Math.min(pageHeightPx, canvas.height - srcY);
      if (srcH <= 0) break;
      const pc = document.createElement('canvas');
      pc.width = canvas.width;
      pc.height = srcH;
      pc.getContext('2d').drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);
      const imgHeightMm = (srcH / scaleFactor / pxWidth) * mmWidth;
      pdf.addImage(pc.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, mmWidth, imgHeightMm);

      // Subtle Apple footer with page numbers
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(142, 142, 147);
      pdf.text('RentUp', 11, mmHeight - 6);
      pdf.text(`${page + 1} / ${totalPages}`, mmWidth - 11, mmHeight - 6, { align: 'right' });
    }

    pdf.save(filename);
  }

  return {
    initTheme, setTheme, toggleTheme, toggleLang, initTopBar,
    showToast, escapeHtml, setCurrency, getCurrencySymbol,
    formatCurrency, formatCurrencyNum, getCurrentMonth,
    formatMonth, formatMonthFull, formatDate, getPrevMonth,
    requireAuth, initSidebar, initAssistantDrawer, logout, confirm,
    cacheSet, cacheGet, cacheClear,
    getStatusLabel, getStatusClass,
    pdfNum, pdfSym, pdfBrandRow,
    getUserAvatar, setUserAvatar, renderUserAvatar,
    generateApplePDF,
  };
})();

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (!closeBtn) return;
    const modalId = closeBtn.getAttribute('data-close-modal');
    if (modalId) document.getElementById(modalId)?.classList.remove('active');
  });
}

if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
