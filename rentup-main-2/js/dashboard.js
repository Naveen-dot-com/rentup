// ============================================================
// RentUp — Dashboard (programmatic jsPDF — no html2canvas)
// ============================================================
$(function () {
  if (!Utils.requireAuth()) return;
  Utils.initTheme(); Utils.initSidebar('dashboard'); Utils.initTopBar(); lucide.createIcons();
  $('[data-i18n]').each(function () { $(this).text(t($(this).data('i18n'))); });

  let dashData = null, allBills = [];
  let charts = {};

  const curYear = new Date().getFullYear();
  for (let y = curYear; y >= curYear - 5; y--) $('#chart-year').append(`<option value="${y}">${y}</option>`);
  $('#chart-year').prepend('<option value="">All Years</option>');

  async function loadSettings() { try { const r = await API.getSettings(); Utils.setCurrency(r.data.currency || 'INR'); } catch {} }

  async function loadDashboard() {
    const month = Utils.getCurrentMonth();
    try {
      const res = await API.getDashboard(month);
      dashData = res.data;
      $('#stat-properties').text(res.data.total_properties);
      $('#stat-rooms').text(res.data.total_rooms);
      $('#stat-revenue').text(Utils.formatCurrency(res.data.monthly_revenue));
      $('#stat-unpaid').text(res.data.unpaid_count);
      renderRecentBills(res.data.recent_bills || []);
    } catch (e) { Utils.showToast(e.message, 'error'); }
  }

  async function loadFilters() {
    try {
      const [pRes, rRes] = await Promise.all([API.getProperties(), API.getRooms()]);
      pRes.data.forEach(p => $('#chart-property').append(`<option value="${Number(p.id)}">${Utils.escapeHtml(p.name)}</option>`));
      rRes.data.forEach(r => $('#chart-room').append(`<option value="${Number(r.id)}">${Utils.escapeHtml(r.name)} (${Utils.escapeHtml(r.property_name)})</option>`));
    } catch {}
  }

  async function loadAllBills() {
    try {
      const res = await API.getBills();
      allBills = res.data;
      renderCharts();
    } catch {}
  }

  function getFilteredBills() {
    let bills = [...allBills];
    const year = $('#chart-year').val();
    const propId = $('#chart-property').val();
    const roomId = $('#chart-room').val();
    if (year) bills = bills.filter(b => b.month.startsWith(year));
    if (propId) bills = bills.filter(b => b.property_name === $('#chart-property option:selected').text());
    if (roomId) bills = bills.filter(b => String(b.room_id) === String(roomId));
    return bills;
  }

  function aggregateByMonth(bills) {
    const map = {};
    bills.forEach(b => {
      if (!map[b.month]) map[b.month] = { rent: 0, electricity: 0, elec_units: 0, gas: 0, gas_units: 0, total: 0 };
      map[b.month].rent += b.rent_amount;
      map[b.month].electricity += b.electricity_amount;
      map[b.month].elec_units += b.electricity_units;
      map[b.month].gas += b.gas_amount;
      map[b.month].gas_units += b.gas_units || 0;
      map[b.month].total += b.total_amount;
    });
    return Object.keys(map).sort().map(m => ({ month: m, ...map[m] }));
  }

  // This is for chart values show on bars/lines. This change is till line number 127 (Chart.register(valueLabelsPlugin);)
  const valueLabelsPlugin = {
  id: 'valueLabels',

  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const isCurrency = chart.canvas.id !== 'chart-elec';
    const textColor = (!window.__rentupPdfCapture && document.documentElement.getAttribute('data-theme') === 'dark')
      ? '#f5f5f7'
      : '#515154';

    ctx.save();
    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;

      meta.data.forEach((element, index) => {
        const value = dataset.data[index];

        if (value === null || value === undefined || Number(value) === 0) return;
         const area = chart.chartArea;

  if (element.x <= area.left + 20) {
    ctx.textAlign = 'left';
  } else if (element.x >= area.right - 20) {
    ctx.textAlign = 'right';
  } else {
    ctx.textAlign = 'center';
  }

        const label = isCurrency
          ? Utils.getCurrencySymbol() + ' ' + Utils.formatCurrencyNum(value)
          : Utils.formatCurrencyNum(value);

        if (chart.config.type === 'line') {
          ctx.fillStyle = textColor;
          ctx.textBaseline = 'bottom';
          ctx.fillText(label, element.x, Math.max(14, element.y - 8));
          return;
        }

const top = Math.min(element.y, element.base);
const bottom = Math.max(element.y, element.base);
const height = bottom - top;

// Electricity & Gas: always show value above the bar
if (
  chart.canvas.id === 'chart-elec' ||
  chart.canvas.id === 'chart-gas'
) {
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, element.x, Math.max(14, top - 6));
}
// else if (height >= 20) {
//   // Stacked bar: keep value inside the bar
//   ctx.fillStyle = '#ffffff';
//   ctx.textBaseline = 'middle';
//   ctx.fillText(label, element.x, (top + bottom) / 2);
// } else {
//   ctx.fillStyle = textColor;
//   ctx.textBaseline = 'bottom';
//   ctx.fillText(label, element.x, top - 4);
// }

    else if (height >= 20) {
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, element.x, (top + bottom) / 2);
// } else if (
//   chart.canvas.id === 'chart-revenue' &&
//   window.innerWidth <= 768
// ) {
//   // On mobile, move small stacked-segment labels above the stack
//   // so Electricity/Gas values don't collide.
//   const metas = chart.getSortedVisibleDatasetMetas();

//   const stackTop = Math.min(
//     ...metas
//       .map(meta => meta.data[index]?.y)
//       .filter(y => typeof y === 'number')
//   );

//   const offset =
//     datasetIndex === chart.data.datasets.length - 1 ? 6 : 18;

//   ctx.fillStyle = textColor;
//   ctx.textBaseline = 'bottom';
//   ctx.fillText(label, element.x, stackTop - offset);
// } else {

  } else if (chart.canvas.id === 'chart-revenue') {
  // Move small stacked-segment labels above the stack
  // so Electricity/Gas values don't collide.
  const metas = chart.getSortedVisibleDatasetMetas();

  const stackTop = Math.min(
    ...metas
      .map(meta => meta.data[index]?.y)
      .filter(y => typeof y === 'number')
  );

  const offset =
    datasetIndex === chart.data.datasets.length - 1 ? 6 : 20;

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, element.x, Math.max(14, stackTop - offset));
} else {
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, element.x, Math.max(14, top - 4));
}
      });
    });

    ctx.restore();
  }
};

Chart.register(valueLabelsPlugin);

/* Keep legend and Y-axis outside the horizontally scrolling canvas */
function updateStaticChartUI(key, chart) {
  const legend = document.getElementById(`legend-${key}`);
  const axis = document.getElementById(`yaxis-${key}`);

  if (legend) {
    legend.innerHTML = chart.data.datasets.map(ds => {
      const color = Array.isArray(ds.backgroundColor)
        ? ds.backgroundColor[0]
        : (ds.borderColor || ds.backgroundColor || '#888');

      return `
        <span>
          <i style="background:${Utils.escapeHtml(color)}"></i>
          ${Utils.escapeHtml(ds.label || '')}
        </span>
      `;
    }).join('');
  }

  if (axis && chart.scales.y) {
    axis.innerHTML = chart.scales.y.ticks.map(tick => {
      const y = chart.scales.y.getPixelForValue(tick.value);

      return `
        <span style="top:${Number(y)}px">
          ${Utils.escapeHtml(tick.label)}
        </span>
      `;
    }).join('');
  }
}


function renderCharts() {
    const bills = getFilteredBills();
    const data = aggregateByMonth(bills);
    const labels = data.map(d => Utils.formatMonth(d.month));

    const visibleMonths = 3;

document.querySelectorAll('.chart-scroll').forEach(scroll => {
  const width = scroll.clientWidth;
  const chartWidth = Math.max(
    width,
    (labels.length / visibleMonths) * width
  );

  const inner = scroll.querySelector('.chart-scroll-inner');
  if (inner) inner.style.width = `${chartWidth}px`;
});
    
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#b4b4bb' : '#515154';
    const rentColor = isDark ? '#7573f5' : '#5856d6';
    const elecColor = isDark ? '#32d4c2' : '#00a896';
    const gasColor = isDark ? '#ffd60a' : '#f59f00';
  //  const commonOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: textColor, font: { family: 'Inter', size: 11 } } } }, scales: { x: { grid: { display: false }, ticks: { color: textColor, font: { size: 10 } } }, y: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 10 } } } } };
const commonOpts = {
  responsive: true,
  maintainAspectRatio: false,
  layout: {
    padding: {
      top: 26,
      right: 16,
      bottom: 6,
      left: 10
    }
  },
  plugins: {
    legend: {
      display: false
    },
    tooltip: {
      mode: 'index',
      intersect: false
    }
  },

  scales: {
    x: {
      grid: {
        display: false
      },
      ticks: {
        color: textColor,
        font: {
          size: 10
        }
      }
    },

    y: {
      grace: '14%',
      grid: {
        color: gridColor
      },
      ticks: {
        display: false
      }
    }
  }
};
  
    if (charts.revenue) charts.revenue.destroy();
    charts.revenue = new Chart(document.getElementById('chart-revenue'), {
      type: 'bar', data: { labels, datasets: [
        { label: t('chart_rent'), data: data.map(d => d.rent), backgroundColor: rentColor, borderRadius: 5 },
        { label: t('chart_electricity'), data: data.map(d => d.electricity), backgroundColor: elecColor, borderRadius: 5 },
        { label: t('chart_gas'), data: data.map(d => d.gas), backgroundColor: gasColor, borderRadius: 5 },
      ] }, options: { ...commonOpts, plugins: { ...commonOpts.plugins, tooltip: { mode: 'index', intersect: false } }, scales: { ...commonOpts.scales, x: { ...commonOpts.scales.x, stacked: true }, y: { ...commonOpts.scales.y, stacked: true } } }
    });
  updateStaticChartUI('revenue', charts.revenue);

    if (charts.rent) charts.rent.destroy();
    const ctxRent = document.getElementById('chart-rent').getContext('2d');
    const gradRent = ctxRent.createLinearGradient(0, 0, 0, 400);
    gradRent.addColorStop(0, isDark ? 'rgba(117,115,245,0.42)' : 'rgba(88,86,214,0.34)'); gradRent.addColorStop(1, 'rgba(88,86,214,0.0)');
    charts.rent = new Chart(document.getElementById('chart-rent'), {
      type: 'line', data: { labels, datasets: [{ label: t('chart_rent'), data: data.map(d => d.rent), borderColor: rentColor, backgroundColor: gradRent, borderWidth: 3, tension: 0.4, fill: true, pointRadius: 4, pointBackgroundColor: isDark ? '#1c1c1e' : '#ffffff', pointBorderColor: rentColor, pointBorderWidth: 2 }] }, options: commonOpts
    });
  updateStaticChartUI('rent', charts.rent);

    if (charts.elec) charts.elec.destroy();
    charts.elec = new Chart(document.getElementById('chart-elec'), {
      type: 'bar', data: { labels, datasets: [{ label: 'Units', data: data.map(d => d.elec_units), backgroundColor: elecColor, borderRadius: 5, barPercentage: 0.5 }] }, options: {
  ...commonOpts,
  scales: {
    ...commonOpts.scales,
    x: {
      ...commonOpts.scales.x,
      offset: true
    },
    y: {
      ...commonOpts.scales.y,
      grace: '14%'
    }
  }
}
    });
  updateStaticChartUI('elec', charts.elec);

    if (charts.gas) charts.gas.destroy();
    charts.gas = new Chart(document.getElementById('chart-gas'), {
      type: 'bar', data: { labels, datasets: [{ label: t('chart_gas'), data: data.map(d => d.gas), backgroundColor: gasColor, borderRadius: 5, barPercentage: 0.5 }] }, options: {
  ...commonOpts,
  scales: {
    ...commonOpts.scales,
    x: {
      ...commonOpts.scales.x,
      offset: true
    },
    y: {
      ...commonOpts.scales.y,
      grace: '14%'
    }
  }
}
    });
  updateStaticChartUI('gas', charts.gas);
  
  requestAnimationFrame(() => {
  document.querySelectorAll('.chart-scroll').forEach(scroll => {
    scroll.scrollLeft = scroll.scrollWidth - scroll.clientWidth;
    scroll.dispatchEvent(new Event('scroll'));
  });
});
  }
  $('#chart-year, #chart-property, #chart-room').on('change', renderCharts);
  document.addEventListener('rentup:themechange', () => { if (allBills.length) renderCharts(); });
  $('#btn-reset-charts').on('click', function() {
    $('#chart-year').val(''); $('#chart-property').val(''); $('#chart-room').val('');
    renderCharts();
  });
  

  function renderRecentBills(bills) {
    const body = $('#recent-body');
    const esc = Utils.escapeHtml;
    if (!bills.length) { body.html('<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted)">' + esc(t('dash_no_bills')) + '</td></tr>'); return; }
    body.html(bills.map(b => `<tr>
      <td data-label="${esc(t('th_tenant'))}" style="font-weight:600">${esc(b.tenant_name || '-')}</td>
      <td data-label="${esc(t('th_room'))}">${esc(b.room_name)}</td>
      <td data-label="${esc(t('th_property'))}">${esc(b.property_name)}</td>
      <td data-label="${esc(t('th_month'))}">${esc(Utils.formatMonth(b.month))}</td>
      <td data-label="${esc(t('th_total'))}" class="amt-cell">${esc(Utils.formatCurrency(b.total_amount))}</td>
      <td data-label="${esc(t('th_status'))}"><span class="badge ${Utils.getStatusClass(b.is_paid)}">${esc(Utils.getStatusLabel(b.is_paid))}</span></td>
    </tr>`).join(''));
  }

  let rSortCol = 'month', rSortDir = -1;
  $('#recent-table thead th[data-sort]').on('click', function () {
    const col = $(this).data('sort');
    if (rSortCol === col) rSortDir *= -1; else { rSortCol = col; rSortDir = -1; }
    if (dashData && dashData.recent_bills) {
      const sorted = [...dashData.recent_bills].sort((a, b) => {
        let va = a[rSortCol], vb = b[rSortCol];
        if (typeof va === 'string') { va = va.toLowerCase(); vb = (vb || '').toLowerCase(); }
        return va < vb ? -1 * rSortDir : va > vb ? 1 * rSortDir : 0;
      });
      renderRecentBills(sorted);
      $('#search-recent').trigger('input');
    }
  });

  $('#search-recent').on('input', function() {
    const q = $(this).val().toLowerCase();
    $('#recent-body tr').each(function() {
      $(this).toggle($(this).text().toLowerCase().includes(q));
    });
  });

  // ── Dashboard PDF — Apple Design Report (Hindi Devanagari + ₹ + Charts) ──
  $('#btn-dash-pdf').on('click', async function () {
    if (!dashData) return;
    Utils.showToast(t('loading') || 'Generating PDF...', 'info');
    try {
      const esc = Utils.escapeHtml;
      const monthLabel = Utils.formatMonthFull(dashData.current_month);
      const chartMeta = [
        { id: 'chart-revenue', title: t('dash_revenue_chart') },
        { id: 'chart-rent', title: t('chart_rent') },
        { id: 'chart-elec', title: t('chart_electricity') },
        { id: 'chart-gas', title: t('chart_gas') },
      ];

      window.__rentupPdfCapture = true;
      const chartCardsHtml = [];
      try {
        for (const item of chartMeta) {
          const canvas = document.getElementById(item.id);
          if (!canvas) continue;
          const chart = Chart.getChart(canvas);
          let prev = null;
          if (chart) {
            prev = {
              legend: chart.options.plugins.legend.display,
              yTicks: chart.options.scales.y.ticks.display,
              xColor: chart.options.scales.x.ticks.color,
              yColor: chart.options.scales.y.ticks.color,
              gridColor: chart.options.scales.y.grid.color,
            };
            chart.options.plugins.legend.display = true;
            chart.options.plugins.legend.labels = { ...(chart.options.plugins.legend.labels || {}), color: '#515154', font: { size: 10 } };
            chart.options.scales.y.ticks.display = true;
            chart.options.scales.y.ticks.color = '#6e6e73';
            chart.options.scales.x.ticks.color = '#515154';
            chart.options.scales.y.grid.color = 'rgba(0,0,0,0.06)';
            chart.update('none');
          }
          const imgData = canvas.toDataURL('image/png');
          if (chart && prev) {
            chart.options.plugins.legend.display = prev.legend;
            chart.options.scales.y.ticks.display = prev.yTicks;
            chart.options.scales.x.ticks.color = prev.xColor;
            chart.options.scales.y.ticks.color = prev.yColor;
            chart.options.scales.y.grid.color = prev.gridColor;
            chart.update('none');
          }
          chartCardsHtml.push(`
            <div class="pdf-chart-box pdf-avoid-break">
              <div class="pdf-chart-box-title">${esc(item.title)}</div>
              <img src="${imgData}" alt="${esc(item.title)}">
            </div>
          `);
        }
      } finally {
        window.__rentupPdfCapture = false;
      }

      const statusPillClass = (isPaid) => isPaid === 1 ? 'pdf-pill-success' : isPaid === 2 ? 'pdf-pill-warning' : 'pdf-pill-danger';
      const recentRows = (dashData.recent_bills || []).map(b => `
        <tr>
          <td style="font-weight:600">${esc(b.tenant_name || '-')}</td>
          <td>${esc(b.room_name)}</td>
          <td>${esc(b.property_name)}</td>
          <td>${esc(Utils.formatMonth(b.month))}</td>
          <td class="pdf-num pdf-accent-text">${esc(Utils.formatCurrency(b.total_amount))}</td>
          <td><span class="pdf-pill ${statusPillClass(b.is_paid)}">${esc(Utils.getStatusLabel(b.is_paid))}</span></td>
        </tr>
      `).join('');

      const html = `
        <div class="pdf-header">
          <div>
            ${Utils.pdfBrandRow()}
            <div class="pdf-doc-title">${esc(t('dash_title'))} — ${esc(monthLabel)}</div>
          </div>
          <div class="pdf-header-right">
            <span class="pdf-pill pdf-pill-accent">${esc(monthLabel)}</span>
            <div class="pdf-meta-date">${esc(t('pdf_generated'))}: ${esc(new Date().toLocaleDateString())}</div>
          </div>
        </div>

        <div class="pdf-info-grid pdf-avoid-break">
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('dash_properties'))}</div>
            <div class="pdf-card-value-lg">${esc(dashData.total_properties)}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('dash_rooms'))}</div>
            <div class="pdf-card-value-lg">${esc(dashData.total_rooms)}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('dash_monthly_revenue'))}</div>
            <div class="pdf-card-value-lg pdf-accent-text">${esc(Utils.formatCurrency(dashData.monthly_revenue))}</div>
          </div>
          <div class="pdf-card">
            <div class="pdf-card-label">${esc(t('dash_unpaid_bills'))}</div>
            <div class="pdf-card-value-lg">${esc(dashData.unpaid_count)}</div>
          </div>
        </div>

        <div class="pdf-section-title">${esc(t('dash_charts'))}</div>
        <div class="pdf-charts-grid">${chartCardsHtml.join('')}</div>

        ${recentRows ? `
          <div class="pdf-section-title pdf-avoid-break">${esc(t('dash_recent_bills'))}</div>
          <div class="pdf-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${esc(t('th_tenant'))}</th>
                  <th>${esc(t('th_room'))}</th>
                  <th>${esc(t('th_property'))}</th>
                  <th>${esc(t('th_month'))}</th>
                  <th style="text-align:right">${esc(t('th_total'))}</th>
                  <th>${esc(t('th_status'))}</th>
                </tr>
              </thead>
              <tbody>${recentRows}</tbody>
            </table>
          </div>
        ` : ''}
      `;

      await Utils.generateApplePDF(html, 'RentUp_Dashboard_' + (dashData.current_month || 'report') + '.pdf', false);
      Utils.showToast(t('bill_pdf_downloaded') || 'PDF downloaded!', 'success');
    } catch (e) {
      console.error('PDF error:', e);
      Utils.showToast('PDF failed: ' + e.message, 'error');
    }
  });

  //async function init() { await loadSettings(); await loadFilters(); await Promise.all([loadDashboard(), loadAllBills()]); }
  async function init() {
  await loadDashboard();
  Promise.all([loadSettings(), loadFilters(), loadAllBills()]);
}
init();
});
