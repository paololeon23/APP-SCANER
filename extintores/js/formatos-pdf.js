'use strict';

/**
 * Genera PDF de FOR-014…019 a partir del llenado (Sí/No/N/A → C/NC/NA en PDF).
 */
(function () {
  function toPdfMark(v) {
    if (v === 'Sí' || v === 'C') return 'C';
    if (v === 'No' || v === 'NC') return 'NC';
    if (v === 'N/A' || v === 'NA') return 'NA';
    return v || '';
  }
  async function loadLogo() {
    const paths = ['assets/logo-formato.png', 'assets/logo-qberries.png'];
    for (const path of paths) {
      try {
        const url = new URL(path, window.location.href).href;
        const dataUrl = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            resolve(c.toDataURL('image/png'));
          };
          img.onerror = reject;
          img.src = url;
        });
        return dataUrl;
      } catch (_) { /* next */ }
    }
    return null;
  }

  function drawHeader(doc, { code, title, version, pageLabel }, pageW, m) {
    const usable = pageW - m * 2;
    const hh = 42;
    const logoW = 90;
    const metaW = 140;
    const midW = usable - logoW - metaW;
    let y = m;

    doc.setDrawColor(0);
    doc.setLineWidth(0.5);
    doc.rect(m, y, usable, hh);
    doc.line(m + logoW, y, m + logoW, y + hh);
    doc.line(m + logoW + midW, y, m + logoW + midW, y + hh);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('FORMATO', m + logoW + midW / 2, y + 16, { align: 'center' });
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(title, midW - 8);
    doc.text(lines, m + logoW + midW / 2, y + 28, { align: 'center' });

    const metaX = m + logoW + midW;
    const meta = [
      `Código: ${code}`,
      `Versión: ${version || '01'}`,
      'Fecha de Revisión: 12/05/2026',
      'Fecha de Aprobación: 12/05/2026',
      pageLabel
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const rh = hh / meta.length;
    meta.forEach((t, i) => {
      const ry = y + i * rh;
      if (i) doc.line(metaX, ry, metaX + metaW, ry);
      doc.text(t, metaX + 3, ry + rh * 0.7);
    });

    return y + hh + 6;
  }

  function putCell(doc, x, y, w, h, text, opts = {}) {
    if (opts.fill) {
      doc.setFillColor(210, 210, 210);
      doc.rect(x, y, w, h, 'F');
    }
    doc.setDrawColor(0);
    doc.setLineWidth(0.35);
    doc.rect(x, y, w, h);
    const raw = String(text ?? '');
    if (!raw) return;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size || 7);
    doc.setTextColor(0);
    const lines = doc.splitTextToSize(raw, Math.max(4, w - 3));
    const lineH = (opts.size || 7) * 0.95;
    const max = Math.max(1, Math.floor((h - 2) / lineH));
    const use = lines.slice(0, max);
    let ty = y + (h - use.length * lineH) / 2 + lineH * 0.75;
    use.forEach((ln) => {
      if (opts.center) doc.text(ln, x + w / 2, ty, { align: 'center' });
      else doc.text(ln, x + 1.5, ty);
      ty += lineH;
    });
  }

  async function generateTablePDF({ code, spec, meta, rows }) {
    const { jsPDF } = window.jspdf;
    const landscape = spec.orientation !== 'portrait';
    const doc = new jsPDF({
      orientation: landscape ? 'landscape' : 'portrait',
      unit: 'pt',
      format: 'a4'
    });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const m = 28;
    const usable = pageW - m * 2;
    const logo = await loadLogo();

    let y = drawHeader(doc, {
      code: spec.code,
      title: spec.pdfTitle || spec.title,
      version: spec.version,
      pageLabel: 'Página: 01 de 01'
    }, pageW, m);

    if (logo) {
      try { doc.addImage(logo, 'PNG', m + 8, m + 8, 74, 26); } catch (_) { /* */ }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Cumple (C)  /  No cumple (NC)   /   No Aplica (NA)', m, y);
    y += 12;

    // Meta
    const metaLine = [
      `NOMBRES Y APELLIDOS: ${meta.nombres || '_______________'}`,
      `FECHA: ${meta.fecha || '__________'}`,
      `FUNDO: ${meta.fundo || meta.area || '__________'}`
    ].join('    ');
    doc.text(metaLine, m, y);
    y += 14;
    if (meta.accion) {
      const ac = doc.splitTextToSize(`ACCIÓN CORRECTIVA: ${meta.accion}`, usable);
      doc.text(ac, m, y);
      y += ac.length * 10 + 4;
    }

    const checks = spec.checks || [];
    const locFields = (spec.rowFields || []).filter((f) =>
      f.col || f.id === 'ubicacion' || f.id === 'equipo' || f.id === 'area' || f.id === 'detalle'
    );
    const colLabels = [
      'N°',
      ...locFields.map((f) => (f.id === 'area' ? 'ÁREA' : f.id === 'detalle' ? 'UBICACIÓN' : f.label)),
      ...checks.map((c) => c.label),
      ...(spec.obs ? ['OBS.'] : [])
    ];
    const nCols = colLabels.length;
    const nW = 18;
    const locCount = locFields.length;
    // Más ancho a área/ubicación; checks y obs más angostos
    const locBudget = Math.min(usable * 0.34, 160);
    const locW = locCount ? locBudget / locCount : 0;
    const obsW = spec.obs ? 52 : 0;
    const checkBudget = usable - nW - locBudget - obsW;
    const checkW = checks.length ? checkBudget / checks.length : 0;
    const widths = [nW, ...Array(locCount).fill(locW), ...Array(checks.length).fill(checkW)];
    if (spec.obs) widths.push(obsW);

    const headH = 30;
    let x = m;
    colLabels.forEach((lab, i) => {
      putCell(doc, x, y, widths[i], headH, lab, { fill: true, bold: true, size: 5.2, center: true });
      x += widths[i];
    });
    y += headH;

    // Solo filas con datos (sin rellenar hasta maxRows)
    const filled = (rows || []).filter((r) =>
      r && (r.area || r.detalle || r.ubicacion || r.equipo || r.obs ||
        checks.some((c) => r[c.id]))
    );
    const padded = filled.length ? filled : [{}];
    const bottom = pageH - m - 50;
    const rowH = Math.min(16, Math.max(9, (bottom - y) / padded.length));

    padded.forEach((row, idx) => {
      const vals = [String(idx + 1)];
      locFields.forEach((f) => vals.push(row[f.id] || ''));
      checks.forEach((c) => vals.push(toPdfMark(row[c.id] || '')));
      if (spec.obs) vals.push(row.obs || '');

      x = m;
      vals.forEach((v, i) => {
        const isLoc = i >= 1 && i <= locCount;
        putCell(doc, x, y, widths[i], rowH, v, {
          size: isLoc ? 5.5 : (i === 0 ? 6.5 : 6),
          center: !isLoc,
          bold: i === 0
        });
        x += widths[i];
      });
      y += rowH;
    });

    y += 10;
    doc.setFontSize(7);
    if (spec.note) {
      const note = doc.splitTextToSize(`NOTA: ${spec.note}`, usable);
      doc.text(note, m, y);
      y += note.length * 8 + 8;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('RESPONSABLE DE INSPECCIÓN', m, y);
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.text(`FIRMA: ______________________    FECHA: ${meta.fecha || '__________'}`, m, y);

    const filename = `${spec.code}_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
    return { blob: doc.output('blob'), dataUrl: doc.output('datauristring'), filename };
  }

  async function generateChecklistPDF({ code, spec, meta, checks }) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const m = 28;
    const usable = pageW - m * 2;
    const logo = await loadLogo();

    let y = drawHeader(doc, {
      code: spec.code,
      title: spec.pdfTitle || spec.title,
      version: spec.version || '01',
      pageLabel: 'Página: 01 de 01'
    }, pageW, m);

    if (logo) {
      try { doc.addImage(logo, 'PNG', m + 8, m + 8, 74, 26); } catch (_) { /* */ }
    }

    // ÁREA + FUNDO
    const metaH = 18;
    putCell(doc, m, y, usable * 0.62, metaH, `ÁREA: ${(meta.area || '').toUpperCase() || '__________'}`, { size: 8, bold: true, center: false });
    putCell(doc, m + usable * 0.62, y, usable * 0.38, metaH, `FUNDO: ${(meta.fundo || '').toUpperCase() || '__________'}`, { size: 8, bold: true, center: false });
    y += metaH + 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Cumple (C)  /  No cumple (NC)   /   No Aplica (NA)', m, y);
    y += 10;

    const colItem = usable * 0.62;
    const colMark = usable * 0.12;
    const colObs = usable * 0.26;
    const itemCount = (spec.sections || []).reduce((n, sec) => n + sec.items.length, 0);
    const footerReserve = 110;
    const sectionOverhead = (spec.sections || []).length * 28;
    const avail = pageH - m - y - footerReserve - sectionOverhead;
    const rowH = Math.min(20, Math.max(14, avail / Math.max(1, itemCount)));

    (spec.sections || []).forEach((sec) => {
      if (y > pageH - footerReserve - 40) {
        doc.addPage();
        y = m;
      }
      putCell(doc, m, y, usable, 14, sec.title, { fill: true, bold: true, size: 7.5, center: false });
      y += 14;
      putCell(doc, m, y, colItem, 12, 'ÍTEM', { fill: true, bold: true, size: 6.5, center: true });
      putCell(doc, m + colItem, y, colMark, 12, 'CUMPLIMIENTO', { fill: true, bold: true, size: 5.5, center: true });
      putCell(doc, m + colItem + colMark, y, colObs, 12, 'OBSERVACIONES', { fill: true, bold: true, size: 6.5, center: true });
      y += 12;

      sec.items.forEach((q, i) => {
        const key = `${sec.id}_${i}`;
        const item = checks[key] || { mark: '', obs: '' };
        if (y + rowH > pageH - m - 90) {
          doc.addPage();
          y = m;
        }
        putCell(doc, m, y, colItem, rowH, q, { size: 6.2, center: false });
        putCell(doc, m + colItem, y, colMark, rowH, toPdfMark(item.mark || ''), { size: 9, center: true, bold: true });
        putCell(doc, m + colItem + colMark, y, colObs, rowH, item.obs || '', { size: 6, center: false });
        y += rowH;
      });
      y += 4;
    });

    if (y > pageH - 100) {
      doc.addPage();
      y = m;
    }
    putCell(doc, m, y, usable, 14, 'DATOS DEL RESPONSABLE DE INSPECCIÓN', { fill: true, bold: true, size: 7.5, center: true });
    y += 14;
    const rw = [usable * 0.38, usable * 0.22, usable * 0.2, usable * 0.2];
    ['APELLIDOS Y NOMBRES', 'CARGO', 'FECHA', 'FIRMA'].forEach((lab, i) => {
      const x = m + rw.slice(0, i).reduce((a, b) => a + b, 0);
      putCell(doc, x, y, rw[i], 11, lab, { fill: true, bold: true, size: 6, center: true });
    });
    y += 11;
    const vals = [meta.nombres || '', meta.cargo || '', meta.fecha || '', ''];
    vals.forEach((v, i) => {
      const x = m + rw.slice(0, i).reduce((a, b) => a + b, 0);
      putCell(doc, x, y, rw[i], 24, v, { size: 8, center: true });
    });
    y += 28;
    putCell(doc, m, y, usable, 11, 'ACCIÓN CORRECTIVA', { fill: true, bold: true, size: 6.5, center: false });
    y += 11;
    putCell(doc, m, y, usable, 22, meta.accion || '', { size: 7.5, center: false });

    const filename = `${spec.code}_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
    return { blob: doc.output('blob'), dataUrl: doc.output('datauristring'), filename };
  }

  window.generateFormatoPDF = async function generateFormatoPDF(payload) {
    const { spec } = payload;
    if (!spec) throw new Error('Sin especificación de formato');
    if (spec.type === 'checklist') return generateChecklistPDF(payload);
    return generateTablePDF(payload);
  };
})();
