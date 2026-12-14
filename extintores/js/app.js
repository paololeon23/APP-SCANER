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
const MONTH_SHORT = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Set','Oct','Nov','Dic'];
const MONTH_MAP = {
  ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5,
  jul: 6, ago: 7, set: 8, sep: 8, oct: 9, nov: 10, dic: 11
};

const $ = (id) => document.getElementById(id);
let catalog = Array.isArray(window.EXTINTORES) ? window.EXTINTORES.slice() : [];
let TOTAL = catalog.length || 35;
let localDataVersion = String(window.EXTINTORES_VERSION || localStorage.getItem('qb_ext_data_version') || '0');
let cloudDataVersion = null;
let cloudHasUpdate = false;
const OBS_MAX = 22;
const REG_PAGE_SIZE = 5;
const STORE_KEY = 'qb_ext_inspeccion_v1';
const CATALOG_STORE_KEY = 'qb_ext_catalog_v1';
const CUSTOM_STORE_KEY = 'qb_ext_custom_v1';
const BASE_SLOTS = 46;
/** Filas por hoja PDF (formato oficial FOR-013 horizontal). */
const PDF_SLOTS = 20;
let persistTimer = null;
let skipDateAlerts = false;

const registry = [];
let estado = 'OPERATIVO';
let anomValues = {};
let calCursor = new Date();
let calView = 'days'; // days | months | years
let tempDate = '';
let tempHour = 8;
let tempMin = 30;
let pdfBlobUrl = null;
let pdfBlob = null;
let pdfFilename = 'inspeccion-extintores.pdf';
let pdfZoom = 1;
let pdfKeepOpenUntil = 0;
let pdfClosingAllowed = true;
let updateBusy = false;
let deferredInstallPrompt = null;
let fechaPickerTarget = 'inspeccion'; // inspeccion | fPrueba | fVence | nxPrueba | nxVence

function isExtDateTarget(t) {
  return t === 'fPrueba' || t === 'fVence' || t === 'nxPrueba' || t === 'nxVence';
}
let editingIndex = -1;
let regPage = 0;

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}
window.toast = toast;

/** Feedback ligero in-app (sin Notification / alert nativos). */
async function notifyUser(title, body) {
  toast(body || title || '');
}

let confirmResolver = null;

/**
 * Modal de confirmación. Reemplaza window.confirm / alert.
 * @returns {Promise<boolean>}
 */
function askConfirm(opts = {}) {
  const {
    title = '¿Continuar?',
    message = '',
    kicker = 'Confirmar',
    okText = 'Confirmar',
    cancelText = 'Cancelar',
    danger = false,
    warn = false,
    icon = danger ? '!' : (warn ? '!' : '?')
  } = opts;

  const modal = $('confirmModal');
  if (!modal) return Promise.resolve(false);

  if (confirmResolver) {
    confirmResolver(false);
    confirmResolver = null;
  }

  if ($('confirmTitle')) $('confirmTitle').textContent = title;
  if ($('confirmMsg')) $('confirmMsg').textContent = message;
  if ($('confirmKicker')) $('confirmKicker').textContent = kicker;
  if ($('confirmOk')) $('confirmOk').textContent = okText;
  if ($('confirmCancel')) $('confirmCancel').textContent = cancelText;
  if ($('confirmIcon')) $('confirmIcon').textContent = icon;
  modal.classList.toggle('is-danger', !!danger);
  modal.classList.toggle('is-warn', !!warn && !danger);
  openModal('confirmModal');

  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}
window.askConfirm = askConfirm;

function settleConfirm(ok) {
  const resolve = confirmResolver;
  confirmResolver = null;
  const modal = $('confirmModal');
  // Evita “ghost click” en móvil: el toque no debe caer al modal de abajo (PDF)
  if (modal) {
    modal.style.pointerEvents = 'none';
    setTimeout(() => {
      modal.hidden = true;
      modal.style.pointerEvents = '';
    }, 280);
  }
  if (resolve) {
    setTimeout(() => resolve(!!ok), 0);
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
  if (skipDateAlerts) return;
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
  const editingN = editingIndex >= 0 ? registry[editingIndex]?.n : null;
  const done = new Set(registry.map((r) => r.n));
  $('extSelectMenu').innerHTML = catalog.map((ex) => {
    const isDone = done.has(ex.n) && ex.n !== editingN;
    const isLocal = Boolean(ex._local) || isLocalExtN(ex.n);
    if (isLocal && !ex._local) ex._local = true;
    return `
    <button type="button" class="cselect-option${isDone ? ' done' : ''}${isLocal ? ' local' : ''}" role="option" data-value="${ex.n}" ${isDone ? 'disabled' : ''}>
      <span class="num">${ex.n}</span>
      <span>${toUpperSafe(ex.area)}</span>
      ${isLocal && !isDone ? '<span class="opt-local">local</span>' : ''}
      ${isDone ? '<span class="opt-done">✓</span>' : ''}
    </button>`;
  }).join('');
}

function clipObs(v) {
  return toUpperSafe(v).slice(0, OBS_MAX);
}

function syncObsCount() {
  const el = $('observaciones');
  if (!el) return;
  const len = String(el.value || '').length;
  if (len > OBS_MAX) el.value = el.value.slice(0, OBS_MAX);
  const counter = $('obsCount');
  if (counter) counter.textContent = `${String(el.value || '').length}/${OBS_MAX}`;
}

function collectDraft() {
  return {
    extSelect: $('extSelect')?.value || '',
    extLabel: $('extSelectLabel')?.textContent || '',
    estado,
    anomValues: { ...anomValues },
    observaciones: $('observaciones')?.value || '',
    fPrueba: $('fPrueba')?.value || '',
    fVence: $('fVence')?.value || '',
    fPruebaIso: $('fPruebaIso')?.value || '',
    fVenceIso: $('fVenceIso')?.value || '',
    fPruebaLabel: $('fPruebaLabel')?.textContent || '',
    fVenceLabel: $('fVenceLabel')?.textContent || '',
    editingIndex,
    extFieldsVisible: $('extFields') ? !$('extFields').hidden : false,
    anomVisible: $('anomSection') ? !$('anomSection').hidden : false,
    scrollY: window.scrollY || 0
  };
}

function persistState() {
  try {
    const appVisible = $('app') && !$('app').hidden;
    const splashGone = $('splash')?.classList.contains('hide') || $('splash')?.classList.contains('gone');
    const payload = {
      registry,
      meta: {
        responsable: $('responsable')?.value || '',
        cargo: $('cargo')?.value || '',
        fecha: $('fecha')?.value || '',
        hora: $('hora')?.value || '',
        trabajadores: $('trabajadores')?.value || '',
        fechaLabel: $('fechaLabel')?.textContent || '',
        horaLabel: $('horaLabel')?.textContent || ''
      },
      draft: collectDraft(),
      regPage,
      enteredApp: Boolean(appVisible || splashGone),
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(STORE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('persistState', err);
  }
}

function schedulePersist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => persistState(), 180);
}

function applyDraft(draft) {
  if (!draft || typeof draft !== 'object') return false;
  skipDateAlerts = true;
  try {
    editingIndex = Number.isInteger(draft.editingIndex) ? draft.editingIndex : -1;
    setAddBtnLabel();

    if (draft.anomValues && typeof draft.anomValues === 'object') {
      anomValues = {};
      ANOMALIAS.forEach((_, i) => {
        const n = i + 1;
        anomValues[n] = draft.anomValues[n] || 'No';
      });
    }

    estado = draft.estado === 'INOPERATIVO' ? 'INOPERATIVO' : 'OPERATIVO';
    [...($('estadoSeg')?.children || [])].forEach((b) => {
      b.classList.toggle('on', b.dataset.v === estado);
    });

    const n = Number(draft.extSelect || 0);
    const ex = catalog.find((x) => x.n === n);
    if (ex) {
      $('extSelect').value = String(ex.n);
      $('extSelectLabel').textContent = draft.extLabel || `Nº ${ex.n} · ${toUpperSafe(ex.area)}`;
      $('fCodigo').textContent = toUpperSafe(ex.codigo);
      $('fTipo').textContent = toUpperSafe(ex.tipo);
      $('fCapacidad').textContent = toUpperSafe(ex.capacidad);
      $('fArea').textContent = toUpperSafe(ex.area);
      $('fUbicacion').textContent = toUpperSafe(ex.ubicacion);
      setExtDateField('fPrueba', draft.fPrueba || ex.prueba, { iso: draft.fPruebaIso || '' });
      setExtDateField('fVence', draft.fVence || ex.vencimiento, { iso: draft.fVenceIso || '' });
      if ($('fPruebaLabel') && draft.fPruebaLabel) $('fPruebaLabel').textContent = draft.fPruebaLabel;
      if ($('fVenceLabel') && draft.fVenceLabel) $('fVenceLabel').textContent = draft.fVenceLabel;
      if ($('extFields')) $('extFields').hidden = false;
      if ($('anomSection')) $('anomSection').hidden = false;
      renderAnoms();
      fillSelect();
      [...$('extSelectMenu').querySelectorAll('.cselect-option')].forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.value === String(ex.n));
      });
    } else if (draft.extFieldsVisible) {
      // Sin extintor válido: deja campos ocultos
      if ($('extFields')) $('extFields').hidden = true;
      if ($('anomSection')) $('anomSection').hidden = true;
    }

    if ($('observaciones')) $('observaciones').value = clipObs(draft.observaciones || '');
    syncObsCount();
    syncEditExtBtn();
    return true;
  } finally {
    skipDateAlerts = false;
  }
}

function restoreState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data) return null;

    if (Array.isArray(data.registry)) {
      registry.length = 0;
      data.registry.forEach((row) => registry.push(row));
    }

    const m = data.meta || {};
    if ($('responsable') && m.responsable != null) $('responsable').value = m.responsable;
    if ($('cargo') && m.cargo != null) $('cargo').value = m.cargo;
    if ($('trabajadores') && m.trabajadores != null) $('trabajadores').value = m.trabajadores;
    if (m.fecha && $('fecha')) {
      $('fecha').value = m.fecha;
      if ($('fechaLabel')) $('fechaLabel').textContent = m.fechaLabel || formatFecha(m.fecha);
    }
    if (m.hora && $('hora')) {
      $('hora').value = m.hora;
      if ($('horaLabel')) $('horaLabel').textContent = m.horaLabel || m.hora;
    }

    regPage = Number(data.regPage) || 0;
    applyDraft(data.draft || {});
    return data;
  } catch (err) {
    console.warn('restoreState', err);
    return null;
  }
}

function saveCatalogCache(list, version) {
  try {
    localStorage.setItem(CATALOG_STORE_KEY, JSON.stringify({
      version: String(version || ''),
      list,
      savedAt: new Date().toISOString()
    }));
  } catch (err) {
    console.warn('saveCatalogCache', err);
  }
}

function loadCatalogCache() {
  try {
    const raw = localStorage.getItem(CATALOG_STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.list) || !data.list.length) return null;
    return data;
  } catch (_) {
    return null;
  }
}

function catalogFingerprint(list) {
  return JSON.stringify((list || []).map((x) => ({
    n: x.n,
    codigo: x.codigo,
    area: x.area,
    ubicacion: x.ubicacion,
    tipo: x.tipo,
    capacidad: x.capacidad,
    prueba: x.prueba,
    vencimiento: x.vencimiento,
    obsDefault: x.obsDefault
  })));
}

function loadCustomCatalog() {
  try {
    const raw = localStorage.getItem(CUSTOM_STORE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((x) => x && Number(x.n) > 0) : [];
  } catch (_) {
    return [];
  }
}

function saveCustomCatalog(list) {
  try {
    localStorage.setItem(CUSTOM_STORE_KEY, JSON.stringify(list || []));
  } catch (err) {
    console.warn('saveCustomCatalog', err);
  }
}

function upsertCustomExt(item) {
  const list = loadCustomCatalog();
  const n = Number(item.n);
  const idx = list.findIndex((x) => Number(x.n) === n);
  const row = { ...item, n, _local: true };
  if (idx >= 0) list[idx] = row;
  else list.push(row);
  list.sort((a, b) => Number(a.n) - Number(b.n));
  saveCustomCatalog(list);
  return list;
}

function removeCustomExt(n) {
  const want = Number(n);
  const list = loadCustomCatalog().filter((x) => Number(x.n) !== want);
  saveCustomCatalog(list);
  return list;
}

function rebuildCatalogFromBase() {
  const base = catalog
    .filter((x) => !x._local)
    .map((x) => {
      const copy = { ...x };
      delete copy._local;
      return copy;
    });
  applyCatalog(base, localDataVersion, { quiet: true });
}

function mergeCatalogWithCustom(baseList) {
  const byN = new Map();
  (baseList || []).forEach((x) => {
    if (x && Number(x.n) > 0) byN.set(Number(x.n), { ...x });
  });
  loadCustomCatalog().forEach((c) => {
    const n = Number(c.n);
    if (!n) return;
    byN.set(n, { ...(byN.get(n) || {}), ...c, n, _local: true });
  });
  return [...byN.values()].sort((a, b) => Number(a.n) - Number(b.n));
}

function refreshTotal() {
  let maxN = BASE_SLOTS;
  catalog.forEach((x) => {
    const n = Number(x.n);
    if (n > maxN) maxN = n;
  });
  registry.forEach((x) => {
    const n = Number(x.n);
    if (n > maxN) maxN = n;
  });
  TOTAL = maxN;
  updateProgress();
}

function nextSuggestedExtN() {
  let maxN = 0;
  catalog.forEach((x) => {
    const n = Number(x.n);
    if (n > maxN) maxN = n;
  });
  return Math.max(BASE_SLOTS, maxN) + 1;
}

let editingLocalN = null;

function isLocalExtN(n) {
  const want = Number(n);
  if (!want) return false;
  const ex = catalog.find((x) => Number(x.n) === want);
  if (ex && ex._local) return true;
  return loadCustomCatalog().some((x) => Number(x.n) === want);
}

function syncLocalExtBtns() {
  const n = Number($('extSelect')?.value || 0);
  const canLocal = isLocalExtN(n);
  const editBtn = $('editExtBtn');
  const delBtn = $('deleteExtBtn');
  if (editBtn) editBtn.hidden = !canLocal;
  if (delBtn) delBtn.hidden = !canLocal;
}

/** @deprecated alias */
function syncEditExtBtn() {
  syncLocalExtBtns();
}

function openNuevoExtModal(prefill = null) {
  const ex = prefill || null;
  editingLocalN = ex ? Number(ex.n) : null;
  const title = $('nuevoExtTitle');
  if (title) title.textContent = ex ? `Editar Ext. Nº ${ex.n}` : 'Nuevo extintor';
  const nxN = $('nxN');
  if (nxN) {
    nxN.value = ex ? String(ex.n) : String(nextSuggestedExtN());
    nxN.readOnly = Boolean(ex);
    nxN.classList.toggle('is-locked', Boolean(ex));
  }
  $('nxCodigo').value = ex ? (ex.codigo || '') : '';
  $('nxArea').value = ex ? (ex.area || '') : '';
  $('nxUbicacion').value = ex ? (ex.ubicacion || '') : '';
  $('nxTipo').value = ex ? (ex.tipo || '') : '';
  $('nxCapacidad').value = ex ? (ex.capacidad || '') : '';
  setExtDateField('nxPrueba', ex ? (ex.prueba || '') : '', { iso: ex?._pruebaIso || '' });
  setExtDateField('nxVence', ex ? (ex.vencimiento || '') : '', { iso: ex?._venceIso || '' });
  if (!ex) {
    if ($('nxPruebaLabel')) $('nxPruebaLabel').textContent = 'Elegir fecha';
    if ($('nxVenceLabel')) $('nxVenceLabel').textContent = 'Elegir fecha';
  }
  $('nxObs').value = ex ? clipObs(ex.obsDefault || '') : '';
  const saveBtn = $('nxSaveBtn');
  if (saveBtn) saveBtn.textContent = ex ? 'Guardar cambios' : 'Guardar extintor';
  openModal('nuevoExtModal');
}

function saveNuevoExtFromModal() {
  const n = editingLocalN != null ? Number(editingLocalN) : Number($('nxN')?.value);
  if (!Number.isFinite(n) || n < 1) return toast('Indica un Nº de extintor válido');
  const codigo = toUpperSafe($('nxCodigo')?.value).trim();
  const area = toUpperSafe($('nxArea')?.value).trim();
  const ubicacion = toUpperSafe($('nxUbicacion')?.value).trim();
  const tipo = toUpperSafe($('nxTipo')?.value).trim();
  const capacidad = toUpperSafe($('nxCapacidad')?.value).trim();
  if (!codigo || !area || !ubicacion || !tipo || !capacidad) {
    return toast('Completa código, área, ubicación, tipo y capacidad');
  }
  const pruebaRaw = ($('nxPrueba')?.value || '').trim();
  const venceRaw = ($('nxVence')?.value || '').trim();
  const prueba = formatMonthYear(pruebaRaw) || toUpperSafe(pruebaRaw);
  const vencimiento = formatMonthYear(venceRaw) || toUpperSafe(venceRaw);
  const wasEdit = editingLocalN != null;
  const item = {
    n,
    codigo,
    area,
    ubicacion,
    tipo,
    capacidad,
    prueba,
    vencimiento,
    _pruebaIso: $('nxPruebaIso')?.value || '',
    _venceIso: $('nxVenceIso')?.value || '',
    obsDefault: clipObs($('nxObs')?.value || ''),
    _local: true
  };
  upsertCustomExt(item);
  // Actualiza filas del registro que usan este Nº
  registry.forEach((row) => {
    if (Number(row.n) !== n) return;
    row.codigo = codigo;
    row.area = area;
    row.ubicacion = ubicacion;
    row.tipo = tipo;
    row.capacidad = capacidad;
    row.prueba = prueba || row.prueba;
    row.vencimiento = vencimiento || row.vencimiento;
    row._pruebaIso = item._pruebaIso || row._pruebaIso;
    row._venceIso = item._venceIso || row._venceIso;
    row._local = true;
  });
  rebuildCatalogFromBase();
  editingLocalN = null;
  closeModal('nuevoExtModal');
  selectExt(n);
  renderRegistry();
  toast(wasEdit
    ? `Ext. Nº ${n} actualizado`
    : (n > PDF_SLOTS
      ? `Ext. Nº ${n} guardado local · irá en hoja ${Math.ceil(n / PDF_SLOTS)}`
      : `Ext. Nº ${n} guardado en este celular`));
  syncLocalExtBtns();
  schedulePersist();
}

async function deleteSelectedLocalExt() {
  const n = Number($('extSelect')?.value || 0);
  if (!isLocalExtN(n)) {
    toast('Solo se eliminan extintores agregados con +');
    return;
  }
  const ok = await askConfirm({
    kicker: 'Eliminar',
    title: `¿Eliminar Ext. Nº ${n}?`,
    message: 'Se borrará de este celular y también del registro si estaba agregado.',
    okText: 'Eliminar',
    cancelText: 'Cancelar',
    danger: true,
    icon: '🗑'
  });
  if (!ok) return;
  removeCustomExt(n);
  for (let i = registry.length - 1; i >= 0; i -= 1) {
    if (Number(registry[i].n) === n) registry.splice(i, 1);
  }
  registry.forEach((r, i) => { r.orden = i + 1; });
  if (editingIndex >= 0) {
    editingIndex = -1;
    setAddBtnLabel();
  }
  rebuildCatalogFromBase();
  $('extSelect').value = '';
  $('extSelectLabel').textContent = 'Seleccionar extintor…';
  $('extFields').hidden = true;
  $('anomSection').hidden = true;
  syncLocalExtBtns();
  renderRegistry();
  toast(`Ext. Nº ${n} eliminado`);
  schedulePersist();
}

function updateNetBadge() {
  const badge = $('netBadge');
  if (!badge) return;
  const online = navigator.onLine;
  badge.classList.toggle('offline', !online);
  badge.classList.toggle('online', online);
  const label = $('netLabel');
  if (label) label.textContent = online ? 'ONLINE' : 'OFFLINE';
  badge.title = online ? 'En línea' : 'Sin internet · modo offline';
  badge.setAttribute('aria-label', online ? 'En línea' : 'Sin internet');
}

function markStandalone() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || window.matchMedia('(display-mode: minimal-ui)').matches
    || document.referrer.includes('android-app://');
  document.documentElement.classList.toggle('standalone', standalone);
  document.body.classList.toggle('standalone', standalone);
  document.documentElement.classList.toggle('android', /Android/i.test(navigator.userAgent || ''));
}

function setAddBtnLabel() {
  const btn = $('addBtn');
  if (!btn) return;
  btn.textContent = editingIndex >= 0 ? 'Actualizar registro' : 'Agregar al registro';
}

function clearExtForm({ keepEditing = false } = {}) {
  if (!keepEditing) {
    editingIndex = -1;
    setAddBtnLabel();
  }
  selectExt('');
  estado = 'OPERATIVO';
  [...($('estadoSeg')?.children || [])].forEach((b) => {
    b.classList.toggle('on', b.dataset.v === 'OPERATIVO');
  });
  resetAnoms();
  if ($('observaciones')) $('observaciones').value = '';
  syncObsCount();
  if ($('extFields')) $('extFields').hidden = true;
  if ($('anomSection')) $('anomSection').hidden = true;
  syncEditExtBtn();
}

function loadRegistryRow(idx) {
  const row = registry[idx];
  if (!row) return;
  editingIndex = idx;
  setAddBtnLabel();
  // Cargar sin disparar reset completo de onExtChange vía select parcial
  const ex = catalog.find((x) => x.n === row.n) || row;
  $('extSelect').value = String(row.n);
  $('extSelectLabel').textContent = `Nº ${row.n} · ${toUpperSafe(row.area)}`;
  closeExtMenu();
  fillSelect();
  [...$('extSelectMenu').querySelectorAll('.cselect-option')].forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === String(row.n));
  });

  $('fCodigo').textContent = toUpperSafe(row.codigo);
  $('fTipo').textContent = toUpperSafe(row.tipo);
  $('fCapacidad').textContent = toUpperSafe(row.capacidad);
  $('fArea').textContent = toUpperSafe(row.area);
  $('fUbicacion').textContent = toUpperSafe(row.ubicacion);
  setExtDateField('fPrueba', row.prueba, { iso: row._pruebaIso || '' });
  setExtDateField('fVence', row.vencimiento, { iso: row._venceIso || '' });

  anomValues = {};
  ANOMALIAS.forEach((_, i) => {
    const n = i + 1;
    anomValues[n] = (row.anomalias && row.anomalias[n]) || 'No';
  });
  renderAnoms();

  estado = row.estado || 'OPERATIVO';
  [...($('estadoSeg')?.children || [])].forEach((b) => {
    b.classList.toggle('on', b.dataset.v === estado);
  });

  if ($('observaciones')) $('observaciones').value = clipObs(row.observaciones || '');
  syncObsCount();
  $('extFields').hidden = false;
  $('anomSection').hidden = false;
  schedulePersist();
  $('addBtn')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast(`Editando Ext. Nº ${row.n}`);
}

function updateProgress() {
  const done = registry.length;
  const pct = TOTAL ? Math.min(100, (done / TOTAL) * 100) : 0;
  if ($('regCount')) $('regCount').textContent = `${done} / ${TOTAL}`;
  if ($('progressCaption')) $('progressCaption').textContent = `${done} de ${TOTAL} extintores inspeccionados`;
  if ($('progressBar')) $('progressBar').style.width = `${pct}%`;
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
    syncEditExtBtn();
    return;
  }
  $('fCodigo').textContent = toUpperSafe(ex.codigo);
  $('fTipo').textContent = toUpperSafe(ex.tipo);
  $('fCapacidad').textContent = toUpperSafe(ex.capacidad);
  $('fArea').textContent = toUpperSafe(ex.area);
  $('fUbicacion').textContent = toUpperSafe(ex.ubicacion);
  // Si el usuario ya editó esta fecha en sesión, respeta su valor libre
  setExtDateField('fPrueba', ex.prueba, { iso: ex._pruebaIso || '' });
  setExtDateField('fVence', ex.vencimiento, { iso: ex._venceIso || '' });

  const keepEditFields = editingIndex >= 0 && registry[editingIndex]?.n === ex.n;
  if (!keepEditFields) {
    $('observaciones').value = ex.obsDefault && !/^_+/.test(ex.obsDefault)
      ? clipObs(ex.obsDefault)
      : '';
    syncObsCount();
    resetAnoms(true, ex.tipo);
    estado = 'OPERATIVO';
    [...($('estadoSeg')?.children || [])].forEach((b) => {
      b.classList.toggle('on', b.dataset.v === 'OPERATIVO');
    });
  }
  $('extFields').hidden = false;
  $('anomSection').hidden = false;
  schedulePersist();
  syncEditExtBtn();
  alertExtDates({
    ...ex,
    prueba: $('fPrueba').value,
    vencimiento: $('fVence').value
  });
}

function formatMonthYear(raw) {
  const d = parseMonthYear(raw);
  if (!d) {
    // Si viene ISO yyyy-mm-dd
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw || ''))) {
      return monthYearFromIso(raw);
    }
    const s = toUpperSafe(raw);
    return s || '';
  }
  return `${MONTH_SHORT[d.getMonth()].toUpperCase()}-${String(d.getFullYear()).slice(-2)}`;
}

function monthYearFromIso(iso) {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length < 2 || !parts[0] || !parts[1]) return '';
  const y = parts[0];
  const m = parts[1];
  if (m < 1 || m > 12) return '';
  return `${MONTH_SHORT[m - 1].toUpperCase()}-${String(y).slice(-2)}`;
}

function isoFromMonthYear(raw) {
  const d = parseMonthYear(raw);
  if (!d) return todayISO();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function setExtDateField(id, raw, { animate = false, iso = '' } = {}) {
  // PDF / registro: siempre MON-YY (formato del formato oficial)
  const hasUserIso = Boolean(iso && /^\d{4}-\d{2}-\d{2}$/.test(iso));
  let pdfVal = '';
  if (hasUserIso) {
    pdfVal = monthYearFromIso(iso);
  } else if (raw) {
    pdfVal = formatMonthYear(raw) || toUpperSafe(raw);
  }
  // ISO para reabrir calendario (si no eligió día, usa día 1 del mes)
  const resolvedIso = hasUserIso ? iso : (pdfVal ? isoFromMonthYear(pdfVal) : '');

  const input = $(id);
  const isoInput = $(`${id}Iso`);
  const label = $(`${id}Label`);
  if (input) input.value = pdfVal;
  if (isoInput) isoInput.value = resolvedIso;
  if (label) {
    // Si eligió en el calendario → se ve DD/MM/AAAA (cambio obvio)
    // Si viene del catálogo → se ve JUN-29
    const visible = hasUserIso ? formatFecha(iso) : (pdfVal || '—');
    label.textContent = visible;
    if (animate && visible && visible !== '—') {
      label.classList.remove('date-flash');
      void label.offsetWidth;
      label.classList.add('date-flash');
    }
  }
  refreshDateChipAlerts();
}

function syncEditedDatesToSources(fieldId, pdfValue, iso) {
  const n = Number($('extSelect')?.value || 0);
  if (!n) return;
  const key = fieldId === 'fPrueba' ? 'prueba' : 'vencimiento';
  const isoKey = fieldId === 'fPrueba' ? '_pruebaIso' : '_venceIso';

  const cat = catalog.find((x) => x.n === n);
  if (cat) {
    cat[key] = pdfValue;
    cat[isoKey] = iso;
  }
  const reg = registry.find((x) => x.n === n);
  if (reg) {
    reg[key] = pdfValue;
    reg[isoKey] = iso;
    persistState();
    scheduleLivePdfRefresh();
  }
}

function refreshDateChipAlerts() {
  const prueba = $('fPrueba')?.value || '';
  const vence = $('fVence')?.value || '';
  const hidro = dateStatusLabel(prueba);
  const venc = dateStatusLabel(vence);
  $('pruebaBtn')?.classList.toggle('chip-alert', hidro.kind !== 'ok');
  $('venceBtn')?.classList.toggle('chip-alert', venc.kind !== 'ok');
}

function applyExtDateFromTemp() {
  if (!isExtDateTarget(fechaPickerTarget)) return false;
  if (!tempDate) return false;
  // Cualquier día del calendario es libre y válido
  const pdfValue = monthYearFromIso(tempDate);
  if (!pdfValue) {
    toast('Fecha no válida');
    return false;
  }
  setExtDateField(fechaPickerTarget, pdfValue, { animate: true, iso: tempDate });
  if (fechaPickerTarget === 'fPrueba' || fechaPickerTarget === 'fVence') {
    syncEditedDatesToSources(fechaPickerTarget, pdfValue, tempDate);
  }
  const shown = formatFecha(tempDate);
  const isPrueba = fechaPickerTarget === 'fPrueba' || fechaPickerTarget === 'nxPrueba';
  toast(isPrueba ? `Prueba: ${shown}` : `Vencimiento: ${shown}`);
  closeModal('fechaModal');
  // Si venimos del modal +, no pisar el target de inspección aún
  fechaPickerTarget = 'inspeccion';
  return true;
}

function openFechaPicker(target) {
  fechaPickerTarget = target || 'inspeccion';
  if (fechaPickerTarget === 'inspeccion') {
    tempDate = $('fecha').value || todayISO();
    if ($('fechaKicker')) {
      $('fechaKicker').hidden = false;
      $('fechaKicker').textContent = 'Inspección';
    }
    if ($('fechaModalTitle')) $('fechaModalTitle').textContent = 'Fecha';
  } else {
    const isoSaved = $(`${fechaPickerTarget}Iso`)?.value || '';
    const current = $(fechaPickerTarget)?.value || '';
    tempDate = isoSaved || isoFromMonthYear(current) || todayISO();
    // Solo elegir fecha: sin kicker / sin “editar”
    if ($('fechaKicker')) {
      $('fechaKicker').textContent = '';
      $('fechaKicker').hidden = true;
    }
    if ($('fechaModalTitle')) $('fechaModalTitle').textContent = 'Elegir fecha';
  }
  const [yy, mm] = String(tempDate).split('-').map(Number);
  calCursor = new Date(yy || new Date().getFullYear(), (mm || 1) - 1, 1);
  calView = 'days';
  renderCalendar();
  openModal('fechaModal');
}

function renderRegistry() {
  updateProgress();
  fillSelect();
  $('pdfBtn').disabled = registry.length === 0;
  const clearBtn = $('clearRegBtn');
  if (clearBtn) clearBtn.hidden = registry.length === 0;

  const pager = $('regPager');
  const totalPages = Math.max(1, Math.ceil(registry.length / REG_PAGE_SIZE));
  if (regPage >= totalPages) regPage = totalPages - 1;
  if (regPage < 0) regPage = 0;

  if (!registry.length) {
    $('regList').innerHTML = '<li class="empty">Aún no hay extintores agregados</li>';
    if (pager) pager.hidden = true;
    pdfLiveSession = false;
    persistState();
    return;
  }

  const start = regPage * REG_PAGE_SIZE;
  const slice = registry.slice(start, start + REG_PAGE_SIZE);

  // Orden de análisis: 1º, 2º, 3º… (aunque el extintor sea el Nº 15)
  $('regList').innerHTML = slice.map((row, localIdx) => {
    const idx = start + localIdx;
    const editing = editingIndex === idx;
    return `
    <li class="${editing ? 'editing' : ''}">
      <div>
        <b>${idx + 1}º · Ext. Nº ${row.n}</b> · ${toUpperSafe(row.codigo)}<br>
        <small>${toUpperSafe(row.area)}</small>
      </div>
      <div class="meta">
        <div>${row.estado}</div>
        <div class="reg-actions">
          <button type="button" class="ed" data-i="${idx}" aria-label="Editar registro" title="Editar">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            <span>Editar</span>
          </button>
          <button type="button" class="rm" data-i="${idx}" aria-label="Eliminar del registro" title="Eliminar">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            <span>Eliminar</span>
          </button>
        </div>
      </div>
    </li>`;
  }).join('');

  if (pager) {
    pager.hidden = registry.length <= REG_PAGE_SIZE;
    const label = $('regPageLabel');
    if (label) label.textContent = `${regPage + 1} / ${totalPages}`;
    if ($('regPrev')) $('regPrev').disabled = regPage <= 0;
    if ($('regNext')) $('regNext').disabled = regPage >= totalPages - 1;
  }
  persistState();
  scheduleLivePdfRefresh();
}

function buildRowFromForm(ex, orden) {
  const pruebaVal = ($('fPrueba')?.value || '').trim().toUpperCase() || toUpperSafe(ex.prueba);
  const venceVal = ($('fVence')?.value || '').trim().toUpperCase() || toUpperSafe(ex.vencimiento);
  return {
    ...ex,
    prueba: pruebaVal,
    vencimiento: venceVal,
    _pruebaIso: $('fPruebaIso')?.value || '',
    _venceIso: $('fVenceIso')?.value || '',
    orden,
    anomalias: { ...anomValues },
    estado,
    observaciones: clipObs($('observaciones').value.trim())
  };
}

function addCurrent() {
  const n = Number($('extSelect').value);
  const ex = catalog.find((x) => x.n === n);
  if (!ex) return toast('Selecciona un extintor');
  if (!$('responsable').value.trim()) return toast('Completa el responsable');
  if (!$('cargo').value.trim()) return toast('Completa el cargo');

  const isEdit = editingIndex >= 0 && editingIndex < registry.length;
  if (!isEdit && registry.some((r) => r.n === ex.n)) {
    return toast('Ese extintor ya está en el registro');
  }
  if (isEdit) {
    const other = registry.findIndex((r, i) => r.n === ex.n && i !== editingIndex);
    if (other >= 0) return toast('Ese extintor ya está en el registro');
  }

  if (isEdit) {
    const orden = editingIndex + 1;
    registry[editingIndex] = buildRowFromForm(ex, orden);
    const savedN = ex.n;
    editingIndex = -1;
    setAddBtnLabel();
    clearExtForm();
    renderRegistry();
    notifyUser('QBerries · Registro', `Extintor Nº ${savedN} actualizado`);
    return;
  }

  const orden = registry.length + 1;
  registry.push(buildRowFromForm(ex, orden));
  // Ir a la última página para ver el nuevo ítem
  regPage = Math.floor((registry.length - 1) / REG_PAGE_SIZE);
  clearExtForm();
  renderRegistry();
  notifyUser('QBerries · Registro', `${orden}º en el orden · Extintor Nº ${ex.n} agregado`);
  $('pdfBtn').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function metaInspeccion() {
  const responsable = $('responsable').value.trim().toUpperCase();
  let trab = ($('trabajadores').value || '').trim();
  if (!trab) trab = '800';
  // Si solo escribieron el número, antepone >= (el prefijo ya se ve en pantalla)
  if (!/^>=/.test(trab) && !/^≥/.test(trab)) trab = `>=${trab}`;
  return {
    responsable,
    cargo: $('cargo').value.trim().toUpperCase(),
    fecha: formatFecha($('fecha').value),
    hora: $('hora').value,
    firma: '', // firma queda vacía en el PDF
    trabajadores: trab.toUpperCase()
  };
}

function yearDecadeStart(y) {
  return Math.floor(y / 12) * 12;
}

function renderCalendar() {
  const y = calCursor.getFullYear();
  const m = calCursor.getMonth();
  const week = $('calWeek');
  const hint = $('calHint');
  const grid = $('calGrid');
  const title = $('calTitle');

  if (week) week.hidden = calView !== 'days';
  if (hint) {
    hint.textContent = calView === 'days'
      ? 'Toca el mes/año para cambiar más rápido'
      : calView === 'months'
        ? 'Elige el mes · toca el año para ver años'
        : 'Elige el año';
  }

  if (calView === 'months') {
    if (title) title.textContent = String(y);
    grid.className = 'cal-grid cal-grid-months';
    grid.innerHTML = MONTHS.map((name, i) => {
      const on = i === m ? ' on' : '';
      const short = name.slice(0, 3);
      return `<button type="button" class="cal-pill${on}" data-month="${i}">${short}</button>`;
    }).join('');
    return;
  }

  if (calView === 'years') {
    const start = yearDecadeStart(y);
    if (title) title.textContent = `${start} – ${start + 11}`;
    grid.className = 'cal-grid cal-grid-years';
    const cells = [];
    for (let yy = start; yy < start + 12; yy++) {
      const on = yy === y ? ' on' : '';
      cells.push(`<button type="button" class="cal-pill${on}" data-year="${yy}">${yy}</button>`);
    }
    grid.innerHTML = cells.join('');
    return;
  }

  // Vista días
  if (title) title.textContent = `${MONTHS[m]} ${y}`;
  grid.className = 'cal-grid';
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
  grid.innerHTML = cells.join('');
}

function openModal(id) {
  $(id).hidden = false;
}
function closeModal(id) {
  if (id === 'pdfModal' && (!pdfClosingAllowed || Date.now() < pdfKeepOpenUntil)) {
    ensurePdfModalOpen();
    return;
  }
  const el = $(id);
  if (el) el.hidden = true;
  if (id === 'nuevoExtModal') {
    editingLocalN = null;
    const nxN = $('nxN');
    if (nxN) {
      nxN.readOnly = false;
      nxN.classList.remove('is-locked');
    }
  }
  if (id === 'confirmModal' && confirmResolver) {
    const resolve = confirmResolver;
    confirmResolver = null;
    resolve(false);
  }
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
  const inApp = Boolean(app && !app.hidden) ||
    splash?.classList.contains('hide') ||
    splash?.classList.contains('gone') ||
    isPdfModalOpen();
  if (wide) {
    // En escritorio: aviso, pero no tumbar la app si hay PDF abierto
    if (gate) gate.hidden = false;
    if (isPdfModalOpen()) return;
    if (splash) splash.hidden = true;
    if (app) app.hidden = true;
  } else {
    if (gate) gate.hidden = true;
    if (inApp) {
      // Ya dentro de la app: splash nunca debe tapar
      if (splash) {
        splash.classList.add('hide', 'gone');
        splash.hidden = true;
      }
      if (app) app.hidden = false;
      return;
    }
    if (splash && !splash.classList.contains('gone') && !splash.classList.contains('hide')) {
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
  schedulePersist();
});

$('estadoSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  estado = btn.dataset.v;
  [...$('estadoSeg').children].forEach((b) => b.classList.toggle('on', b === btn));
  schedulePersist();
});

$('addExtBtn')?.addEventListener('click', () => openNuevoExtModal());
$('editExtBtn')?.addEventListener('click', () => {
  const n = Number($('extSelect')?.value || 0);
  if (!isLocalExtN(n)) {
    toast('Solo se editan extintores agregados con +');
    return;
  }
  const ex = catalog.find((x) => Number(x.n) === n)
    || loadCustomCatalog().find((x) => Number(x.n) === n);
  if (!ex) return toast('No se encontró el extintor local');
  openNuevoExtModal({ ...ex, n, _local: true });
});
$('deleteExtBtn')?.addEventListener('click', deleteSelectedLocalExt);
$('nxSaveBtn')?.addEventListener('click', saveNuevoExtFromModal);
['nxCodigo', 'nxArea', 'nxUbicacion', 'nxTipo', 'nxCapacidad', 'nxObs'].forEach((id) => {
  $(id)?.addEventListener('input', (e) => {
    const el = e.target;
    const start = el.selectionStart;
    el.value = toUpperSafe(el.value);
    if (id === 'nxObs') el.value = clipObs(el.value);
    try { el.setSelectionRange(start, start); } catch (_) {}
  });
});
$('nxPruebaBtn')?.addEventListener('click', () => openFechaPicker('nxPrueba'));
$('nxVenceBtn')?.addEventListener('click', () => openFechaPicker('nxVence'));

$('addBtn').addEventListener('click', addCurrent);
async function clearEntireRegistry() {
  if (!registry.length) return;
  const ok = await askConfirm({
    kicker: 'Vaciar registro',
    title: '¿Vaciar todo el registro?',
    message: `Se quitarán ${registry.length} extintor${registry.length === 1 ? '' : 'es'} de esta inspección.`,
    okText: 'Vaciar',
    cancelText: 'Cancelar',
    danger: true,
    icon: '🗑'
  });
  if (!ok) return;
  registry.length = 0;
  editingIndex = -1;
  regPage = 0;
  setAddBtnLabel();
  clearExtForm();
  renderRegistry();
  toast('Registro vaciado');
}

$('clearRegBtn')?.addEventListener('click', clearEntireRegistry);

$('regList').addEventListener('click', async (e) => {
  const editBtn = e.target.closest('button.ed');
  if (editBtn) {
    loadRegistryRow(Number(editBtn.dataset.i));
    return;
  }
  const btn = e.target.closest('button.rm');
  if (!btn) return;
  const idx = Number(btn.dataset.i);
  const row = registry[idx];
  if (!row) return;
  const ok = await askConfirm({
    kicker: 'Quitar del registro',
    title: `¿Quitar Ext. Nº ${row.n}?`,
    message: 'Solo se elimina de esta inspección. El catálogo no se modifica.',
    okText: 'Quitar',
    cancelText: 'Cancelar',
    danger: true,
    icon: '🗑'
  });
  if (!ok) return;
  if (editingIndex === idx) clearExtForm();
  else if (editingIndex > idx) editingIndex -= 1;
  registry.splice(idx, 1);
  registry.forEach((r, i) => { r.orden = i + 1; });
  renderRegistry();
  toast(`Ext. Nº ${row.n} quitado del registro`);
});

$('regPrev')?.addEventListener('click', () => {
  if (regPage <= 0) return;
  regPage -= 1;
  renderRegistry();
});
$('regNext')?.addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil(registry.length / REG_PAGE_SIZE));
  if (regPage >= totalPages - 1) return;
  regPage += 1;
  renderRegistry();
});

$('observaciones')?.addEventListener('input', () => {
  const el = $('observaciones');
  if (!el) return;
  const start = el.selectionStart;
  el.value = clipObs(el.value);
  syncObsCount();
  try { el.setSelectionRange(start, start); } catch (_) {}
  schedulePersist();
});

['responsable', 'cargo', 'trabajadores'].forEach((id) => {
  $(id)?.addEventListener('change', () => { persistState(); scheduleLivePdfRefresh(); });
  $(id)?.addEventListener('blur', () => { persistState(); scheduleLivePdfRefresh(); });
  $(id)?.addEventListener('input', () => { schedulePersist(); scheduleLivePdfRefresh(); });
});
window.addEventListener('online', updateNetBadge);
window.addEventListener('offline', updateNetBadge);
window.addEventListener('pagehide', persistState);
window.addEventListener('beforeunload', persistState);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persistState();
});
window.addEventListener('scroll', () => schedulePersist(), { passive: true });

$('fechaBtn').addEventListener('click', () => openFechaPicker('inspeccion'));
$('pruebaBtn')?.addEventListener('click', () => openFechaPicker('fPrueba'));
$('venceBtn')?.addEventListener('click', () => openFechaPicker('fVence'));
function shiftCalendar(step) {
  if (calView === 'years') {
    calCursor.setFullYear(calCursor.getFullYear() + step * 12);
  } else if (calView === 'months') {
    calCursor.setFullYear(calCursor.getFullYear() + step);
  } else {
    calCursor.setMonth(calCursor.getMonth() + step);
  }
  renderCalendar();
}

function jumpCalendarYear(step) {
  if (calView === 'years') {
    calCursor.setFullYear(calCursor.getFullYear() + step * 12);
  } else {
    calCursor.setFullYear(calCursor.getFullYear() + step);
  }
  renderCalendar();
}

$('calPrev')?.addEventListener('click', () => shiftCalendar(-1));
$('calNext')?.addEventListener('click', () => shiftCalendar(1));
$('calPrevYear')?.addEventListener('click', () => jumpCalendarYear(-1));
$('calNextYear')?.addEventListener('click', () => jumpCalendarYear(1));

$('calTitle')?.addEventListener('click', () => {
  if (calView === 'days') calView = 'months';
  else if (calView === 'months') calView = 'years';
  else calView = 'days';
  renderCalendar();
});

$('calGrid').addEventListener('click', (e) => {
  const yearBtn = e.target.closest('[data-year]');
  if (yearBtn) {
    calCursor = new Date(Number(yearBtn.dataset.year), calCursor.getMonth(), 1);
    calView = 'months';
    renderCalendar();
    return;
  }
  const monthBtn = e.target.closest('[data-month]');
  if (monthBtn) {
    calCursor = new Date(calCursor.getFullYear(), Number(monthBtn.dataset.month), 1);
    calView = 'days';
    renderCalendar();
    return;
  }
  const btn = e.target.closest('.cal-day[data-iso]');
  if (!btn) return;
  tempDate = btn.dataset.iso;
  renderCalendar();
  // En prueba/vencimiento (form o modal +): al tocar el día ya cambia y cierra
  if (isExtDateTarget(fechaPickerTarget)) {
    applyExtDateFromTemp();
  }
});
$('fechaOk').addEventListener('click', () => {
  if (!tempDate) return toast('Elige una fecha');
  if (isExtDateTarget(fechaPickerTarget)) {
    applyExtDateFromTemp();
    return;
  }
  $('fecha').value = tempDate;
  $('fechaLabel').textContent = formatFecha(tempDate);
  closeModal('fechaModal');
  fechaPickerTarget = 'inspeccion';
  persistState();
  scheduleLivePdfRefresh();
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
  persistState();
  scheduleLivePdfRefresh();
});

document.querySelectorAll('[data-close]').forEach((el) => {
  el.addEventListener('click', () => closeModal(el.getAttribute('data-close')));
});

$('confirmOk')?.addEventListener('click', () => settleConfirm(true));
$('confirmCancel')?.addEventListener('click', () => settleConfirm(false));
$('confirmBackdrop')?.addEventListener('click', () => settleConfirm(false));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('confirmModal') && !$('confirmModal').hidden) settleConfirm(false);
  closeFormatMenu();
});

/** Menú lateral de formatos QB-GH-FOR (hamburguesa). */
const FORMATOS = {
  '013': { code: 'QB-GH-FOR-013', title: 'Inspección Extintores', ready: true },
  '014': { code: 'QB-GH-FOR-014', title: 'Duchas de emergencia', ready: true },
  '015': { code: 'QB-GH-FOR-015', title: 'Lavaojos portátil de emergencia', ready: true },
  '016': { code: 'QB-GH-FOR-016', title: 'Kit antiderrame', ready: true },
  '017': { code: 'QB-GH-FOR-017', title: 'Equipos de salvataje', ready: true },
  '018': { code: 'QB-GH-FOR-018', title: 'Luces de emergencia', ready: true },
  '019': { code: 'QB-GH-FOR-019', title: 'Detección de humo y panel de control', ready: true }
};

function closeFormatMenu() {
  const drawer = $('formatDrawer');
  const btn = $('formatMenuBtn');
  if (drawer) drawer.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('drawer-open');
}

function openFormatMenu() {
  const drawer = $('formatDrawer');
  const btn = $('formatMenuBtn');
  if (!drawer) return;
  drawer.hidden = false;
  if (btn) btn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('drawer-open');
}

function toggleFormatMenu() {
  const drawer = $('formatDrawer');
  if (!drawer) return;
  if (drawer.hidden) openFormatMenu();
  else closeFormatMenu();
}

function openSettingsScreen() {
  const screen = $('settingsScreen');
  if (!screen) return;
  closeFormatMenu();
  screen.hidden = false;
  document.body.classList.add('settings-open');
  setSettingsUpdateUi();
  refreshInstallUi();
  checkCloudVersion({ silent: true });
}

function closeSettingsScreen() {
  const screen = $('settingsScreen');
  if (screen) screen.hidden = true;
  document.body.classList.remove('settings-open');
}

async function selectFormato(code) {
  const fmt = FORMATOS[code];
  if (!fmt) return;
  closeFormatMenu();
  if (!fmt.ready) {
    await askConfirm({
      kicker: fmt.code,
      title: fmt.title,
      message: 'Este formato aún no está disponible en la app.',
      okText: 'Entendido',
      cancelText: 'Cerrar',
      warn: true,
      icon: '!'
    });
    return;
  }
  if (code === '013') {
    if (window.FormatosUI?.showExtintores) window.FormatosUI.showExtintores();
    else {
      const ext = $('extintoresMain');
      const fmt = $('formatoView');
      if (ext) ext.hidden = false;
      if (fmt) fmt.hidden = true;
    }
    toast(`${fmt.code} · Extintores`);
    return;
  }
  if (!window.FormatosUI || typeof window.FormatosUI.show !== 'function') {
    console.error('FormatosUI no cargó');
    toast('Error: no cargó el módulo de formatos. Borra caché en Ajustes.');
    return;
  }
  if (window.FormatosUI.show(code)) {
    toast(`Apartado ${fmt.code}`);
    return;
  }
  toast('No se pudo abrir el apartado');
}

/** Abre el visor PDF (también usado por FOR-014…019). */
window.openGeneratedPdf = async function openGeneratedPdf(result) {
  if (!result?.blob) return;
  lockPdfModal(5000);
  await openPdfPreview(result.blob, result.filename || 'formato.pdf', {
    resetScroll: true,
    resetZoom: true
  });
  ensurePdfModalOpen();
  toast('PDF listo');
};

$('formatMenuBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFormatMenu();
});
$('formatDrawerBackdrop')?.addEventListener('click', closeFormatMenu);
$('formatDrawerClose')?.addEventListener('click', async (e) => {
  e.stopPropagation();
  const ok = await askConfirm({
    kicker: 'Sesión',
    title: '¿Cerrar sesión?',
    message: 'Volverás a la pantalla de inicio.\nTu registro e información se conservan en este celular.',
    okText: 'Cerrar sesión',
    cancelText: 'Cancelar',
    warn: true,
    icon: '!'
  });
  if (!ok) return;
  closeFormatMenu();
  closeSettingsScreen();
  const splash = $('splash');
  const app = $('app');
  if (app) app.hidden = true;
  if (splash) {
    splash.hidden = false;
    splash.classList.remove('hide', 'gone');
  }
  window.scrollTo(0, 0);
  persistState();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      data.enteredApp = false;
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    }
  } catch (_) { /* */ }
  toast('Sesión cerrada');
});
$('openSettingsBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  openSettingsScreen();
});
$('settingsBackBtn')?.addEventListener('click', closeSettingsScreen);
$('formatMenuPanel')?.addEventListener('click', (e) => {
  const opt = e.target.closest('.nav-item[data-code]');
  if (!opt) return;
  e.stopPropagation();
  selectFormato(opt.getAttribute('data-code'));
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

function pdfWorkerSrc() {
  try {
    return new URL('vendor/pdf.worker.min.js', window.location.href).href;
  } catch (_) {
    return './vendor/pdf.worker.min.js';
  }
}

async function renderPdfToCanvases(blob, { resetZoom = true } = {}) {
  const stage = $('pdfStage');
  stage.innerHTML = '<p class="pdf-loading">Dibujando PDF…</p>';

  if (!window.pdfjsLib) {
    stage.innerHTML = '<p class="pdf-loading">No se pudo cargar el visor. Usa Descargar.</p>';
    return;
  }

  // Worker local (sin CDN) para que funcione offline
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc();

  const data = await blob.arrayBuffer();
  let loadingTask;
  try {
    loadingTask = window.pdfjsLib.getDocument({ data, useWorkerFetch: false, isEvalSupported: false });
    pdfDocProxy = await loadingTask.promise;
  } catch (err) {
    console.warn('PDF worker falló, reintento sin worker', err);
    // Fallback 100% offline: sin worker
    loadingTask = window.pdfjsLib.getDocument({ data, disableWorker: true });
    pdfDocProxy = await loadingTask.promise;
  }
  // Ancho casi al 100% del visor (hoja ajustada, sin franjas laterales grandes)
  pdfFitW = Math.max(300, ($('pdfViewport').clientWidth || 360) - 8);
  if (resetZoom) pdfZoom = 1;
  await redrawPdfPages();
}

function setPdfLiveStatus(text, kind = '') {
  const el = $('pdfLiveStatus');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('updating', kind === 'updating');
  el.classList.toggle('ok', kind === 'ok');
}

function isPdfModalOpen() {
  const modal = $('pdfModal');
  return Boolean(modal && !modal.hidden);
}

function setPdfBlob(blob, filename) {
  if (pdfBlobUrl) {
    try { URL.revokeObjectURL(pdfBlobUrl); } catch (_) { /* */ }
  }
  pdfBlob = blob || null;
  pdfBlobUrl = blob ? URL.createObjectURL(blob) : null;
  pdfFilename = filename || 'formato.pdf';
}

function ensurePdfModalOpen() {
  const modal = $('pdfModal');
  if (!modal) return;
  modal.hidden = false;
}
window.ensurePdfModalOpen = ensurePdfModalOpen;

function lockPdfModal(ms = 2500) {
  pdfClosingAllowed = false;
  pdfKeepOpenUntil = Date.now() + ms;
  ensurePdfModalOpen();
  setTimeout(() => {
    if (Date.now() >= pdfKeepOpenUntil) pdfClosingAllowed = true;
  }, ms + 50);
  // Reabrir si algo lo ocultó (navegación blob / descarga Android)
  setTimeout(ensurePdfModalOpen, 120);
  setTimeout(ensurePdfModalOpen, 400);
  setTimeout(ensurePdfModalOpen, 900);
}
window.lockPdfModal = lockPdfModal;

async function getCurrentPdfBlob() {
  if (pdfBlob) return pdfBlob;
  if (!pdfBlobUrl) return null;
  try {
    return await (await fetch(pdfBlobUrl)).blob();
  } catch (err) {
    console.warn(err);
    return null;
  }
}

/** Solo descarga el archivo (no abre compartir / WhatsApp). */
async function downloadCurrentPdf() {
  if (!pdfBlob && !pdfBlobUrl) {
    toast('No hay PDF para descargar');
    return false;
  }

  lockPdfModal(4000);

  const blob = await getCurrentPdfBlob();
  if (!blob) {
    toast('No hay PDF para descargar');
    ensurePdfModalOpen();
    return false;
  }

  const name = pdfFilename || 'formato.pdf';
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (_) { /* */ }
    }, 8000);
    toast('PDF descargado');
  } catch (err) {
    console.error(err);
    toast('No se pudo descargar');
    ensurePdfModalOpen();
    return false;
  }

  ensurePdfModalOpen();
  return true;
}

/** Enviar PDF por WhatsApp (compartir archivo). */
async function sharePdfWhatsApp() {
  if (!pdfBlob && !pdfBlobUrl) {
    toast('Genera el PDF primero');
    return false;
  }

  lockPdfModal(5000);

  const blob = await getCurrentPdfBlob();
  if (!blob) {
    toast('No hay PDF para enviar');
    ensurePdfModalOpen();
    return false;
  }

  const name = pdfFilename || 'inspeccion.pdf';
  const file = new File([blob], name, { type: 'application/pdf' });
  const text = 'Registro de inspección SSOMA QBerries';

  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name, text });
      toast('Elige WhatsApp para enviar el PDF');
      ensurePdfModalOpen();
      return true;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      ensurePdfModalOpen();
      return false;
    }
    console.warn(err);
  }

  // Fallback: descarga + abre WhatsApp
  await downloadCurrentPdf();
  try {
    window.open(
      'https://wa.me/?text=' + encodeURIComponent(text + ' (adjunta el PDF descargado)'),
      '_blank',
      'noopener'
    );
  } catch (_) { /* */ }
  toast('PDF descargado · ábrelo y envíalo por WhatsApp');
  ensurePdfModalOpen();
  return true;
}

async function openPdfPreview(blob, filename, { resetScroll = true, resetZoom = true } = {}) {
  setPdfBlob(blob, filename);
  const wasOpen = isPdfModalOpen();
  // Bloquear cierre automático al abrir (ghost click / SW reload / resize)
  lockPdfModal(3500);
  openModal('pdfModal');
  ensurePdfModalOpen();
  if (resetScroll || !wasOpen) {
    const vp = $('pdfViewport');
    if (vp) {
      vp.scrollTop = 0;
      vp.scrollLeft = 0;
    }
  }
  try {
    await renderPdfToCanvases(blob, { resetZoom: resetZoom || !wasOpen });
    setPdfLiveStatus('Listo', 'ok');
  } catch (err) {
    console.error(err);
    const stage = $('pdfStage');
    if (stage) stage.innerHTML = '<p class="pdf-loading">Error al dibujar. Usa Descargar u Abrir.</p>';
    setPdfLiveStatus('Error', '');
  }
  ensurePdfModalOpen();
  lockPdfModal(2000);
}

let livePdfTimer = null;
let livePdfBusy = false;
let livePdfQueued = false;
let pdfLiveSession = false; // tras el primer PDF, cada cambio regenera

async function regeneratePdfLive({ open = false, notify = false } = {}) {
  if (!registry.length) return null;
  if (!window.jspdf?.jsPDF) {
    if (open) toast('Librería PDF no cargó. Recarga la app (una vez con internet) e inténtalo.');
    return null;
  }
  if (typeof window.generateInspectionPDF !== 'function') {
    if (open) toast('Motor PDF no listo. Recarga la app.');
    return null;
  }
  const meta = metaInspeccion();
  if (!meta.responsable || !meta.cargo || !meta.fecha || !meta.hora) {
    if (open) toast('Completa responsable, cargo, fecha y hora');
    return null;
  }

  // Si hay generación en curso: encolar; si el usuario pidió abrir, esperar un poco
  if (livePdfBusy) {
    livePdfQueued = true;
    if (!open) return null;
    for (let i = 0; i < 40 && livePdfBusy; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (livePdfBusy) {
      toast('Ya se está generando el PDF…');
      return null;
    }
  }
  livePdfBusy = true;
  if (isPdfModalOpen() || open) setPdfLiveStatus('Actualizando…', 'updating');
  try {
    const result = await window.generateInspectionPDF({ meta, rows: registry, anomalias: ANOMALIAS });
    pdfLiveSession = true;
    const modalOpen = isPdfModalOpen();
    const shouldShow = open || modalOpen;
    if (shouldShow) {
      await openPdfPreview(result.blob, result.filename, {
        resetScroll: open && !modalOpen,
        resetZoom: open && !modalOpen
      });
    } else {
      setPdfBlob(result.blob, result.filename);
    }
    if (notify) toast('PDF listo');
    return result;
  } catch (err) {
    console.error(err);
    if (open || isPdfModalOpen()) setPdfLiveStatus('Error', '');
    throw err;
  } finally {
    livePdfBusy = false;
    if (livePdfQueued) {
      livePdfQueued = false;
      scheduleLivePdfRefresh();
    }
  }
}

function scheduleLivePdfRefresh() {
  if (!pdfLiveSession && !isPdfModalOpen()) return;
  if (!registry.length) return;
  clearTimeout(livePdfTimer);
  livePdfTimer = setTimeout(() => {
    regeneratePdfLive({ open: false }).catch(() => {});
  }, 320);
}

$('pdfZoomIn')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  pdfZoom = Math.min(5, Math.round((pdfZoom + 0.25) * 100) / 100);
  schedulePdfRedraw();
});
$('pdfZoomOut')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  pdfZoom = Math.max(0.5, Math.round((pdfZoom - 0.25) * 100) / 100);
  schedulePdfRedraw();
});

function closePdfModal() {
  if (!pdfClosingAllowed || Date.now() < pdfKeepOpenUntil) {
    ensurePdfModalOpen();
    return;
  }
  closeModal('pdfModal');
}

$('pdfCloseBtn')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  pdfClosingAllowed = true;
  pdfKeepOpenUntil = 0;
  closePdfModal();
});
// El fondo NUNCA cierra el PDF
$('pdfBackdrop')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
});
$('pdfModal')?.addEventListener('click', (e) => {
  // No cerrar por clics dentro del modal
  e.stopPropagation();
});

$('pdfDownload')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  downloadCurrentPdf().catch((err) => {
    console.error(err);
    ensurePdfModalOpen();
    toast('No se pudo descargar');
  });
});
$('pdfOpenTab')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!pdfBlobUrl) return toast('No hay PDF');
  lockPdfModal(1500);
  window.open(pdfBlobUrl, '_blank', 'noopener');
  ensurePdfModalOpen();
});

$('pdfWhatsApp')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sharePdfWhatsApp().catch((err) => {
    if (err && err.name === 'AbortError') {
      ensurePdfModalOpen();
      return;
    }
    console.error(err);
    ensurePdfModalOpen();
    toast('No se pudo enviar por WhatsApp');
  });
});

$('pdfBtn').addEventListener('click', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!registry.length) return toast('Agrega al menos un extintor');
  const meta = metaInspeccion();
  if (!meta.responsable || !meta.cargo) return toast('Completa responsable y cargo');
  if (!meta.fecha || !meta.hora) return toast('Completa fecha y hora');
  if (!window.jspdf?.jsPDF) return toast('PDF offline no listo. Abre la app una vez online y recarga.');
  // Sin confirm: evita ghost-click que cerraba el modal al generar
  try {
    $('pdfBtn').disabled = true;
    $('pdfBtn').textContent = 'Generando…';
    toast('Generando PDF…');
    lockPdfModal(5000);
    const result = await regeneratePdfLive({ open: true, notify: true });
    ensurePdfModalOpen();
    if (!result) toast('No se generó el PDF. Revisa fecha/hora y vuelve a intentar.');
  } catch (err) {
    console.error(err);
    toast('No se pudo generar el PDF');
  } finally {
    $('pdfBtn').disabled = registry.length === 0;
    $('pdfBtn').textContent = 'Generar PDF';
    ensurePdfModalOpen();
  }
});

function setSettingsStatus(text) {
  const el = $('settingsStatus');
  if (el) el.textContent = text;
}

function setSettingsUpdateUi() {
  const btn = $('settingsUpdateBtn');
  const sub = $('settingsUpdateSub');
  const dot = $('settingsUpdateDot');
  if (!btn || !sub) return;
  btn.classList.toggle('has-update', cloudHasUpdate);
  btn.classList.toggle('is-busy', updateBusy);
  if (updateBusy) {
    sub.textContent = 'Comprobando / actualizando…';
  } else if (cloudHasUpdate) {
    sub.textContent = `Hay cambios en la nube (v${cloudDataVersion})`;
  } else if (cloudDataVersion) {
    sub.textContent = `Al día · v${localDataVersion}`;
  } else {
    sub.textContent = 'Buscar cambios en la nube';
  }
  if (dot) dot.hidden = !cloudHasUpdate;
}

function applyCatalog(list, version, { quiet = false, skipCustomMerge = false } = {}) {
  if (!Array.isArray(list) || !list.length) throw new Error('Catálogo vacío');
  const merged = skipCustomMerge ? list.slice() : mergeCatalogWithCustom(list);
  catalog = merged;
  window.EXTINTORES = catalog;
  if (version) {
    localDataVersion = String(version);
    window.EXTINTORES_VERSION = localDataVersion;
    localStorage.setItem('qb_ext_data_version', localDataVersion);
  }
  // Cachea el catálogo base+locales para offline
  saveCatalogCache(catalog, localDataVersion);
  refreshTotal();
  fillSelect();
  const selected = Number($('extSelect')?.value || 0);
  if (selected) {
    const still = catalog.some((x) => Number(x.n) === selected);
    if (still) {
      if (quiet) {
        const ex = catalog.find((x) => Number(x.n) === selected);
        if (ex) {
          $('extSelectLabel').textContent = `Nº ${ex.n} · ${toUpperSafe(ex.area)}`;
          $('fCodigo').textContent = toUpperSafe(ex.codigo);
          $('fTipo').textContent = toUpperSafe(ex.tipo);
          $('fCapacidad').textContent = toUpperSafe(ex.capacidad);
          $('fArea').textContent = toUpperSafe(ex.area);
          $('fUbicacion').textContent = toUpperSafe(ex.ubicacion);
        }
      } else {
        selectExt(selected);
      }
    } else {
      $('extSelect').value = '';
      $('extSelectLabel').textContent = 'Seleccionar extintor…';
      $('extFields').hidden = true;
      $('anomSection').hidden = true;
    }
  }
  schedulePersist();
  syncLocalExtBtns();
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
    if (!silent) setSettingsStatus('Revisando nube…');
    const remote = await fetchCloudVersion();
    cloudDataVersion = remote.version || null;
    cloudHasUpdate = Boolean(cloudDataVersion && cloudDataVersion !== localDataVersion);
    setSettingsUpdateUi();
    if (cloudHasUpdate) {
      setSettingsStatus(`Actualización disponible · ${remote.updatedAt ? new Date(remote.updatedAt).toLocaleString('es-PE') : remote.version}`);
      if (!silent) toast('Hay información nueva en la nube');
    } else {
      setSettingsStatus(`Sin cambios · v${localDataVersion}`);
      if (!silent) toast('Todo al día');
    }
    return cloudHasUpdate;
  } catch (err) {
    console.warn('checkCloudVersion', err);
    setSettingsStatus('Sin conexión o nube no disponible');
    if (!silent) toast('No se pudo revisar la nube');
    return false;
  }
}

async function refreshAppShellCache() {
  const urls = [
    `./index.html?t=${Date.now()}`,
    `./css/styles.css?t=${Date.now()}`,
    `./js/app.js?t=${Date.now()}`,
    `./js/pdf.js?t=${Date.now()}`,
    `./js/data-extintores.js?t=${Date.now()}`,
    `./version.json?t=${Date.now()}`,
    `./manifest.webmanifest?t=${Date.now()}`
  ];
  await Promise.all(urls.map((u) => fetch(u, { cache: 'no-store' }).catch(() => null)));
}

async function updateFromCloud() {
  if (updateBusy) return;
  if (!navigator.onLine) {
    toast('Sin internet · no se puede actualizar');
    setSettingsStatus('Sin conexión');
    return;
  }
  updateBusy = true;
  const btn = $('settingsUpdateBtn');
  if (btn) btn.classList.add('is-busy');
  setSettingsUpdateUi();
  setSettingsStatus('Descargando de la nube…');
  try {
    const beforeFp = catalogFingerprint(catalog);
    const beforeVer = localDataVersion;

    const remote = await fetchCloudVersion();
    const text = await fetchCloudCatalogText();
    const parsed = parseCatalogScript(text);
    const nextVersion = parsed.version || remote.version || String(Date.now());

    applyCatalog(parsed.list, nextVersion, { quiet: true });
    cloudDataVersion = nextVersion;
    cloudHasUpdate = false;
    localStorage.setItem('qb_ext_last_sync', new Date().toISOString());

    await refreshAppShellCache();

    // Actualiza SW / caché de la app
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        try { await reg.update(); } catch (_) { /* */ }
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        else if (reg.installing) {
          reg.installing.addEventListener('statechange', () => {
            if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          });
        }
      }
    }

    const afterFp = catalogFingerprint(catalog);
    const changed = afterFp !== beforeFp || nextVersion !== beforeVer;

    setSettingsUpdateUi();
    setSettingsStatus(changed
      ? `Actualizado · v${localDataVersion} · ${catalog.length} ext.`
      : `Sincronizado · v${localDataVersion} · ${catalog.length} ext.`);
    toast(changed
      ? `Nube aplicada · ${catalog.length} extintores`
      : `Al día · ${catalog.length} extintores`);
    if (changed) {
      await notifyUser('QBerries · Catálogo', `Información actualizada · v${localDataVersion}`);
    }
    persistState();
    scheduleLivePdfRefresh();
  } catch (err) {
    console.error(err);
    setSettingsStatus('Error al actualizar. Revisa tu conexión.');
    toast('No se pudo actualizar la información');
  } finally {
    updateBusy = false;
    if (btn) btn.classList.remove('is-busy');
    setSettingsUpdateUi();
  }
}

async function clearAppCache() {
  const ok = await askConfirm({
    kicker: 'Ajustes',
    title: '¿Borrar caché?',
    message: 'Se limpia la caché de la app y se recarga.\nTu registro e información local se mantienen.',
    okText: 'Borrar',
    cancelText: 'Cancelar',
    warn: true,
    icon: '!'
  });
  if (!ok) return;

  setSettingsStatus('Borrando caché…');
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
    setSettingsStatus('Caché borrada · recargando…');
    toast('Caché borrada');
    setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.set('nocache', String(Date.now()));
      window.location.replace(url.toString());
    }, 350);
  } catch (err) {
    console.error(err);
    setSettingsStatus('No se pudo borrar la caché');
    toast('Error al borrar caché');
  }
}

function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || document.referrer.includes('android-app://');
}

function refreshInstallUi() {
  const splashBtn = $('installBtnSplash');
  const settingsBtn = $('settingsInstallBtn');
  const settingsSub = $('settingsInstallSub');
  const hint = $('installHint');
  const installed = isStandaloneApp();

  if (installed) {
    if (splashBtn) splashBtn.hidden = true;
    if (settingsBtn) settingsBtn.hidden = true;
    if (hint) hint.textContent = 'App instalada en este dispositivo';
    return;
  }

  if (deferredInstallPrompt) {
    if (splashBtn) splashBtn.hidden = false;
    if (settingsBtn) settingsBtn.hidden = false;
    if (settingsSub) settingsSub.textContent = 'Toca para instalar en Android';
    if (hint) hint.textContent = 'Listo para instalar como app';
  } else {
    if (splashBtn) splashBtn.hidden = true;
    if (settingsBtn) settingsBtn.hidden = false;
    if (settingsSub) settingsSub.textContent = 'Chrome → menú ⋮ → Instalar app';
    if (hint) hint.textContent = 'En Android (Chrome): menú ⋮ → Instalar app';
  }
}

async function promptInstallApp() {
  if (isStandaloneApp()) {
    toast('Ya está instalada como app');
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
    return;
  }
  toast('Usa Chrome → menú ⋮ → Instalar app');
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

$('settingsUpdateBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  updateFromCloud();
});
$('settingsCacheBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  clearAppCache();
});
$('settingsInstallBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  promptInstallApp();
});
$('installBtnSplash')?.addEventListener('click', () => {
  promptInstallApp();
});

function enterApp({ restoreScroll = false, scrollY = 0 } = {}) {
  const splash = $('splash');
  const app = $('app');
  if (app) app.hidden = false;
  if (splash) {
    splash.classList.add('hide');
    splash.hidden = true;
    // Ocultar de inmediato + gone (evita que el splash se vea encima del formulario)
    setTimeout(() => {
      splash.classList.add('gone');
      splash.hidden = true;
    }, 420);
  }
  if (restoreScroll) {
    requestAnimationFrame(() => window.scrollTo(0, Number(scrollY) || 0));
  } else {
    window.scrollTo(0, 0);
  }
  refreshIcons();
  setSettingsUpdateUi();
  checkCloudVersion({ silent: true });
  persistState();
}

$('startBtn').addEventListener('click', () => enterApp());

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

// Catálogo cacheado de la última sync en la nube (prioridad offline) + locales (+)
const cachedCatalog = loadCatalogCache();
if (cachedCatalog?.list?.length) {
  const cachedVer = String(cachedCatalog.version || '');
  const bundledVer = String(window.EXTINTORES_VERSION || '0');
  if (!cachedVer || cachedVer >= bundledVer || cachedCatalog.list.length >= catalog.length) {
    try {
      const baseCached = (cachedCatalog.list || []).filter((x) => !x._local);
      applyCatalog(baseCached.length ? baseCached : cachedCatalog.list, cachedVer || bundledVer, { quiet: true });
    } catch (_) { /* keep bundled */ }
  }
} else {
  applyCatalog(catalog, localDataVersion, { quiet: true });
}
refreshTotal();

markStandalone();
updateNetBadge();
syncObsCount();
resetAnoms();
const restored = restoreState();
renderRegistry();
const hasProgress = Boolean(
  restored && (
    (Array.isArray(restored.registry) && restored.registry.length) ||
    restored.meta?.responsable ||
    restored.meta?.cargo ||
    restored.draft?.extSelect ||
    restored.draft?.observaciones ||
    restored.enteredApp
  )
);
if (hasProgress) {
  const parts = [];
  if (registry.length) parts.push(`${registry.length} ext.`);
  if (restored.draft?.extSelect) parts.push(`Ext. Nº ${restored.draft.extSelect}`);
  toast(`Avance recuperado${parts.length ? ' · ' + parts.join(' · ') : ''}`);
  enterApp({
    restoreScroll: true,
    scrollY: restored.draft?.scrollY || 0
  });
}
enforceMobileOnly();
window.addEventListener('resize', enforceMobileOnly);
window.matchMedia('(display-mode: standalone)').addEventListener?.('change', markStandalone);
refreshIcons();
setSettingsUpdateUi();
refreshInstallUi();
persistState();

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let refreshing = false;
  const safeReload = () => {
    if (refreshing) return;
    // No recargar si el PDF está abierto (cerraba el modal al generar)
    if (isPdfModalOpen()) {
      setTimeout(safeReload, 2000);
      return;
    }
    refreshing = true;
    persistState();
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    safeReload();
  });
  navigator.serviceWorker.register('./sw.js')
    .then((reg) => {
      const askUpdate = () => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      };
      if (reg.waiting) askUpdate();
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            nw.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
      reg.update().catch(() => {});
      setInterval(() => reg.update().catch(() => {}), 60 * 1000);
    })
    .catch(() => {});
}

window.addEventListener('load', () => {
  setupServiceWorker();
  refreshInstallUi();
  // Revisa la nube en segundo plano (aunque aún esté en splash)
  checkCloudVersion({ silent: true });
  setInterval(() => checkCloudVersion({ silent: true }), 2 * 60 * 1000);
});
