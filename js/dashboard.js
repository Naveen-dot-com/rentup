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
      pRes.data.forEach(p => $('#chart-property').append(`<option value="${p.id}">${p.name}</option>`));
      rRes.data.forEach(r => $('#chart-room').append(`<option value="${r.id}">${r.name} (${r.property_name})</option>`));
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
    const textColor = document.documentElement.getAttribute('data-theme') === 'dark'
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
          ctx.fillText(label, element.x, element.y - 8);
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
  ctx.fillText(label, element.x, top - 6);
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
  ctx.fillText(label, element.x, stackTop - offset);
} else {
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, element.x, top - 4);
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
          <i style="background:${color}"></i>
          ${ds.label || ''}
        </span>
      `;
    }).join('');
  }

  if (axis && chart.scales.y) {
    axis.innerHTML = chart.scales.y.ticks.map(tick => {
      const y = chart.scales.y.getPixelForValue(tick.value);

      return `
        <span style="top:${y}px">
          ${tick.label}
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
    top: 10,
    bottom: 6
  }
},
  plugins: {
    legend: {
      display: false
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
      grace: '8%'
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
      grace: '8%'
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
    if (!bills.length) { body.html('<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted)">' + t('dash_no_bills') + '</td></tr>'); return; }
    body.html(bills.map(b => `<tr>
      <td data-label="${t('th_tenant')}" style="font-weight:600">${b.tenant_name || '-'}</td>
      <td data-label="${t('th_room')}">${b.room_name}</td>
      <td data-label="${t('th_property')}">${b.property_name}</td>
      <td data-label="${t('th_month')}">${Utils.formatMonth(b.month)}</td>
      <td data-label="${t('th_total')}" class="amt-cell">${Utils.formatCurrency(b.total_amount)}</td>
      <td data-label="${t('th_status')}"><span class="badge ${Utils.getStatusClass(b.is_paid)}">${Utils.getStatusLabel(b.is_paid)}</span></td>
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

  // ── Dashboard PDF — pure jsPDF programmatic (no html2canvas, no font rendering) ──
  $('#btn-dash-pdf').on('click', async function () {
    if (!dashData) return;
    Utils.showToast(t('loading') || 'Generating PDF...', 'info');
    try {
      const { jsPDF } = window.jspdf;
      const sym = Utils.pdfSym();
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const W = doc.internal.pageSize.getWidth();   // 595.28 pt
      const margin = 36;
      let y = margin;

      // ── Header ──
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(108, 92, 231);
      doc.text('RentUp', margin, y);
      y += 20;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(80, 80, 80);
      doc.text(t('dash_title') + ' \u2014 ' + Utils.formatMonthFull(dashData.current_month), margin, y);
      y += 18;

      // ── Divider ──
      doc.setDrawColor(220, 220, 220);
      doc.line(margin, y, W - margin, y);
      y += 14;

      // ── Stats rows ──
      const stats = [
        [t('dash_properties'), String(dashData.total_properties)],
        [t('dash_rooms'), String(dashData.total_rooms)],
        [t('dash_monthly_revenue'), sym + ' ' + Utils.pdfNum(dashData.monthly_revenue)],
        [t('dash_unpaid_bills'), String(dashData.unpaid_count)],
      ];
      stats.forEach(([label, val]) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(50, 50, 50);
        doc.text(label + ':', margin, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80, 80, 80);
        doc.text(val, margin + 160, y);
        y += 16;
        doc.setDrawColor(238, 238, 238);
        doc.line(margin, y - 4, W - margin, y - 4);
      });
      y += 10;

      // ── Chart images (captured from live canvas elements) ──
      // const chartIds = ['chart-revenue', 'chart-rent', 'chart-elec', 'chart-gas'];
      // const chartW = (W - margin * 2 - 10) / 2;  // two per row
      // const chartH = chartW * 0.55;
      // let cx = margin;
      // for (let i = 0; i < chartIds.length; i++) {
      //   const canvas = document.getElementById(chartIds[i]);
      //   if (canvas) {
      //     if (y + chartH > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin; }
      //     const imgData = canvas.toDataURL('image/png');
      //     doc.addImage(imgData, 'PNG', cx, y, chartW, chartH);
      //     if (i % 2 === 0) { cx = margin + chartW + 10; }
      //     else { cx = margin; y += chartH + 10; }
      //   }
      // }

      const chartIds = ['chart-revenue', 'chart-rent', 'chart-elec', 'chart-gas'];
const chartW = (W - margin * 2 - 10) / 2;
const chartH = chartW * 0.55;
let cx = margin;

for (let i = 0; i < chartIds.length; i++) {
  const canvas = document.getElementById(chartIds[i]);

  if (canvas) {
    if (y + chartH > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }

    const chart = Chart.getChart(canvas);

    // Temporarily show native legend + Y-axis for PDF
    if (chart) {
      chart.options.plugins.legend.display = true;
      chart.options.scales.y.ticks.display = true;
      chart.update('none');
    }

    const imgData = canvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', cx, y, chartW, chartH);

    // Restore screen version
    if (chart) {
      chart.options.plugins.legend.display = false;
      chart.options.scales.y.ticks.display = false;
      chart.update('none');
    }

    if (i % 2 === 0) {
      cx = margin + chartW + 10;
    } else {
      cx = margin;
      y += chartH + 10;
    }
  }
}
      if (cx !== margin) y += chartH + 10; // flush last row if odd count
      y += 8;

      // ── Recent Bills table ──
      if (dashData.recent_bills && dashData.recent_bills.length) {
        if (y + 40 > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin; }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(50, 50, 50);
        doc.text(t('dash_recent_bills'), margin, y);
        y += 10;

        doc.autoTable({
          startY: y,
          margin: { left: margin, right: margin },
          head: [[t('th_tenant'), t('th_room'), t('th_property'), t('th_month'), t('th_total'), t('th_status')]],
          body: (dashData.recent_bills || []).map(b => [
            b.tenant_name || '-',
            b.room_name,
            b.property_name,
            Utils.formatMonth(b.month),
            sym + ' ' + Utils.pdfNum(b.total_amount),
            Utils.getStatusLabel(b.is_paid),
          ]),
          headStyles: { fillColor: [108, 92, 231], textColor: 255, fontStyle: 'bold', fontSize: 9 },
          bodyStyles: { fontSize: 9, textColor: [50, 50, 50] },
          alternateRowStyles: { fillColor: [248, 247, 255] },
          styles: { cellPadding: 5, font: 'helvetica', overflow: 'linebreak' },
        });
      }

      doc.save('RentUp_Dashboard_' + (dashData.current_month || 'report') + '.pdf');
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
