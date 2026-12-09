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
              <button type="button" class="modal-close" aria-label="Close" onclick="$('#profile-modal').removeClass('active')">✕</button>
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
                <input type="password" id="profile-new-password" class="form-control" minlength="6" autocomplete="new-password" required>
              </div>
              <div class="form-group">
                <label for="profile-confirm-password" data-i18n="profile_confirm_password">${escapeHtml(t('profile_confirm_password'))}</label>
                <input type="password" id="profile-confirm-password" class="form-control" minlength="6" autocomplete="new-password" required>
              </div>
              <div class="profile-sync-note" id="profile-backend-note" style="display:none"></div>
              <div class="modal-footer">
                <button type="button" class="btn btn-secondary" onclick="$('#profile-modal').removeClass('active')" data-i18n="cancel">${escapeHtml(t('cancel'))}</button>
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

      if (newPassword.length < 6) {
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
    initProfileModal();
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

    const iDoc = iframe.contentDocument;
    iDoc.open();
    iDoc.write(`<!DOCTYPE html>
<html lang="${getLang()}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @font-face {
      font-family: 'RentUpDevanagari';
      src: url('${fontUrl}') format('truetype');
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
    requireAuth, initSidebar, logout, confirm,
    cacheSet, cacheGet, cacheClear,
    getStatusLabel, getStatusClass,
    pdfNum, pdfSym, pdfBrandRow,
    getUserAvatar, setUserAvatar, renderUserAvatar,
    generateApplePDF,
  };
})();

if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
