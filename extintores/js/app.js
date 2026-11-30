'use strict';

const ANOMALIAS = [
  'Mal ubicado',
  'Acceso obstruido',
  'Zona y/o Extintor no numerados',
  'Pictograma de clase de fuego (NTP 350.021) carece / ilegible',
  'Pictograma de forma de uso: Carece / ilegible',
  'Etiqueta de recarga: Carece / ilegible',
  'Tipo de recarga / N° parte / concentración del agente ignífugo: NO IDENTIFICA',
  'Colgador: Ausente / inadecuado',
  'Sin pasador y/o precinto de seguridad',
  'Manómetro con presión inadecuada / dañado',
  'Manija de acarreo y/o palanca de activación de cabezal / pistola: Dañada / ausente',
  'Manguera dañada / ausente',
  'Tobera, pitón o pistola: Dañada / Ausente',
  'Abrazadera o sujetador de manguera: Inadecuado / dañada / ausente',
  'Cilindro / botella / cartucho impulsador en mal estado',
  'Pintura deteriorada en: Cilindro / botella / cartucho / impulsor',
  'Otros (indicar)'
];

const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const $ = (id) => document.getElementById(id);
const catalog = Array.isArray(window.EXTINTORES) ? window.EXTINTORES : [];
const TOTAL = catalog.length || 46;
const registry = [];
let estado = 'OPERATIVO';
let anomValues = {};
let calCursor = new Date();
let tempDate = '';
let tempHour = 8;
let tempMin = 30;
let pdfBlobUrl = null;
let pdfFilename = 'inspeccion-extintores.pdf';
let pdfZoom = 1;

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function refreshIcons() {
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatFecha(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function toUpperSafe(v) {
  return String(v || '').toUpperCase();
}

function closeExtMenu() {
  $('extSelectWrap').classList.remove('open');
  $('extSelectBtn').setAttribute('aria-expanded', 'false');
  $('extSelectMenu').hidden = true;
}

function fillSelect() {
  const done = new Set(registry.map((r) => r.n));
  $('extSelectMenu').innerHTML = catalog.map((ex) => {
    const isDone = done.has(ex.n);
    return `
    <button type="button" class="cselect-option${isDone ? ' done' : ''}" role="option" data-value="${ex.n}" ${isDone ? 'disabled' : ''}>
      <span class="num">${ex.n}</span>
      <span>${toUpperSafe(ex.area)}</span>
      ${isDone ? '<span class="opt-done">✓</span>' : ''}
    </button>`;
  }).join('');
}

function updateProgress() {
  const done = registry.length;
  const pct = TOTAL ? Math.min(100, (done / TOTAL) * 100) : 0;
  $('progressDone').textContent = String(done);
  $('progressTotal').textContent = String(TOTAL);
  $('regCount').textContent = `${done} / ${TOTAL}`;
  $('progressCaption').textContent = `${done} de ${TOTAL} extintores inspeccionados`;
  $('progressBar').style.width = `${pct}%`;
  const arc = $('progressArc');
  const r = 18;
  const c = 2 * Math.PI * r;
  arc.style.strokeDasharray = String(c);
  arc.style.strokeDashoffset = String(c - (pct / 100) * c);
  $('progressRing').classList.toggle('complete', done >= TOTAL && TOTAL > 0);
}

function selectExt(n) {
  const ex = catalog.find((x) => x.n === Number(n));
  $('extSelect').value = ex ? String(ex.n) : '';
  $('extSelectLabel').textContent = ex ? `Nº ${ex.n} · ${toUpperSafe(ex.area)}` : 'Seleccionar extintor…';
  closeExtMenu();
  onExtChange();
  [...$('extSelectMenu').querySelectorAll('.cselect-option')].forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === String(n));
  });
}

function resetAnoms(defaultNAForCO2 = false, tipo = '') {
  anomValues = {};
  ANOMALIAS.forEach((_, i) => {
    const n = i + 1;
    anomValues[n] = (defaultNAForCO2 && tipo === 'CO2' && n === 10) ? 'N/A' : 'No';
  });
  renderAnoms();
}

function renderAnoms() {
  $('anomList').innerHTML = ANOMALIAS.map((text, i) => {
    const n = i + 1;
    const v = anomValues[n] || 'No';
    return `
      <div class="anom-item" data-n="${n}">
        <div class="anom-head">
          <div class="anom-num">${n}</div>
          <div class="anom-text">${text}</div>
        </div>
        <div class="choice">
          <button type="button" data-v="Sí" class="${v === 'Sí' ? 'on-si' : ''}">Sí</button>
          <button type="button" data-v="No" class="${v === 'No' ? 'on-no' : ''}">No</button>
          <button type="button" data-v="N/A" class="${v === 'N/A' ? 'on-na' : ''}">N/A</button>
        </div>
      </div>`;
  }).join('');
}

function onExtChange() {
  const n = Number($('extSelect').value);
  const ex = catalog.find((x) => x.n === n);
  if (!ex) {
    $('extFields').hidden = true;
    $('anomSection').hidden = true;
    return;
  }
  $('fCodigo').textContent = toUpperSafe(ex.codigo);
  $('fTipo').textContent = toUpperSafe(ex.tipo);
  $('fCapacidad').textContent = toUpperSafe(ex.capacidad);
  $('fArea').textContent = toUpperSafe(ex.area);
  $('fUbicacion').textContent = toUpperSafe(ex.ubicacion);
  $('fPrueba').textContent = toUpperSafe(ex.prueba);
  $('fVence').textContent = toUpperSafe(ex.vencimiento);
  $('observaciones').value = ex.obsDefault && !/^_+/.test(ex.obsDefault) ? toUpperSafe(ex.obsDefault) : '';
  $('extFields').hidden = false;
  $('anomSection').hidden = false;
  resetAnoms(true, ex.tipo);
}

function renderRegistry() {
  updateProgress();
  fillSelect();
  $('pdfBtn').disabled = registry.length === 0;
  if (!registry.length) {
    $('regList').innerHTML = '<li class="empty">Aún no hay extintores agregados</li>';
    return;
  }
  $('regList').innerHTML = registry.map((row, idx) => `
    <li>
      <div>
        <b>Nº ${row.n}</b> · ${toUpperSafe(row.codigo)}<br>
        <small>${toUpperSafe(row.area)}</small>
      </div>
      <div class="meta">
        <div>${row.estado}</div>
        <button type="button" class="rm" data-i="${idx}">Quitar</button>
      </div>
    </li>
  `).join('');
}

function addCurrent() {
  const n = Number($('extSelect').value);
  const ex = catalog.find((x) => x.n === n);
  if (!ex) return toast('Selecciona un extintor');
  if (!$('responsable').value.trim()) return toast('Completa el responsable');
  if (!$('cargo').value.trim()) return toast('Completa el cargo');
  if (registry.some((r) => r.n === ex.n)) return toast('Ese extintor ya está en el registro');

  registry.push({
    ...ex,
    anomalias: { ...anomValues },
    estado,
    observaciones: $('observaciones').value.trim().toUpperCase()
  });
  renderRegistry();
  toast(`Extintor Nº ${ex.n} agregado`);
  selectExt('');
  $('pdfBtn').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function metaInspeccion() {
  return {
    responsable: $('responsable').value.trim().toUpperCase(),
    cargo: $('cargo').value.trim().toUpperCase(),
    fecha: formatFecha($('fecha').value),
    hora: $('hora').value,
    firma: ($('firma').value.trim() || $('responsable').value.trim()).toUpperCase()
  };
}

/* —— Calendario —— */
function renderCalendar() {
  const y = calCursor.getFullYear();
  const m = calCursor.getMonth();
  $('calTitle').textContent = `${MONTHS[m]} ${y}`;
  const first = new Date(y, m, 1);
  let start = (first.getDay() + 6) % 7; // lunes = 0
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();
  const today = todayISO();
  const cells = [];

  for (let i = 0; i < start; i++) {
    const d = prevDays - start + 1 + i;
    cells.push(`<button type="button" class="cal-day mute" disabled>${d}</button>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cls = [
      'cal-day',
      iso === today ? 'today' : '',
      iso === tempDate ? 'on' : ''
    ].filter(Boolean).join(' ');
    cells.push(`<button type="button" class="${cls}" data-iso="${iso}">${d}</button>`);
  }
  $('calGrid').innerHTML = cells.join('');
}

function openModal(id) {
  $(id).hidden = false;
}
function closeModal(id) {
  $(id).hidden = true;
}

function renderTimeCols() {
  $('hourList').innerHTML = Array.from({ length: 24 }, (_, h) => {
    const v = String(h).padStart(2, '0');
    return `<button type="button" class="time-item ${h === tempHour ? 'on' : ''}" data-h="${h}">${v}</button>`;
  }).join('');
  $('minList').innerHTML = Array.from({ length: 12 }, (_, i) => {
    const m = i * 5;
    const v = String(m).padStart(2, '0');
    return `<button type="button" class="time-item ${m === tempMin ? 'on' : ''}" data-m="${m}">${v}</button>`;
  }).join('');
  $('horaPreview').textContent = `${String(tempHour).padStart(2, '0')}:${String(tempMin).padStart(2, '0')}`;
  const onH = $('hourList').querySelector('.on');
  const onM = $('minList').querySelector('.on');
  if (onH) onH.scrollIntoView({ block: 'center' });
  if (onM) onM.scrollIntoView({ block: 'center' });
}

/* Events */
$('extSelectBtn').addEventListener('click', () => {
  const open = $('extSelectWrap').classList.toggle('open');
  $('extSelectMenu').hidden = !open;
  $('extSelectBtn').setAttribute('aria-expanded', String(open));
});
$('extSelectMenu').addEventListener('click', (e) => {
  const opt = e.target.closest('.cselect-option');
  if (!opt) return;
  selectExt(opt.dataset.value);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#extSelectWrap')) closeExtMenu();
});

$('anomList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-v]');
  const item = e.target.closest('.anom-item');
  if (!btn || !item) return;
  anomValues[Number(item.dataset.n)] = btn.dataset.v;
  renderAnoms();
});

$('estadoSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  estado = btn.dataset.v;
  [...$('estadoSeg').children].forEach((b) => b.classList.toggle('on', b === btn));
});

$('addBtn').addEventListener('click', addCurrent);
$('regList').addEventListener('click', (e) => {
  const btn = e.target.closest('button.rm');
  if (!btn) return;
  registry.splice(Number(btn.dataset.i), 1);
  renderRegistry();
});

$('fechaBtn').addEventListener('click', () => {
  tempDate = $('fecha').value || todayISO();
  const [yy, mm] = tempDate.split('-').map(Number);
  calCursor = new Date(yy, mm - 1, 1);
  renderCalendar();
  openModal('fechaModal');
});
$('calPrev').addEventListener('click', () => {
  calCursor.setMonth(calCursor.getMonth() - 1);
  renderCalendar();
});
$('calNext').addEventListener('click', () => {
  calCursor.setMonth(calCursor.getMonth() + 1);
  renderCalendar();
});
$('calGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('.cal-day[data-iso]');
  if (!btn) return;
  tempDate = btn.dataset.iso;
  renderCalendar();
});
$('fechaOk').addEventListener('click', () => {
  if (!tempDate) return toast('Elige una fecha');
  $('fecha').value = tempDate;
  $('fechaLabel').textContent = formatFecha(tempDate);
  closeModal('fechaModal');
});

$('horaBtn').addEventListener('click', () => {
  const cur = $('hora').value || nowTime();
  const [h, m] = cur.split(':').map(Number);
  tempHour = h;
  tempMin = Math.round(m / 5) * 5 % 60;
  renderTimeCols();
  openModal('horaModal');
});
$('hourList').addEventListener('click', (e) => {
  const btn = e.target.closest('.time-item');
  if (!btn) return;
  tempHour = Number(btn.dataset.h);
  renderTimeCols();
});
$('minList').addEventListener('click', (e) => {
  const btn = e.target.closest('.time-item');
  if (!btn) return;
  tempMin = Number(btn.dataset.m);
  renderTimeCols();
});
$('horaOk').addEventListener('click', () => {
  const v = `${String(tempHour).padStart(2, '0')}:${String(tempMin).padStart(2, '0')}`;
  $('hora').value = v;
  $('horaLabel').textContent = v;
  closeModal('horaModal');
});

document.querySelectorAll('[data-close]').forEach((el) => {
  el.addEventListener('click', () => closeModal(el.getAttribute('data-close')));
});

function applyPdfZoom() {
  const stage = $('pdfStage');
  const baseW = Math.max(920, ($('pdfViewport').clientWidth || 920) - 24);
  const w = baseW * pdfZoom;
  stage.style.width = `${w}px`;
  stage.style.minWidth = `${w}px`;
  $('pdfZoomLabel').textContent = `${Math.round(pdfZoom * 100)}%`;
}

function openPdfPreview(blob, filename) {
  if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
  pdfBlobUrl = URL.createObjectURL(blob);
  pdfFilename = filename;
  pdfZoom = 1;
  $('pdfFrame').src = pdfBlobUrl;
  openModal('pdfModal');
  requestAnimationFrame(() => {
    applyPdfZoom();
    $('pdfViewport').scrollLeft = 0;
    $('pdfViewport').scrollTop = 0;
  });
}

$('pdfZoomIn').addEventListener('click', () => {
  pdfZoom = Math.min(2.5, Math.round((pdfZoom + 0.25) * 100) / 100);
  applyPdfZoom();
});
$('pdfZoomOut').addEventListener('click', () => {
  pdfZoom = Math.max(0.5, Math.round((pdfZoom - 0.25) * 100) / 100);
  applyPdfZoom();
});
$('pdfDownload').addEventListener('click', () => {
  if (!pdfBlobUrl) return;
  const a = document.createElement('a');
  a.href = pdfBlobUrl;
  a.download = pdfFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('PDF descargado');
});
$('pdfOpenTab').addEventListener('click', () => {
  if (!pdfBlobUrl) return;
  window.open(pdfBlobUrl, '_blank');
});

$('pdfBtn').addEventListener('click', async () => {
  if (!registry.length) return toast('Agrega al menos un extintor');
  const meta = metaInspeccion();
  if (!meta.responsable || !meta.cargo) return toast('Completa responsable y cargo');
  if (!meta.fecha || !meta.hora) return toast('Completa fecha y hora');
  if (!window.jspdf?.jsPDF) return toast('Espera un momento e intenta de nuevo');
  try {
    $('pdfBtn').disabled = true;
    $('pdfBtn').textContent = 'Generando…';
    const result = await window.generateInspectionPDF({ meta, rows: registry, anomalias: ANOMALIAS });
    openPdfPreview(result.blob, result.filename);
    toast('PDF listo');
  } catch (err) {
    console.error(err);
    toast('No se pudo generar el PDF');
  } finally {
    $('pdfBtn').disabled = registry.length === 0;
    $('pdfBtn').textContent = 'Generar PDF';
  }
});

/* Boot */
$('fecha').value = todayISO();
$('hora').value = nowTime();
$('fechaLabel').textContent = formatFecha(todayISO());
$('horaLabel').textContent = nowTime();
renderRegistry();

function enterApp() {
  const splash = $('splash');
  if (!splash || splash.classList.contains('hide')) return;
  splash.classList.add('hide');
  $('app').hidden = false;
  window.scrollTo(0, 0);
  refreshIcons();
  setTimeout(() => splash.classList.add('gone'), 450);
}

$('startBtn').addEventListener('click', enterApp);

function appInstallUrl() {
  return new URL('./', location.href).href;
}

function renderInstallQr() {
  const url = appInstallUrl();
  $('splashQrUrl').textContent = url;
  $('qrOpenInstall').href = new URL('instalar.html', location.href).href;
  if (!window.QRCode) return;
  QRCode.toCanvas($('splashQr'), url, {
    width: 280,
    margin: 1,
    color: { dark: '#14301c', light: '#ffffff' },
    errorCorrectionLevel: 'H'
  });
}

$('qrInstallBtn').addEventListener('click', () => {
  renderInstallQr();
  openModal('qrModal');
});

$('qrDownloadBtn').addEventListener('click', async () => {
  if (!window.QRCode) return toast('Espera un momento…');
  const dataUrl = await QRCode.toDataURL(appInstallUrl(), {
    width: 1024,
    margin: 2,
    color: { dark: '#14301c', light: '#ffffff' },
    errorCorrectionLevel: 'H'
  });
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = 'QBerries-Extintores-QR-Instalar.png';
  a.click();
  toast('QR descargado');
});

refreshIcons();

window.addEventListener('load', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
