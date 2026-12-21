// ============================================================
// RentUp — Tenant Self-Service Portal Logic (No Login Required)
// Strictly scoped via share_token (`?t=<share_token>`).
// ============================================================

$(function () {
  const TENANT_API_BASE = 'https://rentup-api.n-k-dubey1997.workers.dev';
  const params = new URLSearchParams(window.location.search);
  const token = (params.get('t') || '').trim();

  Utils.initTheme();
  Utils.initTopBar();
  $('[data-i18n]').each(function () { $(this).text(t($(this).data('i18n'))); });
  if (typeof lucide !== 'undefined') lucide.createIcons();

  let portalData = null;

  function showError(kind) {
    $('#tenant-loading').hide();
    $('#tenant-content').hide();
    const isInvalid = kind === 'invalid';
    $('#tenant-error-icon').attr('data-lucide', isInvalid ? 'link-2-off' : 'wifi-off');
    $('#tenant-error-title').text(t(isInvalid ? 'tenant_invalid_title' : 'tenant_error_title'));
    $('#tenant-error-desc').text(t(isInvalid ? 'tenant_invalid_desc' : 'tenant_error_desc'));
    $('#btn-tenant-retry').toggle(!isInvalid);
    $('#tenant-error').show();
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function renderPortal(data) {
    const esc = Utils.escapeHtml;
    const room = data.room || {};
    const property = data.property || {};
    const bills = Array.isArray(data.bills) ? data.bills : [];
    const summary = data.summary || {};

    Utils.setCurrency(data.currency || 'INR');

    const titleText = room.tenant_name || room.name || t('tenant_portal_title');
    document.title = `RentUp — ${titleText}`;
    $('#tenant-heading').text(titleText);

    const subParts = [];
    if (room.name) subParts.push(room.name);
    if (property.name) subParts.push(property.name);
    if (property.address) subParts.push(property.address);
    $('#tenant-subtitle').text(subParts.join(' · '));

    const meta = $('#tenant-property-meta');
    meta.empty();
    if (room.name) {
      meta.append(`<span class="badge badge-accent"><i data-lucide="door-open" style="width:12px;height:12px;margin-right:4px"></i> ${esc(room.name)}</span>`);
    }
    if (Number(property.electricity_rate || 0) > 0) {
      meta.append(`<span class="badge badge-warning"><i data-lucide="zap" style="width:12px;height:12px;margin-right:4px"></i> ${esc(Utils.formatCurrency(property.electricity_rate))} ${esc(t('per_unit'))}</span>`);
    }

    // Derive fallback metrics safely if any summary field is omitted
    const computedDue = bills.filter(b => Number(b.is_paid) !== 1).reduce((s, b) => s + Number(b.total_amount || 0), 0);
    const computedUnpaid = bills.filter(b => Number(b.is_paid) !== 1).length;
    const computedPaid = bills.filter(b => Number(b.is_paid) === 1).reduce((s, b) => s + Number(b.total_amount || 0), 0);

    const currentDue = summary.current_due !== undefined ? Number(summary.current_due) : computedDue;
    const unpaidCount = summary.unpaid_count !== undefined ? Number(summary.unpaid_count) : computedUnpaid;
    const totalPaid = summary.total_paid !== undefined ? Number(summary.total_paid) : computedPaid;
    const monthlyRent = summary.default_rent !== undefined ? Number(summary.default_rent) : Number(room.default_rent || 0);

    $('#t-stat-due').text(Utils.formatCurrency(currentDue));
    $('#t-stat-unpaid').text(String(unpaidCount));
    $('#t-stat-paid').text(Utils.formatCurrency(totalPaid));
    $('#t-stat-rent').text(Utils.formatCurrency(monthlyRent));

    const tbody = $('#tenant-bills-body');
    if (!bills.length) {
      tbody.html(
        `<tr><td colspan="8" class="empty-state" style="padding:36px"><div class="e-icon"><i data-lucide="receipt"></i></div><p>${esc(t('tenant_no_bills'))}</p></td></tr>`
      );
    } else {
      tbody.html(bills.map((b, idx) => {
        const prevRead = Number(b.elec_reading_prev || 0);
        const currRead = Number(b.elec_reading || 0);
        const units = Number(b.electricity_units || 0);
        const hasReading = prevRead > 0 || currRead > 0;
        const elecMeta = hasReading
          ? `<div class="tenant-cell-sub">${esc(prevRead)} → ${esc(currRead)} (${esc(units)} u)</div>`
          : `<div class="tenant-cell-sub">${esc(units)} u</div>`;

        const gasUnits = Number(b.gas_units || 0);
        const gasMeta = gasUnits > 0
          ? `<div class="tenant-cell-sub">${esc(gasUnits)} u</div>`
          : '';

        const statusVal = Number(b.is_paid || 0);
        const monthLabel = b.month ? Utils.formatMonth(b.month) : '-';

        return `<tr>
          <td data-label="${esc(t('th_month'))}" style="font-weight:600">${esc(monthLabel)}</td>
          <td data-label="${esc(t('th_rent'))}" class="amt-cell">${esc(Utils.formatCurrency(b.rent_amount))}</td>
          <td data-label="${esc(t('pdf_electricity'))}">
            <div class="tenant-cell-stack">
              <div class="amt-cell">${esc(Utils.formatCurrency(b.electricity_amount))}</div>
              ${elecMeta}
            </div>
          </td>
          <td data-label="${esc(t('pdf_gas'))}">
            <div class="tenant-cell-stack">
              <div class="amt-cell">${esc(Utils.formatCurrency(b.gas_amount))}</div>
              ${gasMeta}
            </div>
          </td>
          <td data-label="${esc(t('th_total'))}" class="amt-cell total-value">${esc(Utils.formatCurrency(b.total_amount))}</td>
          <td data-label="${esc(t('th_status'))}"><span class="badge ${Utils.getStatusClass(statusVal)}">${esc(Utils.getStatusLabel(statusVal))}</span></td>
          <td data-label="${esc(t('tenant_th_notes'))}" class="tenant-notes-cell"><span class="tenant-notes-text">${esc(b.notes || '-')}</span></td>
          <td data-label="${esc(t('tenant_th_receipt'))}" style="white-space:nowrap">
            <button type="button" class="btn btn-secondary btn-sm" data-action="receipt" data-idx="${idx}" aria-label="${esc(t('tenant_download_receipt'))}">
              <i data-lucide="file-text"></i> <span>PDF</span>
            </button>
          </td>
        </tr>`;
      }).join(''));
    }

    $('#tenant-loading').hide();
    $('#tenant-error').hide();
    $('#tenant-content').show();
    if (typeof lucide !== 'undefined') lucide.createIcons();

    Utils.initAssistantDrawer({
      mode: 'tenant',
      token,
      userName: room.tenant_name || room.name || '',
      apiBase: TENANT_API_BASE,
    });
  }

  async function downloadReceiptPDF(bill) {
    if (!portalData || !bill) return;
    Utils.showToast(t('loading') || 'Generating PDF...', 'info');
    try {
      const esc = Utils.escapeHtml;
      const room = portalData.room || {};
      const property = portalData.property || {};
      const statusVal = Number(bill.is_paid || 0);
      const statusClass = statusVal === 1 ? 'pdf-pill-success' : statusVal === 2 ? 'pdf-pill-warning' : 'pdf-pill-danger';
      const curML = bill.month ? Utils.formatMonth(bill.month) : '-';
      const prevML = bill.month ? Utils.formatMonth(Utils.getPrevMonth(bill.month)) : '-';
      const rate = bill.electricity_rate !== undefined && bill.electricity_rate !== null
        ? bill.electricity_rate
        : (property.electricity_rate || 0);
      const hasReading = Number(bill.elec_reading_prev || 0) > 0 || Number(bill.elec_reading || 0) > 0;
      const readingSuffix = hasReading
        ? ` · ${t('tenant_elec_reading')}: ${bill.elec_reading_prev || 0} → ${bill.elec_reading || 0}`
        : '';

      const html = `
        <div class="pdf-header">
          <div>
            ${Utils.pdfBrandRow()}
            <div class="pdf-doc-title">${esc(t('pdf_title'))}</div>
          </div>
          <div class="pdf-header-right">
            <span class="pdf-pill ${statusClass}">${esc(Utils.getStatusLabel(statusVal))}</span>
            <div class="pdf-meta-date">${esc(t('pdf_generated'))}: ${esc(new Date().toLocaleDateString())}</div>
          </div>
        </div>

        <div class="pdf-info-grid pdf-avoid-break">
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_tenant'))}</div>
            <div class="pdf-card-value">${esc(room.tenant_name || '-')}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_room'))}</div>
            <div class="pdf-card-value">${esc(room.name || '-')}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_property'))}</div>
            <div class="pdf-card-value">${esc(property.name || '-')}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_month'))}</div>
            <div class="pdf-card-value">${esc(curML)}</div>
          </div>
        </div>

        <div class="pdf-callout pdf-avoid-break">
          <div>• ${esc(t('pdf_rent_note', { currentMonth: curML }))}</div>
          <div>• ${esc(t('pdf_elec_gas_note', { prevMonth: prevML }))}</div>
        </div>

        <div class="pdf-table-wrap">
          <table>
            <thead>
              <tr>
                <th>${esc(t('pdf_item'))}</th>
                <th>${esc(t('pdf_details'))}</th>
                <th style="text-align:right">${esc(t('pdf_amount'))}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="font-weight:600">${esc(t('pdf_rent'))}</td>
                <td>${esc(t('pdf_rent_detail', { month: curML }))}</td>
                <td class="pdf-num">${esc(Utils.formatCurrency(bill.rent_amount))}</td>
              </tr>
              <tr>
                <td style="font-weight:600">${esc(t('pdf_electricity'))}</td>
                <td>${esc(t('pdf_elec_detail', { units: bill.electricity_units || 0, rate, month: prevML }) + readingSuffix)}</td>
                <td class="pdf-num">${esc(Utils.formatCurrency(bill.electricity_amount))}</td>
              </tr>
              <tr>
                <td style="font-weight:600">${esc(t('pdf_gas'))}</td>
                <td>${esc(t('th_gas_units'))}: ${esc(bill.gas_units || 0)}</td>
                <td class="pdf-num">${esc(Utils.formatCurrency(bill.gas_amount))}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2">${esc(t('pdf_total'))}</td>
                <td class="pdf-num pdf-accent-text">${esc(Utils.formatCurrency(bill.total_amount))}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        ${bill.notes ? `
          <div class="pdf-notes-box pdf-avoid-break">
            <div class="pdf-card-label">${esc(t('pdf_notes'))}</div>
            <div>${esc(bill.notes)}</div>
          </div>
        ` : ''}
      `;

      const safeFilePart = String(room.tenant_name || room.name || 'Room').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const safeMonth = String(bill.month || 'receipt').replace(/[^a-zA-Z0-9_-]+/g, '_');
      await Utils.generateApplePDF(html, `RentUp_${safeFilePart}_${safeMonth}.pdf`, false);
      Utils.showToast(t('bill_pdf_downloaded'), 'success');
    } catch (e) {
      Utils.showToast('PDF failed: ' + (e && e.message ? e.message : 'Unknown error'), 'error');
    }
  }

  $('#tenant-bills-body').on('click', '[data-action="receipt"]', function () {
    const idx = Number($(this).data('idx'));
    const bill = portalData && Array.isArray(portalData.bills) ? portalData.bills[idx] : null;
    if (bill) downloadReceiptPDF(bill);
  });

  async function loadPortal() {
    if (!token) {
      showError('invalid');
      return;
    }
    $('#tenant-error').hide();
    $('#tenant-content').hide();
    $('#tenant-loading').show();
    try {
      const res = await fetch(`${TENANT_API_BASE}/api/tenant/${encodeURIComponent(token)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (res.status === 404 || res.status === 400) {
        showError('invalid');
        return;
      }
      if (!res.ok) {
        showError('network');
        return;
      }
      const json = await res.json();
      const payload = json && json.room ? json : (json && json.data ? json.data : null);
      if (!payload || !payload.room) {
        showError('invalid');
        return;
      }
      portalData = payload;
      renderPortal(payload);
    } catch {
      showError('network');
    }
  }

  $('#btn-tenant-retry').on('click', loadPortal);
  loadPortal();
});
