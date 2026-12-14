'use strict';

/**
 * UI de llenado para FOR-014…019 según formatos-spec.js
 * Minimiza taps: catálogo del fundo, defaults Sí/N/A, datalists.
 */
(function () {
  const STORE_PREFIX = 'qb_fmt_fill_';
  let activeCode = null;
  let state = { meta: {}, rows: [], checks: {} };

  const $ = (id) => document.getElementById(id);

  function toast(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  function askConfirm(opts) {
    if (typeof window.askConfirm === 'function') return window.askConfirm(opts);
    return Promise.resolve(true);
  }

  function spec(code) {
    return window.FORMATOS_SPEC?.[code] || null;
  }

  function catalog(code) {
    return window.FORMATOS_CATALOG?.[code] || [];
  }

  function storeKey(code) {
    return STORE_PREFIX + code;
  }

  function todayISO() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function loadState(code) {
    try {
      const raw = localStorage.getItem(storeKey(code));
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (Array.isArray(data.rows)) {
        data.rows.forEach((row) => {
          // Migrar ubicación única → area + detalle
          if (row.ubicacion && !row.area && !row.detalle) {
            row.detalle = row.ubicacion;
            delete row.ubicacion;
          }
          Object.keys(row || {}).forEach((k) => {
            if (k === 'obs' || k === 'area' || k === 'detalle' || k === 'ubicacion' || k === 'equipo') return;
            row[k] = normalizeMark(row[k]);
          });
        });
      }
      if (data.checks && typeof data.checks === 'object') {
        Object.keys(data.checks).forEach((k) => {
          if (data.checks[k]) data.checks[k].mark = normalizeMark(data.checks[k].mark);
        });
      }
      if (data.meta && data.meta.area) {
        const map = {
          'AREA DE FILTRADO': 'Área Filtrado',
          'ÁREA FILTRADO': 'Área Filtrado',
          'MODULO DE OFICINAS': 'Módulo de Oficinas',
          'MÓDULO DE OFICINAS': 'Módulo de Oficinas',
          'MODULO DE ALMACENES': 'Módulo de Almacén',
          'MÓDULO DE ALMACÉN': 'Módulo de Almacén',
          'MODULO DE ALMACEN': 'Módulo de Almacén'
        };
        const key = String(data.meta.area).trim().toUpperCase();
        if (map[data.meta.area] || map[key]) data.meta.area = map[data.meta.area] || map[key];
      }
      return data;
    } catch (_) { /* */ }
    return null;
  }

  function saveState() {
    if (!activeCode) return;
    try {
      localStorage.setItem(storeKey(activeCode), JSON.stringify(state));
    } catch (_) { /* */ }
  }

  function defaultMarkFor(c) {
    return c.defaultMark || 'Sí';
  }

  function emptyRow(s, item) {
    const row = { obs: '' };
    (s.rowFields || []).forEach((f) => {
      row[f.id] = f.type === 'select' ? (f.options?.[0] || '') : '';
    });
    (s.checks || []).forEach((c) => { row[c.id] = defaultMarkFor(c); });
    if (item) {
      if (item.area != null) row.area = item.area;
      if (item.detalle != null) row.detalle = item.detalle;
      if (item.defaults && typeof item.defaults === 'object') {
        Object.keys(item.defaults).forEach((k) => {
          row[k] = normalizeMark(item.defaults[k]) || item.defaults[k];
        });
      }
    }
    return row;
  }

  function applyMetaDefaults(s, meta) {
    const out = { ...(meta || {}) };
    (s.meta || []).forEach((m) => {
      if (out[m.id]) return;
      if (m.default != null) out[m.id] = m.default;
      else if (m.type === 'date') out[m.id] = todayISO();
      else out[m.id] = '';
    });
    return out;
  }

  function initChecklistDefaults(s) {
    const checks = {};
    (s.sections || []).forEach((sec) => {
      sec.items.forEach((_, i) => {
        checks[`${sec.id}_${i}`] = { mark: 'Sí', obs: '' };
      });
    });
    return checks;
  }

  function initState(code) {
    const s = spec(code);
    const saved = loadState(code);
    if (saved && typeof saved === 'object') {
      state = {
        meta: applyMetaDefaults(s, saved.meta || {}),
        rows: Array.isArray(saved.rows) ? saved.rows : [],
        checks: saved.checks || {}
      };
      if (s.type === 'checklist' && (!state.checks || !Object.keys(state.checks).length)) {
        state.checks = initChecklistDefaults(s);
      }
      if (s.type !== 'checklist' && (!state.rows || !state.rows.length)) {
        state.rows = [emptyRow(s)];
      }
    } else {
      state = {
        meta: applyMetaDefaults(s, {}),
        rows: [],
        checks: {}
      };
      if (s.type === 'checklist') {
        state.checks = initChecklistDefaults(s);
      } else {
        state.rows = [emptyRow(s)];
      }
    }
  }

  function markClass(v) {
    if (v === 'Sí' || v === 'C') return 'on-si';
    if (v === 'No' || v === 'NC') return 'on-no';
    if (v === 'N/A' || v === 'NA') return 'on-na';
    return '';
  }

  function normalizeMark(v) {
    if (v === 'C') return 'Sí';
    if (v === 'NC') return 'No';
    if (v === 'NA') return 'N/A';
    return v || '';
  }

  function markSeg(name, value) {
    const v = normalizeMark(value);
    return `
      <div class="choice mark-choice" data-mark-for="${name}">
        <button type="button" data-v="Sí" data-name="${name}" class="${v === 'Sí' ? 'on-si' : ''}">Sí</button>
        <button type="button" data-v="No" data-name="${name}" class="${v === 'No' ? 'on-no' : ''}">No</button>
        <button type="button" data-v="N/A" data-name="${name}" class="${v === 'N/A' ? 'on-na' : ''}">N/A</button>
      </div>`;
  }

  function catalogAreas(code) {
    const seen = new Set();
    const list = [];
    catalog(code).forEach((it) => {
      const a = (it.area || '').trim();
      if (a && !seen.has(a)) {
        seen.add(a);
        list.push(a);
      }
    });
    return list;
  }

  function catalogDetalles(code) {
    const seen = new Set();
    const list = [];
    catalog(code).forEach((it) => {
      const d = (it.detalle || '').trim();
      if (d && !seen.has(d)) {
        seen.add(d);
        list.push(d);
      }
    });
    return list;
  }

  function renderMeta(s) {
    return (s.meta || []).map((f) => {
      const val = state.meta[f.id] || '';
      if (f.type === 'textarea') {
        return `<label class="field full"><span>${f.label}</span><textarea class="upper-input fmt-meta" data-meta="${f.id}" rows="2" placeholder="${f.label}">${val}</textarea></label>`;
      }
      if (f.type === 'date') {
        return `<label class="field"><span>${f.label}</span><input class="fmt-meta" data-meta="${f.id}" type="date" value="${val}"></label>`;
      }
      if (f.type === 'select' || (f.id === 'area' && (f.options || catalogAreas(activeCode)).length)) {
        const optsList = f.options || catalogAreas(activeCode);
        const opts = optsList.map((a) =>
          `<option value="${a}" ${val === a ? 'selected' : ''}>${a}</option>`
        ).join('');
        const full = f.id === 'area' ? ' full' : '';
        return `<label class="field${full}"><span>${f.label}</span>
          <select class="fmt-meta" data-meta="${f.id}">
            <option value="">Seleccionar…</option>
            ${opts}
          </select></label>`;
      }
      if (f.id === 'fundo' || f.id === 'cargo') {
        const listId = `fmt-dl-${f.id}`;
        const suggestions = f.id === 'fundo'
          ? ['QBERRIES']
          : ['ASISTENTE SSOMA', 'SUPERVISOR SSOMA', 'COORDINADOR SSOMA'];
        return `<label class="field"><span>${f.label}</span>
          <input class="upper-input fmt-meta" data-meta="${f.id}" type="text" list="${listId}" value="${val}" placeholder="${f.label}">
          <datalist id="${listId}">${suggestions.map((x) => `<option value="${x}">`).join('')}</datalist>
        </label>`;
      }
      return `<label class="field"><span>${f.label}</span><input class="upper-input fmt-meta" data-meta="${f.id}" type="text" value="${val}" placeholder="${f.label}"></label>`;
    }).join('');
  }

  function renderSharedDatalists() {
    const areas = catalogAreas(activeCode);
    const dets = catalogDetalles(activeCode);
    if (!areas.length && !dets.length) return '';
    return `
      <datalist id="fmt-dl-area-${activeCode}">${areas.map((a) => `<option value="${a}">`).join('')}</datalist>
      <datalist id="fmt-dl-det-${activeCode}">${dets.map((d) => `<option value="${d}">`).join('')}</datalist>`;
  }

  function renderRowField(s, f, row, idx) {
    if (f.type === 'select') {
      const opts = (f.options || []).map((o) =>
        `<option value="${o}" ${row[f.id] === o ? 'selected' : ''}>${o}</option>`
      ).join('');
      return `<label class="field"><span>${f.label}</span><select class="fmt-row-field" data-row="${idx}" data-field="${f.id}">${opts}</select></label>`;
    }

    let listId = '';
    if (f.id === 'area') listId = `fmt-dl-area-${activeCode}`;
    else if (f.id === 'detalle') listId = `fmt-dl-det-${activeCode}`;

    return `<label class="field"><span>${f.label}</span>
      <input class="upper-input fmt-row-field" data-row="${idx}" data-field="${f.id}" type="text"
        value="${row[f.id] || ''}" placeholder="${f.label}" ${listId ? `list="${listId}"` : ''}>
    </label>`;
  }

  function renderRowCard(s, row, idx) {
    const fields = (s.rowFields || []).map((f) => renderRowField(s, f, row, idx)).join('');

    let lastGroup = null;
    const checks = (s.checks || []).map((c) => {
      let groupHtml = '';
      if (c.group && c.group !== lastGroup) {
        lastGroup = c.group;
        groupHtml = `<p class="fmt-group-label">${c.group}</p>`;
      }
      return `${groupHtml}<div class="fmt-check-row"><span class="fmt-check-lab">${c.label}</span>${markSeg(`r${idx}_${c.id}`, row[c.id] || '')}</div>`;
    }).join('');

    const obs = s.obs
      ? `<label class="field full"><span>Observaciones</span><input class="upper-input fmt-row-field" data-row="${idx}" data-field="obs" type="text" value="${row.obs || ''}" placeholder="Observaciones"></label>`
      : '';

    return `
      <article class="card fmt-row-card" data-row-idx="${idx}">
        <div class="card-head row-between">
          <div>
            <div class="card-title">Ítem N° ${idx + 1}</div>
            <p class="card-sub">Marque cada ítem: Sí, No o N/A</p>
          </div>
          <button type="button" class="icon-ext-btn icon-del-btn fmt-del-row" data-row="${idx}" aria-label="Quitar ítem" ${state.rows.length <= 1 ? 'hidden' : ''}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
        <div class="form-grid">${fields}</div>
        <div class="fmt-checks">${checks}</div>
        ${obs}
      </article>`;
  }

  function renderChecklist(s) {
    return (s.sections || []).map((sec) => {
      const items = sec.items.map((q, i) => {
        const key = `${sec.id}_${i}`;
        const item = state.checks[key] || { mark: '', obs: '' };
        return `
          <div class="fmt-check-item card" data-check-key="${key}">
            <p class="fmt-q">${q}</p>
            ${markSeg(`c_${key}`, item.mark || '')}
            <label class="field full"><span>Observaciones</span>
              <input class="upper-input fmt-check-obs" data-check-key="${key}" type="text" value="${item.obs || ''}" placeholder="Observaciones">
            </label>
          </div>`;
      }).join('');
      return `
        <section class="fmt-section">
          <h3 class="fmt-section-title">${sec.title}</h3>
          ${items}
        </section>`;
    }).join('');
  }

  function renderQuickBar(s) {
    const hasCat = catalog(activeCode).length > 0;
    const isTable = s.type !== 'checklist';
    return `
      <div class="fmt-quick-bar">
        ${hasCat && isTable ? `<button type="button" class="btn fmt-quick-btn" id="fmtLoadCatalog">Cargar puntos del fundo</button>` : ''}
        <button type="button" class="btn fmt-quick-btn primary" id="fmtMarkAllSi">Marcar todo Sí</button>
      </div>`;
  }

  function render() {
    const root = $('formatoView');
    if (!root || !activeCode) return;
    const s = spec(activeCode);
    if (!s) return;

    const legend = `Marque cada ítem: Sí, No o N/A`;
    let body = '';
    if (s.type === 'checklist') {
      body = renderChecklist(s);
    } else {
      body = state.rows.map((r, i) => renderRowCard(s, r, i)).join('');
      body += `
        <button type="button" class="btn fmt-add-row" id="fmtAddRow" ${state.rows.length >= s.maxRows ? 'disabled' : ''}>
          + Agregar ítem (${state.rows.length}/${s.maxRows})
        </button>`;
    }

    root.innerHTML = `
      <section class="fmt-apartado" aria-label="Apartado ${s.code}">
        <p class="fmt-apartado-code">${s.code}</p>
        <h2 class="fmt-apartado-title">${s.title}</h2>
        <p class="fmt-apartado-sub">Llena este apartado · luego Generar PDF</p>
      </section>
      <section class="card">
        <div class="card-head">
          <div class="card-title">Datos del responsable</div>
          <p class="card-sub">${legend}</p>
        </div>
        <div class="form-grid">${renderMeta(s)}</div>
        ${renderQuickBar(s)}
        ${s.note ? `<p class="fmt-note">${s.note}</p>` : ''}
      </section>
      ${renderSharedDatalists()}
      ${body}
      <section class="card">
        <button type="button" class="btn primary pdf-btn" id="fmtPdfBtn">Generar PDF · ${s.code}</button>
        <button type="button" class="btn fmt-clear-btn" id="fmtClearBtn">Vaciar este apartado</button>
      </section>`;
  }

  function collectFromDom() {
    document.querySelectorAll('.fmt-meta').forEach((el) => {
      state.meta[el.dataset.meta] = el.value || '';
    });
    document.querySelectorAll('.fmt-row-field').forEach((el) => {
      const i = Number(el.dataset.row);
      if (!state.rows[i]) return;
      state.rows[i][el.dataset.field] = el.value || '';
    });
    document.querySelectorAll('.fmt-check-obs').forEach((el) => {
      const key = el.dataset.checkKey;
      if (!state.checks[key]) state.checks[key] = { mark: '', obs: '' };
      state.checks[key].obs = el.value || '';
    });
  }

  function markAllSi() {
    const s = spec(activeCode);
    if (!s) return;
    collectFromDom();
    if (s.type === 'checklist') {
      Object.keys(state.checks).forEach((k) => {
        state.checks[k].mark = 'Sí';
      });
    } else {
      state.rows.forEach((row) => {
        (s.checks || []).forEach((c) => {
          row[c.id] = defaultMarkFor(c);
        });
      });
    }
    saveState();
    render();
    bind();
    toast('Marcado conforme (Sí → C en PDF)');
  }

  async function loadCatalogPoints() {
    const s = spec(activeCode);
    const items = catalog(activeCode);
    if (!s || !items.length) {
      toast('Sin catálogo para este formato');
      return;
    }
    collectFromDom();
    const hasData = state.rows.some((r) =>
      (r.area || r.detalle || r.obs || '').trim()
    );
    if (hasData) {
      const ok = await askConfirm({
        kicker: s.code,
        title: '¿Cargar puntos del fundo?',
        message: `Se reemplazarán los ${state.rows.length} ítems actuales por ${items.length} puntos del catálogo (ya marcados).`,
        okText: 'Cargar',
        cancelText: 'Cancelar'
      });
      if (!ok) return;
    }
    state.rows = items.slice(0, s.maxRows).map((it) => emptyRow(s, it));
    state.meta = applyMetaDefaults(s, state.meta);
    saveState();
    render();
    bind();
    toast(`${state.rows.length} puntos cargados`);
  }

  function bind() {
    const root = $('formatoView');
    if (!root) return;

    root.onchange = (e) => {
      const t = e.target;
      if (t.classList.contains('fmt-meta') || t.classList.contains('fmt-row-field') || t.classList.contains('fmt-check-obs')) {
        collectFromDom();
        saveState();
      }
    };
    root.oninput = root.onchange;

    root.onclick = async (e) => {
      const markBtn = e.target.closest('.mark-choice button');
      if (markBtn) {
        const name = markBtn.dataset.name;
        const mark = markBtn.dataset.v;
        const seg = markBtn.closest('.mark-choice');
        seg?.querySelectorAll('button').forEach((b) => {
          b.classList.remove('on-si', 'on-no', 'on-na');
          if (b === markBtn) b.classList.add(markClass(mark));
        });

        if (name.startsWith('r')) {
          const m = /^r(\d+)_(.+)$/.exec(name);
          if (m) {
            const idx = Number(m[1]);
            const field = m[2];
            if (state.rows[idx]) state.rows[idx][field] = mark;
          }
        } else if (name.startsWith('c_')) {
          const key = name.slice(2);
          if (!state.checks[key]) state.checks[key] = { mark: '', obs: '' };
          state.checks[key].mark = mark;
        }
        saveState();
        return;
      }

      if (e.target.closest('#fmtLoadCatalog')) {
        await loadCatalogPoints();
        return;
      }

      if (e.target.closest('#fmtMarkAllSi')) {
        markAllSi();
        return;
      }

      if (e.target.closest('#fmtAddRow')) {
        const s = spec(activeCode);
        if (!s || state.rows.length >= s.maxRows) return;
        collectFromDom();
        state.rows.push(emptyRow(s));
        saveState();
        render();
        bind();
        return;
      }

      const del = e.target.closest('.fmt-del-row');
      if (del) {
        const idx = Number(del.dataset.row);
        collectFromDom();
        if (state.rows.length <= 1) return;
        state.rows.splice(idx, 1);
        saveState();
        render();
        bind();
        return;
      }

      if (e.target.closest('#fmtClearBtn')) {
        const ok = await askConfirm({
          kicker: activeCode,
          title: '¿Vaciar formulario?',
          message: 'Se borrarán los datos de este formato en el celular.',
          okText: 'Vaciar',
          cancelText: 'Cancelar',
          danger: true
        });
        if (!ok) return;
        if (activeCode) initFresh(activeCode);
        render();
        bind();
        toast('Formulario vacío');
        return;
      }

      if (e.target.closest('#fmtPdfBtn')) {
        e.preventDefault();
        e.stopPropagation();
        collectFromDom();
        saveState();
        if (typeof window.lockPdfModal === 'function') window.lockPdfModal(5000);
        await generatePdf();
        if (typeof window.ensurePdfModalOpen === 'function') window.ensurePdfModalOpen();
      }
    };
  }

  function initFresh(code) {
    const s = spec(code);
    state = {
      meta: applyMetaDefaults(s, {}),
      rows: [],
      checks: {}
    };
    if (s.type === 'checklist') {
      state.checks = initChecklistDefaults(s);
    } else {
      state.rows = [emptyRow(s)];
    }
    localStorage.removeItem(storeKey(code));
  }

  async function generatePdf() {
    const s = spec(activeCode);
    if (!s) return;
    if (typeof window.generateFormatoPDF !== 'function') {
      toast('Generador PDF no disponible');
      return;
    }
    try {
      toast('Generando PDF…');
      const result = await window.generateFormatoPDF({
        code: activeCode,
        spec: s,
        meta: state.meta,
        rows: state.rows,
        checks: state.checks
      });
      if (!result?.blob) {
        toast('No se pudo generar el PDF');
        return;
      }
      if (typeof window.openGeneratedPdf === 'function') {
        window.openGeneratedPdf(result);
      } else {
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.filename || `${s.code}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        toast('PDF descargado');
      }
    } catch (err) {
      console.error(err);
      toast('Error al generar PDF');
    }
  }

  function syncMenu(code) {
    document.querySelectorAll('#formatMenuPanel .nav-item[data-code]').forEach((btn) => {
      const on = btn.getAttribute('data-code') === code;
      btn.classList.toggle('on', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function show(code) {
    const s = spec(code);
    if (!s) {
      console.warn('FORMATOS_SPEC sin código', code, window.FORMATOS_SPEC);
      return false;
    }
    activeCode = code;
    initState(code);
    const extMain = $('extintoresMain');
    const fmtView = $('formatoView');
    if (extMain) {
      extMain.hidden = true;
      extMain.setAttribute('aria-hidden', 'true');
    }
    if (fmtView) {
      fmtView.hidden = false;
      fmtView.removeAttribute('aria-hidden');
      fmtView.dataset.format = code;
      render();
      bind();
    }
    const title = $('topbarTitle');
    const codeEl = $('topbarCode');
    if (title) title.textContent = s.title;
    if (codeEl) codeEl.textContent = `${s.code} · 2026`;
    syncMenu(code);
    document.body.dataset.format = code;
    window.scrollTo(0, 0);
    return true;
  }

  function showExtintores() {
    activeCode = '013';
    const extMain = $('extintoresMain');
    const fmtView = $('formatoView');
    if (extMain) {
      extMain.hidden = false;
      extMain.removeAttribute('aria-hidden');
    }
    if (fmtView) {
      fmtView.hidden = true;
      fmtView.setAttribute('aria-hidden', 'true');
      fmtView.innerHTML = '';
      delete fmtView.dataset.format;
    }
    const title = $('topbarTitle');
    const codeEl = $('topbarCode');
    if (title) title.textContent = 'Inspección Extintores';
    if (codeEl) codeEl.textContent = 'QB-GH-FOR-013 · 2026';
    syncMenu('013');
    document.body.dataset.format = '013';
    window.scrollTo(0, 0);
  }

  function getActiveCode() {
    return activeCode || '013';
  }

  window.FormatosUI = { show, showExtintores, getActiveCode, saveState, collectFromDom };
})();
