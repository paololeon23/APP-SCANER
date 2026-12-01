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
const MONTH_MAP = {
  ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5,
  jul: 6, ago: 7, set: 8, sep: 8, oct: 9, nov: 10, dic: 11
};

const $ = (id) => document.getElementById(id);
let catalog = Array.isArray(window.EXTINTORES) ? window.EXTINTORES.slice() : [];
let TOTAL = catalog.length || 46;
let localDataVersion = String(window.EXTINTORES_VERSION || localStorage.getItem('qb_ext_data_version') || '0');
let cloudDataVersion = null;
let cloudHasUpdate = false;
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
let fabOpen = false;
let updateBusy = false;
let deferredInstallPrompt = null;

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

/** Notificación local PWA (Web Notifications + Service Worker). Sin Firebase. */
async function notifyUser(title, body) {
  toast(body);
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    const payload = { type: 'NOTIFY', title, body, icon: './assets/logo-qberries.png' };
    if (reg.active) reg.active.postMessage(payload);
    else if (reg.waiting) reg.waiting.postMessage(payload);
  } catch (err) {
    console.warn('notifyUser', err);
  }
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

/** Parsea fechas tipo Jun-29 / SET-27 → Date (día 1 del mes). */
function parseMonthYear(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^([A-Za-záéíóúÁÉÍÓÚ]+)\s*[-/]\s*(\d{2}|\d{4})$/);
  if (!m) return null;
  const key = m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3).toLowerCase();
  const month = MONTH_MAP[key];
  if (month == null) return null;
  let year = Number(m[2]);
  if (year < 100) year += 2000;
  return new Date(year, month, 1);
}

function daysUntil(date) {
  if (!date) return null;
  const now = new Date();
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((b - a) / 86400000);
}

function dateStatusLabel(raw) {
  const d = parseMonthYear(raw);
  if (!d) return { label: toUpperSafe(raw), kind: 'ok' };
  const days = daysUntil(d);
  if (days < 0) return { label: toUpperSafe(raw), kind: 'vencido', days };
  if (days <= 90) return { label: toUpperSafe(raw), kind: 'proximo', days };
  return { label: toUpperSafe(raw), kind: 'ok', days };
}

async function alertExtDates(ex) {
  const hidro = dateStatusLabel(ex.prueba);
  const vence = dateStatusLabel(ex.vencimiento);
  const parts = [
    `Extintor Nº ${ex.n}`,
    `Prueba hidrostática: ${hidro.label}`,
    `Vencimiento: ${vence.label}`
  ];
  if (hidro.kind === 'vencido') parts.push('⚠ Prueba hidrostática vencida');
  else if (hidro.kind === 'proximo') parts.push(`⚠ Prueba hidrostática en ${hidro.days} días`);
  if (vence.kind === 'vencido') parts.push('⚠ Vencimiento vencido');
  else if (vence.kind === 'proximo') parts.push(`⚠ Vence en ${vence.days} días`);

  const urgent = hidro.kind !== 'ok' || vence.kind !== 'ok';
  await notifyUser(
    urgent ? 'QBerries · Fechas críticas' : 'QBerries · Fechas del extintor',
    parts.join(' · ')
  );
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

  const hidro = dateStatusLabel(ex.prueba);
  const vence = dateStatusLabel(ex.vencimiento);
  $('fPrueba').closest('.chip')?.classList.toggle('chip-alert', hidro.kind !== 'ok');
  $('fVence').closest('.chip')?.classList.toggle('chip-alert', vence.kind !== 'ok');

  $('observaciones').value = ex.obsDefault && !/^_+/.test(ex.obsDefault) ? toUpperSafe(ex.obsDefault) : '';
  $('extFields').hidden = false;
  $('anomSection').hidden = false;
  resetAnoms(true, ex.tipo);
  alertExtDates(ex);
}

function renderRegistry() {
  updateProgress();
  fillSelect();
  $('pdfBtn').disabled = registry.length === 0;
  if (!registry.length) {
    $('regList').innerHTML = '<li class="empty">Aún no hay extintores agregados</li>';
    return;
  }
  // Orden de análisis: 1º, 2º, 3º… (aunque el extintor sea el Nº 15)
  $('regList').innerHTML = registry.map((row, idx) => `
    <li>
      <div>
        <b>${idx + 1}º · Ext. Nº ${row.n}</b> · ${toUpperSafe(row.codigo)}<br>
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

  const orden = registry.length + 1;
  registry.push({
    ...ex,
    orden,
    anomalias: { ...anomValues },
    estado,
    observaciones: $('observaciones').value.trim().toUpperCase()
  });
  renderRegistry();
  notifyUser('QBerries · Registro', `${orden}º en el orden · Extintor Nº ${ex.n} agregado`);
  selectExt('');
  $('pdfBtn').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function metaInspeccion() {
  const responsable = $('responsable').value.trim().toUpperCase();
  const trab = ($('trabajadores').value.trim() || '800').replace(/[^\d]/g, '') || '800';
  return {
    responsable,
    cargo: $('cargo').value.trim().toUpperCase(),
    fecha: formatFecha($('fecha').value),
    hora: $('hora').value,
    firma: '', // firma queda vacía en el PDF
    trabajadores: `>=${trab}`
  };
}

function renderCalendar() {
  const y = calCursor.getFullYear();
  const m = calCursor.getMonth();
  $('calTitle').textContent = `${MONTHS[m]} ${y}`;
  const first = new Date(y, m, 1);
  const start = (first.getDay() + 6) % 7;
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

function renderTimeDigits() {
  tempHour = ((tempHour % 24) + 24) % 24;
  tempMin = ((tempMin % 60) + 60) % 60;
  // minutos en pasos de 5
  tempMin = Math.round(tempMin / 5) * 5 % 60;
  $('hourDigit').textContent = String(tempHour).padStart(2, '0');
  $('minDigit').textContent = String(tempMin).padStart(2, '0');
}

function enforceMobileOnly() {
  const wide = window.matchMedia('(min-width: 700px)').matches;
  const gate = $('desktopGate');
  const splash = $('splash');
  const app = $('app');
  if (wide) {
    gate.hidden = false;
    splash.hidden = true;
    app.hidden = true;
  } else {
    gate.hidden = true;
    if (!splash.classList.contains('gone') && !splash.classList.contains('hide')) {
      splash.hidden = false;
    }
  }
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
  registry.forEach((r, i) => { r.orden = i + 1; });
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
  renderTimeDigits();
  openModal('horaModal');
});
$('hourUp').addEventListener('click', () => { tempHour += 1; renderTimeDigits(); });
$('hourDown').addEventListener('click', () => { tempHour -= 1; renderTimeDigits(); });
$('minUp').addEventListener('click', () => { tempMin += 5; renderTimeDigits(); });
$('minDown').addEventListener('click', () => { tempMin -= 5; renderTimeDigits(); });
$('horaNow').addEventListener('click', () => {
  const [h, m] = nowTime().split(':').map(Number);
  tempHour = h;
  tempMin = Math.round(m / 5) * 5 % 60;
  renderTimeDigits();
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

let pdfDocProxy = null;
let pdfFitW = 360;
let pdfZoomTimer = null;

function applyPdfZoomLabel() {
  $('pdfZoomLabel').textContent = `${Math.round(pdfZoom * 100)}%`;
}

/** Redibuja nítido al zoom (no estira un canvas borroso). */
async function redrawPdfPages() {
  if (!pdfDocProxy) return;
  const stage = $('pdfStage');
  applyPdfZoomLabel();
  const displayW = Math.round(pdfFitW * pdfZoom);
  // Pixel ratio para que al acercar se lea el texto
  const pixelScale = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1) * Math.min(2, pdfZoom));

  stage.innerHTML = '';
  for (let p = 1; p <= pdfDocProxy.numPages; p++) {
    const page = await pdfDocProxy.getPage(p);
    const unscaled = page.getViewport({ scale: 1 });
    const cssScale = displayW / unscaled.width;
    const viewport = page.getViewport({ scale: cssScale * pixelScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.className = 'pdf-page-canvas';
    canvas.style.width = `${displayW}px`;
    canvas.style.height = 'auto';
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;
    stage.appendChild(canvas);
  }
}

function schedulePdfRedraw() {
  applyPdfZoomLabel();
  clearTimeout(pdfZoomTimer);
  pdfZoomTimer = setTimeout(() => {
    redrawPdfPages().catch((err) => console.error(err));
  }, 120);
}

async function renderPdfToCanvases(blob) {
  const stage = $('pdfStage');
  stage.innerHTML = '<p class="pdf-loading">Dibujando PDF…</p>';

  if (!window.pdfjsLib) {
    stage.innerHTML = '<p class="pdf-loading">No se pudo cargar el visor. Usa Descargar.</p>';
    return;
  }

  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  const data = await blob.arrayBuffer();
  pdfDocProxy = await window.pdfjsLib.getDocument({ data }).promise;
  pdfFitW = Math.max(320, ($('pdfViewport').clientWidth || 360) - 24);
  pdfZoom = 1;
  await redrawPdfPages();
}

async function openPdfPreview(blob, filename) {
  if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
  pdfBlobUrl = URL.createObjectURL(blob);
  pdfFilename = filename;
  pdfZoom = 1;
  openModal('pdfModal');
  $('pdfViewport').scrollTop = 0;
  $('pdfViewport').scrollLeft = 0;
  try {
    await renderPdfToCanvases(blob);
  } catch (err) {
    console.error(err);
    $('pdfStage').innerHTML = '<p class="pdf-loading">Error al dibujar. Usa Descargar u Abrir.</p>';
  }
}

$('pdfZoomIn').addEventListener('click', () => {
  pdfZoom = Math.min(5, Math.round((pdfZoom + 0.25) * 100) / 100);
  schedulePdfRedraw();
});
$('pdfZoomOut').addEventListener('click', () => {
  pdfZoom = Math.max(0.5, Math.round((pdfZoom - 0.25) * 100) / 100);
  schedulePdfRedraw();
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

$('pdfWhatsApp').addEventListener('click', async () => {
  if (!pdfBlobUrl) return toast('Genera el PDF primero');
  try {
    const res = await fetch(pdfBlobUrl);
    const blob = await res.blob();
    const file = new File([blob], pdfFilename || 'inspeccion-extintores.pdf', { type: 'application/pdf' });
    const shareData = {
      files: [file],
      title: 'Inspección de Extintores QBerries',
      text: 'Registro de inspección de extintores QB-GH-FOR-013'
    };
    if (navigator.canShare && navigator.canShare(shareData)) {
      await navigator.share(shareData);
      toast('Listo para WhatsApp');
      return;
    }
    if (navigator.share) {
      await navigator.share({
        title: shareData.title,
        text: shareData.text
      });
      toast('Comparte el PDF descargado en WhatsApp');
      return;
    }
    // Fallback: descarga + abre WhatsApp
    const a = document.createElement('a');
    a.href = pdfBlobUrl;
    a.download = pdfFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.open('https://wa.me/?text=' + encodeURIComponent('Registro de inspección de extintores QBerries (PDF adjunto)'), '_blank');
    toast('PDF descargado · ábrelo en WhatsApp');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    console.error(err);
    toast('No se pudo compartir');
  }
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
    // PDF: posiciones fijas 1–46 (el Nº 9 llena la fila 9, no el orden de revisión)
    const result = await window.generateInspectionPDF({ meta, rows: registry, anomalias: ANOMALIAS });
    openPdfPreview(result.blob, result.filename);
    await notifyUser('QBerries · PDF listo', 'Registro de inspección generado');
  } catch (err) {
    console.error(err);
    toast('No se pudo generar el PDF');
  } finally {
    $('pdfBtn').disabled = registry.length === 0;
    $('pdfBtn').textContent = 'Generar PDF';
  }
});

function setFabStatus(text) {
  const el = $('fabStatus');
  if (el) el.textContent = text;
}

function setFabUpdateUi() {
  const btn = $('fabUpdateBtn');
  const sub = $('fabUpdateSub');
  const dot = $('fabDot');
  if (!btn || !sub || !dot) return;
  btn.classList.toggle('has-update', cloudHasUpdate);
  if (updateBusy) {
    sub.textContent = 'Comprobando / actualizando…';
  } else if (cloudHasUpdate) {
    sub.textContent = `Hay cambios en la nube (v${cloudDataVersion})`;
  } else if (cloudDataVersion) {
    sub.textContent = `Al día · v${localDataVersion}`;
  } else {
    sub.textContent = 'Buscar cambios en la nube';
  }
  dot.hidden = !cloudHasUpdate;
}

function closeFab() {
  fabOpen = false;
  const menu = $('fabMenu');
  const btn = $('fab-options-btn');
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function toggleFab() {
  fabOpen = !fabOpen;
  const menu = $('fabMenu');
  const btn = $('fab-options-btn');
  if (menu) menu.hidden = !fabOpen;
  if (btn) btn.setAttribute('aria-expanded', String(fabOpen));
  if (fabOpen) checkCloudVersion({ silent: true });
}

function applyCatalog(list, version) {
  if (!Array.isArray(list) || !list.length) throw new Error('Catálogo vacío');
  catalog = list.slice();
  TOTAL = catalog.length || 46;
  window.EXTINTORES = catalog;
  if (version) {
    localDataVersion = String(version);
    window.EXTINTORES_VERSION = localDataVersion;
    localStorage.setItem('qb_ext_data_version', localDataVersion);
  }
  fillSelect();
  updateProgress();
  const selected = Number($('extSelect')?.value || 0);
  if (selected) {
    const still = catalog.some((x) => x.n === selected);
    if (still) selectExt(selected);
    else {
      $('extSelect').value = '';
      $('extSelectLabel').textContent = 'Seleccionar extintor…';
      $('extFields').hidden = true;
      $('anomSection').hidden = true;
    }
  }
}

async function fetchCloudVersion() {
  const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('No se pudo leer version.json');
  const data = await res.json();
  return {
    version: String(data.version || ''),
    updatedAt: data.updatedAt || '',
    label: data.label || 'Catálogo'
  };
}

async function fetchCloudCatalogText() {
  const res = await fetch(`./js/data-extintores.js?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('No se pudo descargar el catálogo');
  return res.text();
}

function parseCatalogScript(text) {
  const sandbox = { EXTINTORES: null, EXTINTORES_VERSION: null };
  const runner = new Function(
    'window',
    `${text}\n; return { list: window.EXTINTORES, version: window.EXTINTORES_VERSION };`
  );
  const out = runner(sandbox);
  if (!Array.isArray(out.list) || !out.list.length) throw new Error('Catálogo inválido');
  return {
    list: out.list,
    version: String(out.version || '')
  };
}

async function checkCloudVersion({ silent = false } = {}) {
  try {
    if (!silent) setFabStatus('Revisando nube…');
    const remote = await fetchCloudVersion();
    cloudDataVersion = remote.version || null;
    cloudHasUpdate = Boolean(cloudDataVersion && cloudDataVersion !== localDataVersion);
    setFabUpdateUi();
    if (cloudHasUpdate) {
      setFabStatus(`Actualización disponible · ${remote.updatedAt ? new Date(remote.updatedAt).toLocaleString('es-PE') : remote.version}`);
      if (!silent) toast('Hay información nueva en la nube');
    } else {
      setFabStatus(`Sin cambios · v${localDataVersion}`);
      if (!silent) toast('Todo al día');
    }
    return cloudHasUpdate;
  } catch (err) {
    console.warn('checkCloudVersion', err);
    setFabStatus('Sin conexión o nube no disponible');
    if (!silent) toast('No se pudo revisar la nube');
    return false;
  }
}

async function updateFromCloud() {
  if (updateBusy) return;
  updateBusy = true;
  const btn = $('fabUpdateBtn');
  if (btn) btn.classList.add('is-busy');
  setFabUpdateUi();
  setFabStatus('Descargando información…');
  try {
    const remote = await fetchCloudVersion();
    const text = await fetchCloudCatalogText();
    const parsed = parseCatalogScript(text);
    const nextVersion = parsed.version || remote.version || String(Date.now());
    const changed = nextVersion !== localDataVersion;
    applyCatalog(parsed.list, nextVersion);
    cloudDataVersion = nextVersion;
    cloudHasUpdate = false;
    localStorage.setItem('qb_ext_last_sync', new Date().toISOString());

    // Actualiza SW / caché de la app si hay versión nueva
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        try { await reg.update(); } catch (_) { /* */ }
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }

    setFabUpdateUi();
    setFabStatus(changed
      ? `Actualizado · v${localDataVersion}`
      : `Ya estaba al día · v${localDataVersion}`);
    toast(changed ? 'Información actualizada desde la nube' : 'Sin cambios nuevos');
    if (changed) {
      await notifyUser('QBerries · Catálogo', 'Información de extintores actualizada');
    }
    closeFab();
  } catch (err) {
    console.error(err);
    setFabStatus('Error al actualizar. Revisa tu conexión.');
    toast('No se pudo actualizar la información');
  } finally {
    updateBusy = false;
    if (btn) btn.classList.remove('is-busy');
    setFabUpdateUi();
  }
}

function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || document.referrer.includes('android-app://');
}

function refreshInstallUi() {
  const splashBtn = $('installBtnSplash');
  const fabBtn = $('fabInstallBtn');
  const fabSub = $('fabInstallSub');
  const hint = $('installHint');
  const installed = isStandaloneApp();

  if (installed) {
    if (splashBtn) splashBtn.hidden = true;
    if (fabBtn) fabBtn.hidden = true;
    if (hint) hint.textContent = 'App instalada en este dispositivo';
    return;
  }

  if (deferredInstallPrompt) {
    if (splashBtn) splashBtn.hidden = false;
    if (fabBtn) fabBtn.hidden = false;
    if (fabSub) fabSub.textContent = 'Toca para instalar en Android';
    if (hint) hint.textContent = 'Listo para instalar como app';
  } else {
    if (splashBtn) splashBtn.hidden = true;
    if (fabBtn) fabBtn.hidden = false;
    if (fabSub) fabSub.textContent = 'Chrome → menú ⋮ → Instalar app';
    if (hint) hint.textContent = 'En Android (Chrome): menú ⋮ → Instalar app';
  }
}

async function promptInstallApp() {
  if (isStandaloneApp()) {
    toast('Ya está instalada como app');
    closeFab();
    return;
  }
  if (deferredInstallPrompt) {
    try {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      refreshInstallUi();
      if (choice?.outcome === 'accepted') {
        toast('App instalada');
        await notifyUser('QBerries', 'Extintores instalado en tu pantalla de inicio');
      } else {
        toast('Instalación cancelada');
      }
    } catch (err) {
      console.warn(err);
      toast('No se pudo abrir el instalador');
    }
    closeFab();
    return;
  }
  toast('Usa Chrome → menú ⋮ → Instalar app');
  closeFab();
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  refreshInstallUi();
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  refreshInstallUi();
  toast('App instalada correctamente');
});

$('fab-options-btn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFab();
});
$('fabUpdateBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  updateFromCloud();
});
$('fabInstallBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  promptInstallApp();
});
$('installBtnSplash')?.addEventListener('click', () => {
  promptInstallApp();
});
document.addEventListener('click', (e) => {
  if (!fabOpen) return;
  if (e.target.closest('#fabWrap')) return;
  closeFab();
});

function enterApp() {
  const splash = $('splash');
  if (!splash || splash.classList.contains('hide')) return;
  splash.classList.add('hide');
  $('app').hidden = false;
  window.scrollTo(0, 0);
  refreshIcons();
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
  setTimeout(() => splash.classList.add('gone'), 450);
  setFabUpdateUi();
  checkCloudVersion({ silent: true });
}

$('startBtn').addEventListener('click', enterApp);

/* Boot */
$('fecha').value = todayISO();
$('hora').value = nowTime();
$('fechaLabel').textContent = formatFecha(todayISO());
$('horaLabel').textContent = nowTime();
const [hh, mm] = nowTime().split(':').map(Number);
tempHour = hh;
tempMin = Math.round(mm / 5) * 5 % 60;
if (!localStorage.getItem('qb_ext_data_version') && localDataVersion) {
  localStorage.setItem('qb_ext_data_version', localDataVersion);
}
renderRegistry();
enforceMobileOnly();
window.addEventListener('resize', enforceMobileOnly);
refreshIcons();
setFabUpdateUi();
refreshInstallUi();

window.addEventListener('load', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  refreshInstallUi();
  // Revisa la nube en segundo plano (aunque aún esté en splash)
  checkCloudVersion({ silent: true });
});
