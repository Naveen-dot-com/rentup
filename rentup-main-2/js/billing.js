// ============================================================
// RentUp v4 — Billing Page Logic
// Sorting, Filters, Hindi+₹ PDF, Individual+Consolidated
// ============================================================
$(function () {
  if (!Utils.requireAuth()) return;
  Utils.initTheme(); Utils.initSidebar('billing'); Utils.initTopBar(); lucide.createIcons();
  $('[data-i18n]').each(function () { $(this).text(t($(this).data('i18n'))); });
  let allProperties = [], allRooms = [], currentBills = [], sortCol = 'id', sortDir = -1;

  // Populate year filter
  const curYear = new Date().getFullYear();
  for (let y = curYear; y >= curYear - 5; y--) $('#filter-year').append(`<option value="${y}">${y}</option>`);
  $('#filter-year').prepend('<option value="">All Years</option>');
  // Month filter
  const monthNames = getLang() === 'hi' ? ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'] : ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  monthNames.forEach((m, i) => $('#filter-month-num').append(`<option value="${String(i+1).padStart(2,'0')}">${m}</option>`));

  const safeExcelCell = (v) => {
    const s = String(v ?? '');
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  };

  async function loadSettings() { try { const r = await API.getSettings(); Utils.setCurrency(r.data.currency || 'INR'); } catch {} }
  async function loadProperties() {
    try { const r = await API.getProperties(); allProperties = r.data; const f = $('#filter-property'), m = $('#bill-property'); f.find('option:not(:first)').remove(); m.find('option:not(:first)').remove(); r.data.forEach(p => { const opt = `<option value="${Number(p.id)}">${Utils.escapeHtml(p.name)}</option>`; f.append(opt); m.append(opt); }); } catch {}
  }
  async function loadRooms() { try { const r = await API.getRooms(); allRooms = r.data; } catch {} }

  async function loadBills() {
    // Build month param from year + month filters
    const year = $('#filter-year').val();
    const monthNum = $('#filter-month-num').val();
    let month = '';
    if (year && monthNum) month = year + '-' + monthNum;
    else if (year) month = ''; // will filter client-side
    const propId = $('#filter-property').val();
    try {
      const r = await API.getBills(month, propId);
      let bills = r.data;
      // Client-side year filter when no specific month
      if (year && !monthNum) bills = bills.filter(b => b.month.startsWith(year));
      currentBills = bills;
      sortAndRender();
    } catch (e) { Utils.showToast(e.message, 'error'); }
  }

  function sortAndRender() {
    const sorted = [...currentBills].sort((a, b) => {
      let va = a[sortCol], vb = b[sortCol];
      if (typeof va === 'string') { va = va.toLowerCase(); vb = (vb || '').toLowerCase(); }
      if (va < vb) return -1 * sortDir;
      if (va > vb) return 1 * sortDir;
      return 0;
    });
    renderBills(sorted);
  }

  function renderBills(bills) {
    const body = $('#bills-body');
    const esc = Utils.escapeHtml;
    if (!bills.length) { body.html('<tr><td colspan="12" class="empty-state" style="padding:36px"><div class="e-icon"><i data-lucide="receipt"></i></div><p>'+esc(t('dash_no_bills'))+'</p></td></tr>'); lucide.createIcons(); return; }
    body.html(bills.map(b => `<tr>
      <td data-label="${esc(t('th_tenant'))}" style="font-weight:600">${esc(b.tenant_name || '-')}</td>
      <td data-label="${esc(t('th_room'))}">${esc(b.room_name)}</td>
      <td data-label="${esc(t('th_property'))}">${esc(b.property_name)}</td>
      <td data-label="${esc(t('th_month'))}">${esc(Utils.formatMonth(b.month))}</td>
      <td data-label="${esc(t('th_rent'))}" class="amt-cell">${esc(Utils.formatCurrency(b.rent_amount))}</td>
      <td data-label="${esc(t('th_elec_units'))}">${Number(b.electricity_units || 0)}</td>
      <td data-label="${esc(t('th_elec_amount'))}" class="amt-cell">${esc(Utils.formatCurrency(b.electricity_amount))}</td>
      <td data-label="${esc(t('th_gas_units'))}">${Number(b.gas_units || 0)}</td>
      <td data-label="${esc(t('th_gas'))}" class="amt-cell">${esc(Utils.formatCurrency(b.gas_amount))}</td>
      <td data-label="${esc(t('th_total'))}" class="amt-cell total-value">${esc(Utils.formatCurrency(b.total_amount))}</td>
      <td data-label="${esc(t('th_status'))}"><button type="button" class="badge ${Utils.getStatusClass(b.is_paid)} status-toggle" data-action="status" data-id="${Number(b.id)}">${esc(Utils.getStatusLabel(b.is_paid))}</button></td>
      <td data-label="${esc(t('th_actions'))}" style="white-space:nowrap;justify-content:flex-end;gap:4px">
        <button type="button" class="btn btn-icon btn-secondary btn-sm" data-action="edit" data-id="${Number(b.id)}" title="${esc(t('edit'))}"><i data-lucide="pencil"></i></button>
        <button type="button" class="btn btn-icon btn-danger btn-sm" data-action="delete" data-id="${Number(b.id)}" title="${esc(t('delete'))}"><i data-lucide="trash-2"></i></button>
        <button type="button" class="btn btn-icon btn-secondary btn-sm" data-action="pdf" data-id="${Number(b.id)}" title="PDF"><i data-lucide="file-text"></i></button>
        <button type="button" class="btn btn-icon btn-secondary btn-sm" data-action="excel" data-id="${Number(b.id)}" title="Excel"><i data-lucide="file-spreadsheet"></i></button>
      </td>
    </tr>`).join(''));
    lucide.createIcons();
  }

  $('#bills-body').on('click', '[data-action]', function () {
    const action = $(this).data('action');
    const id = Number($(this).data('id'));
    if (!id) return;
    if (action === 'status') window.cycleStatus(id);
    else if (action === 'edit') window.editBill(id);
    else if (action === 'delete') window.deleteBill(id);
    else if (action === 'pdf') window.exportSinglePDF(id);
    else if (action === 'excel') window.exportSingleExcel(id);
  });

  // Column sorting
  $('#bills-table thead th[data-sort]').on('click', function () {
    const col = $(this).data('sort');
    if (sortCol === col) sortDir *= -1; else { sortCol = col; sortDir = -1; }
    sortAndRender();
  });

  $('#search-billing').on('input', function() {
    const q = $(this).val().toLowerCase();
    $('#bills-body tr').each(function() {
      if ($(this).find('td').length > 1) { // Skip empty state row
        $(this).toggle($(this).text().toLowerCase().includes(q));
      }
    });
  });

  $('#bill-property').on('change', function () { const pid = $(this).val(); const rs = $('#bill-room'); rs.find('option:not(:first)').remove(); if (!pid) return; allRooms.filter(r => String(r.property_id) === String(pid)).forEach(r => rs.append(`<option value="${Number(r.id)}">${Utils.escapeHtml(r.name)}${r.tenant_name ? ' (' + Utils.escapeHtml(r.tenant_name) + ')' : ''}</option>`)); });
  $('#filter-year, #filter-month-num, #filter-property').on('change', loadBills);
 // $('#btn-add-bill').on('click', function () { $('#bill-id').val(''); $('#bill-modal-title').text(t('bill_new_title')); $('#bill-form')[0].reset(); $('#bill-month').val(Utils.getCurrentMonth()); $('#bill-room').find('option:not(:first)').remove(); $('#bill-modal').addClass('active'); });
$('#btn-add-bill').on('click', function () {
  $('#bill-id').val('');
  $('#bill-modal-title').text(t('bill_new_title'));
  $('#bill-form')[0].reset();
  $('#bill-month').val(Utils.getCurrentMonth());

  // Default property for new bills
  const defaultProperty = allProperties.find(
    p => String(p.name).trim().toLowerCase() === 'varanasi'
  );

  if (defaultProperty) {
    $('#bill-property').val(defaultProperty.id).trigger('change');
  }

  $('#bill-modal').addClass('active');
});
  
  window.editBill = function (id) {
    const b = currentBills.find(x => x.id === id); if (!b) return;
    $('#bill-id').val(b.id); $('#bill-modal-title').text(t('bill_edit_title'));
    const room = allRooms.find(r => r.id === b.room_id);
    $('#bill-property').val(room ? room.property_id : '').trigger('change');
    setTimeout(() => $('#bill-room').val(b.room_id), 50);
    $('#bill-month').val(b.month); $('#bill-rent').val(b.rent_amount);
    $('#bill-elec-prev').val(b.elec_reading_prev || 0); $('#bill-elec-current').val(b.elec_reading || 0); $('#bill-elec-units').val(b.electricity_units);
    $('#bill-gas-units').val(b.gas_units); $('#bill-gas-amount').val(b.gas_amount); $('#bill-notes').val(b.notes || '');
    $('#bill-modal').addClass('active');
  };

  async function autoFillPrevReading() {
    const roomId = $('#bill-room').val();
    const month = $('#bill-month').val();
    const propId = $('#bill-property').val();
    if (!roomId || !month || !propId || $('#bill-id').val()) return; // don't auto-fill on edit
    const prevMonth = Utils.getPrevMonth(month);
    try {
      const prevBills = (await API.getBills(prevMonth, propId)).data;
      const prevBill = prevBills.find(b => String(b.room_id) === String(roomId));
      if (prevBill) {
        $('#bill-elec-prev').val(prevBill.elec_reading || 0);
        $('#bill-rent').val(prevBill.rent_amount || '');
      } else {
        $('#bill-elec-prev').val('');
      }
    } catch(e) {}
  }

  $('#bill-room, #bill-month').on('change', autoFillPrevReading);

  $('#bill-form').on('submit', async function (e) {
    e.preventDefault(); const roomId = $('#bill-room').val();
    if (!roomId) { Utils.showToast(t('bill_select_room'), 'error'); return; }
    const elecPrev = parseFloat($('#bill-elec-prev').val()) || 0;
    const elecCurr = parseFloat($('#bill-elec-current').val()) || 0;
    let units = elecCurr >= elecPrev ? elecCurr - elecPrev : 0;
    if ($('#bill-elec-units').val() && !$('#bill-elec-prev').val() && !$('#bill-elec-current').val()) {
        units = parseFloat($('#bill-elec-units').val()); // fallback if manual units used
    }
    const data = { room_id: parseInt(roomId), month: $('#bill-month').val(), rent_amount: parseFloat($('#bill-rent').val()) || undefined, elec_reading_prev: elecPrev, elec_reading: elecCurr, electricity_units: units, gas_units: parseFloat($('#bill-gas-units').val()) || 0, gas_amount: parseFloat($('#bill-gas-amount').val()) || 0, notes: $('#bill-notes').val() };
    const id = $('#bill-id').val();
    try { if (id) { await API.updateBill(id, data); Utils.showToast(t('bill_updated'), 'success'); } else { await API.createBill(data); Utils.showToast(t('bill_created'), 'success'); } $('#bill-modal').removeClass('active'); loadBills(); } catch (err) { Utils.showToast(err.message, 'error'); }
  });

  window.deleteBill = async function (id) {
    if (!Utils.confirm(t('delete') + '?')) return;
    try { await API.deleteBill(id); Utils.showToast(t('bill_status_updated'), 'success'); loadBills(); } catch (err) { Utils.showToast(err.message, 'error'); }
  };

  window.cycleStatus = async function (id) { try { await API.togglePaid(id); Utils.showToast(t('bill_status_updated'), 'success'); loadBills(); } catch (e) { Utils.showToast(e.message, 'error'); } };

  // Single Bill PDF — Apple Design Invoice (Hindi Devanagari + ₹)
  window.exportSinglePDF = async function (id) {
    const bill = currentBills.find(b => b.id === id); if (!bill) return;
    Utils.showToast(t('loading') || 'Generating PDF...', 'info');
    try {
      const esc = Utils.escapeHtml;
      const prevML = Utils.formatMonth(Utils.getPrevMonth(bill.month));
      const curML = Utils.formatMonth(bill.month);
      const statusClass = bill.is_paid === 1 ? 'pdf-pill-success' : bill.is_paid === 2 ? 'pdf-pill-warning' : 'pdf-pill-danger';

      const html = `
        <div class="pdf-header">
          <div>
            ${Utils.pdfBrandRow()}
            <div class="pdf-doc-title">${esc(t('pdf_title'))}</div>
          </div>
          <div class="pdf-header-right">
            <span class="pdf-pill ${statusClass}">${esc(Utils.getStatusLabel(bill.is_paid))}</span>
            <div class="pdf-meta-date">${esc(t('pdf_generated'))}: ${esc(new Date().toLocaleDateString())}</div>
          </div>
        </div>

        <div class="pdf-info-grid pdf-avoid-break">
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_tenant'))}</div>
            <div class="pdf-card-value">${esc(bill.tenant_name || '-')}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_room'))}</div>
            <div class="pdf-card-value">${esc(bill.room_name)}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_property'))}</div>
            <div class="pdf-card-value">${esc(bill.property_name)}</div>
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
                <td>${esc(t('pdf_elec_detail', { units: bill.electricity_units, rate: bill.electricity_rate, month: prevML }))}</td>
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

      await Utils.generateApplePDF(html, 'RentUp_' + (bill.tenant_name || bill.room_name) + '_' + bill.month + '.pdf', false);
      Utils.showToast(t('bill_pdf_downloaded'), 'success');
    } catch (e) {
      console.error('PDF error:', e);
      Utils.showToast('PDF failed: ' + e.message, 'error');
    }
  };
  window.exportSingleExcel = function (id) {
    const b = currentBills.find(x => x.id === id); if (!b) return;
    const sym = Utils.getCurrencySymbol();
    const data = [{ [t('th_tenant')]: safeExcelCell(b.tenant_name || '-'), [t('th_room')]: safeExcelCell(b.room_name), [t('th_property')]: safeExcelCell(b.property_name), [t('th_month')]: Utils.formatMonth(b.month), [t('th_rent')]: sym + ' ' + b.rent_amount, [t('th_elec_units')]: b.electricity_units, [t('th_elec_amount')]: sym + ' ' + b.electricity_amount, [t('th_gas_units')]: b.gas_units || 0, [t('th_gas')]: sym + ' ' + b.gas_amount, [t('th_total')]: sym + ' ' + b.total_amount, [t('th_status')]: Utils.getStatusLabel(b.is_paid), 'Generated On': new Date().toLocaleString() }];
    const ws = XLSX.utils.json_to_sheet(data); 
    ws['!cols'] = [{wch: 20}, {wch: 15}, {wch: 25}, {wch: 12}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 12}, {wch: 20}];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, t('nav_billing'));
    XLSX.writeFile(wb, `RentUp_${b.tenant_name || b.room_name}_${b.month}.xlsx`);
  };

  // Consolidated PDF — Apple Design Landscape Report (Hindi Devanagari + ₹)
  $('#btn-export-all-pdf').on('click', async function () {
    if (!currentBills.length) { Utils.showToast(t('bill_no_bills_export'), 'error'); return; }
    Utils.showToast(t('loading') || 'Generating PDF...', 'info');
    try {
      const esc = Utils.escapeHtml;
      const total = currentBills.reduce((s, b) => s + (b.total_amount || 0), 0);
      const pendingBills = currentBills.filter(b => b.is_paid !== 1);
      const pendingTotal = pendingBills.reduce((s, b) => s + (b.total_amount || 0), 0);
      const statusPillClass = (isPaid) => isPaid === 1 ? 'pdf-pill-success' : isPaid === 2 ? 'pdf-pill-warning' : 'pdf-pill-danger';

      const rows = currentBills.map(b => `
        <tr>
          <td style="font-weight:600">${esc(b.tenant_name || '-')}</td>
          <td>${esc(b.room_name)}</td>
          <td>${esc(b.property_name)}</td>
          <td>${esc(Utils.formatMonth(b.month))}</td>
          <td class="pdf-num">${esc(Utils.formatCurrency(b.rent_amount))}</td>
          <td style="text-align:right">${esc(b.electricity_units)}</td>
          <td class="pdf-num">${esc(Utils.formatCurrency(b.electricity_amount))}</td>
          <td style="text-align:right">${esc(b.gas_units || 0)}</td>
          <td class="pdf-num">${esc(Utils.formatCurrency(b.gas_amount))}</td>
          <td class="pdf-num pdf-accent-text">${esc(Utils.formatCurrency(b.total_amount))}</td>
          <td><span class="pdf-pill ${statusPillClass(b.is_paid)}">${esc(Utils.getStatusLabel(b.is_paid))}</span></td>
        </tr>
      `).join('');

      const html = `
        <div class="pdf-header">
          <div>
            ${Utils.pdfBrandRow()}
            <div class="pdf-doc-title">${esc(t('bill_consolidated_title'))}</div>
          </div>
          <div class="pdf-header-right">
            <span class="pdf-pill pdf-pill-accent">${esc(t('pdf_bills_count', { count: currentBills.length }))}</span>
            <div class="pdf-meta-date">${esc(t('pdf_generated'))}: ${esc(new Date().toLocaleDateString())}</div>
          </div>
        </div>

        <div class="pdf-info-grid pdf-info-grid-3 pdf-avoid-break">
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('nav_billing'))}</div>
            <div class="pdf-card-value-lg">${esc(currentBills.length)}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('th_total'))}</div>
            <div class="pdf-card-value-lg pdf-accent-text">${esc(Utils.formatCurrency(total))}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('pdf_unpaid_summary'))}</div>
            <div class="pdf-card-value-lg" style="color:${pendingBills.length ? '#d72b20' : '#1b8a3e'}">${esc(Utils.formatCurrency(pendingTotal))}</div>
          </div>
        </div>

        <div class="pdf-table-wrap">
          <table>
            <thead>
              <tr>
                <th>${esc(t('th_tenant'))}</th>
                <th>${esc(t('th_room'))}</th>
                <th>${esc(t('th_property'))}</th>
                <th>${esc(t('th_month'))}</th>
                <th style="text-align:right">${esc(t('th_rent'))}</th>
                <th style="text-align:right">${esc(t('th_elec_units'))}</th>
                <th style="text-align:right">${esc(t('th_elec_amount'))}</th>
                <th style="text-align:right">${esc(t('th_gas_units'))}</th>
                <th style="text-align:right">${esc(t('th_gas'))}</th>
                <th style="text-align:right">${esc(t('th_total'))}</th>
                <th>${esc(t('th_status'))}</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;

      await Utils.generateApplePDF(html, 'RentUp_All_Bills.pdf', true);
      Utils.showToast(t('bill_pdf_downloaded'), 'success');
    } catch (e) {
      console.error('PDF error:', e);
      Utils.showToast('PDF failed: ' + e.message, 'error');
    }
  });
  // Consolidated Excel
  $('#btn-export-all-excel').on('click', function () {
    if (!currentBills.length) { Utils.showToast(t('bill_no_bills_export'), 'error'); return; }
    const sym = Utils.getCurrencySymbol();
    const data = currentBills.map(b => ({ [t('th_tenant')]: safeExcelCell(b.tenant_name || '-'), [t('th_room')]: safeExcelCell(b.room_name), [t('th_property')]: safeExcelCell(b.property_name), [t('th_month')]: Utils.formatMonth(b.month), [t('th_rent')]: sym + ' ' + b.rent_amount, [t('th_elec_units')]: b.electricity_units, [t('th_elec_amount')]: sym + ' ' + b.electricity_amount, [t('th_gas_units')]: b.gas_units || 0, [t('th_gas')]: sym + ' ' + b.gas_amount, [t('th_total')]: sym + ' ' + b.total_amount, [t('th_status')]: Utils.getStatusLabel(b.is_paid) }));
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [{wch: 20}, {wch: 15}, {wch: 25}, {wch: 12}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 12}];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, t('nav_billing'));
    XLSX.writeFile(wb, 'RentUp_All_Bills.xlsx'); Utils.showToast(t('bill_excel_downloaded'), 'success');
  });

  //async function init() { await loadSettings(); await Promise.all([loadProperties(), loadRooms()]); loadBills(); }
  async function init() { await Promise.all([loadSettings(), loadProperties(), loadRooms(), loadBills()]); }
  init();
});
