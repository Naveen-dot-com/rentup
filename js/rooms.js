// ============================================================
// RentUp v2 — Rooms Logic
// ============================================================

$(function () {
  if (!Utils.requireAuth()) return;
  Utils.initTheme();
  Utils.initSidebar('rooms');
  Utils.initTopBar();
  lucide.createIcons();
  $('[data-i18n]').each(function () { $(this).text(t($(this).data('i18n'))); });
  $('#room-name').attr('placeholder', t('room_name_ph'));
  $('#room-tenant').attr('placeholder', t('room_tenant_ph'));
  $('#room-rent').attr('placeholder', t('room_rent_ph'));

  // Load settings for currency
  (async () => {
    try {
      const res = await API.getSettings();
      Utils.setCurrency(res.data.currency || 'INR');
    } catch {}
  })();

  let allProperties = [], currentRooms = [];

  async function loadProperties() {
    const cached = Utils.cacheGet('properties');
    if (cached) populatePropertyFilters(cached);
    try {
      const res = await API.getProperties();
      allProperties = res.data;
      populatePropertyFilters(res.data);
      Utils.cacheSet('properties', res.data);
    } catch {}
  }

  function populatePropertyFilters(props) {
    allProperties = props;
    const filter = $('#filter-property');
    const modal = $('#room-property');
    filter.find('option:not(:first)').remove();
    modal.find('option:not(:first)').remove();
    props.forEach(p => {
      const safeId = Number(p.id);
      const safeName = Utils.escapeHtml(p.name);
      filter.append(`<option value="${safeId}">${safeName}</option>`);
      modal.append(`<option value="${safeId}">${safeName}</option>`);
    });
  }

  async function loadRooms() {
    const propId = $('#filter-property').val();
    const cacheKey = 'rooms_' + propId;
    const cached = Utils.cacheGet(cacheKey);
    if (cached) { currentRooms = cached; render(cached); }
    try {
      const res = await API.getRooms(propId);
      currentRooms = res.data;
      render(res.data);
      Utils.cacheSet(cacheKey, res.data);
    } catch (e) {
      if (!cached) Utils.showToast(e.message, 'error');
    }
  }

  // Search rooms
  $('#search-rooms').on('input', function() {
    const q = $(this).val().toLowerCase();
    $('#rooms-grid .item-card').each(function() {
      $(this).toggle($(this).text().toLowerCase().includes(q));
    });
  });

  function buildTenantUrl(shareToken) {
    if (!shareToken) return '';
    return `${new URL('tenant.html', window.location.href).href}?t=${encodeURIComponent(shareToken)}`;
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  function syncShareSection(room) {
    const section = $('#room-share-section');
    if (!section.length) return;
    if (!room) {
      section.hide();
      return;
    }
    section.show();
    const hasToken = Boolean(room.share_token);
    const enabled = hasToken ? Number(room.share_enabled ?? 1) === 1 : false;
    $('#room-share-url').val(hasToken ? buildTenantUrl(room.share_token) : '');
    $('#room-share-enabled').prop('checked', enabled).prop('disabled', !hasToken);
    $('#btn-copy-room-share').prop('disabled', !hasToken);
    $('#btn-regen-room-share').prop('disabled', false);
    $('#room-share-note').text(hasToken ? '' : t('room_share_unavailable')).toggle(!hasToken);
  }

  function render(rooms) {
    const grid = $('#rooms-grid');
    if (!rooms.length) {
      grid.html(`<div class="empty-state"><div class="e-icon"><i data-lucide="door-open"></i></div><h3>${Utils.escapeHtml(t('room_no_rooms'))}</h3><p>${Utils.escapeHtml(t('room_no_rooms_desc'))}</p></div>`);
      lucide.createIcons();
      return;
    }
    grid.html(rooms.map(r => `
      <div class="item-card glass slide-up">
        <div class="card-header">
          <div>
            <div class="card-title">${Utils.escapeHtml(r.name)}</div>
            <div class="card-subtitle">${Utils.escapeHtml(r.property_name)}</div>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-icon btn-secondary btn-sm" data-action="share" data-id="${Number(r.id)}" title="${Utils.escapeHtml(t('room_share_link'))}" aria-label="${Utils.escapeHtml(t('room_share_link'))}"><i data-lucide="share-2"></i></button>
            <button type="button" class="btn btn-icon btn-secondary btn-sm" data-action="edit" data-id="${Number(r.id)}" title="${Utils.escapeHtml(t('edit'))}"><i data-lucide="pencil"></i></button>
            <button type="button" class="btn btn-icon btn-danger btn-sm" data-action="delete" data-id="${Number(r.id)}" title="${Utils.escapeHtml(t('delete'))}"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
        <div class="card-body">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:8px 10px;border-radius:8px;background:${r.tenant_name ? 'var(--success-bg)' : 'var(--warning-bg)'}">
            <i data-lucide="user" style="width:16px;height:16px;color:${r.tenant_name ? 'var(--success)' : 'var(--warning)'}"></i>
            <span style="font-weight:600;font-size:0.9rem;color:${r.tenant_name ? 'var(--success)' : 'var(--warning)'}">${Utils.escapeHtml(r.tenant_name || t('room_no_tenant'))}</span>
          </div>
          <div class="card-meta">
            <span class="badge badge-accent">${Utils.escapeHtml(Utils.formatCurrency(r.default_rent))} ${Utils.escapeHtml(t('room_per_month'))}</span>
            ${r.share_token && Number(r.share_enabled ?? 1) === 0 ? `<span class="badge badge-warning">${Utils.escapeHtml(t('room_share_disabled_badge'))}</span>` : ''}
          </div>
        </div>
      </div>
    `).join(''));
    lucide.createIcons();
  }

  $('#rooms-grid').on('click', '[data-action]', function () {
    const action = $(this).data('action');
    const id = Number($(this).data('id'));
    const r = currentRooms.find(x => Number(x.id) === id);
    if (!r) return;
    if (action === 'edit') window.editRoom(r);
    else if (action === 'delete') window.deleteRoom(r.id, r.name);
    else if (action === 'share') window.copyTenantLink(r);
  });

  window.copyTenantLink = async function (r) {
    if (!r || !r.share_token) {
      Utils.showToast(t('room_share_unavailable'), 'info');
      return;
    }
    const url = buildTenantUrl(r.share_token);
    const copied = await copyToClipboard(url);
    Utils.showToast(copied ? t('room_share_copied') : t('room_share_copy_failed'), copied ? 'success' : 'error');
  };

  $('#filter-property').on('change', loadRooms);

  $('#btn-add-room').on('click', function () {
    if (!allProperties.length) { Utils.showToast(t('room_create_property_first'), 'error'); return; }
    $('#room-id').val('');
    $('#room-modal-title').text(t('room_add_title'));
    $('#room-form')[0].reset();
    syncShareSection(null);
    $('#room-modal').addClass('active');
  });

  window.editRoom = function (r) {
    $('#room-id').val(r.id);
    $('#room-modal-title').text(t('room_edit'));
    $('#room-name').val(r.name);
    $('#room-tenant').val(r.tenant_name || '');
    $('#room-rent').val(r.default_rent);
    $('#room-property').val(r.property_id);
    syncShareSection(r);
    $('#room-modal').addClass('active');
  };

  $('#btn-copy-room-share').on('click', async function () {
    const url = $('#room-share-url').val();
    if (!url) return;
    const copied = await copyToClipboard(url);
    Utils.showToast(copied ? t('room_share_copied') : t('room_share_copy_failed'), copied ? 'success' : 'error');
  });

  $('#room-share-enabled').on('change', async function () {
    const id = Number($('#room-id').val());
    if (!id) return;
    const nextEnabled = this.checked ? 1 : 0;
    const toggleEl = this;
    $(toggleEl).prop('disabled', true);
    try {
      const res = await API.manageRoomShare(id, { share_enabled: nextEnabled });
      const updated = (res && res.data) || res || {};
      const room = currentRooms.find(x => Number(x.id) === id);
      if (room) {
        room.share_enabled = updated.share_enabled !== undefined ? Number(updated.share_enabled) : nextEnabled;
        if (updated.share_token) room.share_token = updated.share_token;
        syncShareSection(room);
      }
      Utils.cacheClear('rooms');
      render(currentRooms);
      Utils.showToast(nextEnabled ? t('room_share_enabled_toast') : t('room_share_disabled_toast'), 'success');
    } catch (e) {
      toggleEl.checked = !nextEnabled;
      Utils.showToast(e.message, 'error');
    } finally {
      $(toggleEl).prop('disabled', false);
    }
  });

  $('#btn-regen-room-share').on('click', async function () {
    const id = Number($('#room-id').val());
    const room = currentRooms.find(x => Number(x.id) === id);
    if (!id || !room) return;
    if (!Utils.confirm(t('room_share_regen_confirm', { name: room.name }))) return;
    const btn = $(this);
    btn.prop('disabled', true);
    try {
      const res = await API.manageRoomShare(id, { action: 'regenerate' });
      const updated = (res && res.data) || res || {};
      if (updated.share_token) room.share_token = updated.share_token;
      if (updated.share_enabled !== undefined) room.share_enabled = Number(updated.share_enabled);
      syncShareSection(room);
      Utils.cacheClear('rooms');
      render(currentRooms);
      Utils.showToast(t('room_share_regenerated'), 'success');
    } catch (e) {
      Utils.showToast(e.message, 'error');
    } finally {
      btn.prop('disabled', false);
    }
  });

  window.deleteRoom = async function (id, name) {
    if (!Utils.confirm(t('room_delete_confirm', { name }))) return;
    try {
      await API.deleteRoom(id);
      Utils.showToast(t('room_deleted'), 'success');
      Utils.cacheClear('rooms');
      loadRooms();
    } catch (e) { Utils.showToast(e.message, 'error'); }
  };

  $('#room-form').on('submit', async function (e) {
    e.preventDefault();
    const data = {
      property_id: parseInt($('#room-property').val()),
      name: $('#room-name').val().trim(),
      tenant_name: $('#room-tenant').val().trim(),
      default_rent: parseFloat($('#room-rent').val()) || 0,
    };
    const id = $('#room-id').val();
    try {
      if (id) {
        await API.updateRoom(id, data);
        Utils.showToast(t('room_updated'), 'success');
      } else {
        await API.createRoom(data);
        Utils.showToast(t('room_created'), 'success');
      }
      $('#room-modal').removeClass('active');
      Utils.cacheClear('rooms');
      loadRooms();
    } catch (e) { Utils.showToast(e.message, 'error'); }
  });

 // loadProperties().then(loadRooms);
  Promise.all([loadProperties(), loadRooms()]);
});
