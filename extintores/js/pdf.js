'use strict';

const TOTAL_SLOTS = 46;

async function loadImg(path) {
  const url = new URL(path, window.location.href).href;
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        resolve(c.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error(`No se pudo cargar ${url}`));
    img.src = url;
  });
}

/** Sí = check · No = X · N/A = NA (celda roja) */
function mark(v) {
  if (v === 'Sí') return 'CHK'; // se dibuja con ZapfDingbats (Helvetica no tiene ✓)
  if (v === 'No') return 'X';
  if (v === 'N/A') return 'NA';
  return '';
}

function emptyRow(n) {
  return {
    n: n || '', codigo: '', area: '', ubicacion: '', tipo: '',
    capacidad: '', prueba: '', vencimiento: '',
    anomalias: {}, estado: '', observaciones: ''
  };
}

/** Rellena exactamente `count` filas desde startN (hoja 1 = 1..46, hoja 2 = 47..92…). */
function padRowsRange(rows, startN, count) {
  const endN = startN + count - 1;
  const byN = new Map();
  (rows || []).forEach((r) => {
    const n = Number(r.n);
    if (n >= startN && n <= endN) byN.set(n, r);
  });
  const out = [];
  for (let n = startN; n <= endN; n++) {
    out.push(byN.has(n) ? { ...byN.get(n), n } : emptyRow(n));
  }
  return out;
}

function padRows(rows) {
  return padRowsRange(rows, 1, TOTAL_SLOTS);
}

function pageCountForRows(rows) {
  let highest = TOTAL_SLOTS;
  (rows || []).forEach((r) => {
    const n = Number(r.n);
    if (Number.isFinite(n) && n > highest) highest = n;
  });
  return Math.max(1, Math.ceil(highest / TOTAL_SLOTS));
}

function pageLabelText(page, total) {
  const p = String(page).padStart(2, '0');
  const t = String(total).padStart(2, '0');
  return `Página: ${p} de ${t}`;
}

/**
 * PDF VERTICAL A4 — hoja 1 idéntica (46 filas).
 * Si hay Nº > 46, agrega hojas copia (47–92, …) sin alterar el layout.
 * Sí=✓ · No=X · N/A=celda roja · Firma vacía
 */
window.generateInspectionPDF = async function generateInspectionPDF({ meta, rows, anomalias }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();  // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  // Laterales 6 mm; OBS un poco más ancha (sin exagerar).
  const mX = 6;
  const mY = 2.8;
  const m = mX; // alias horizontal (x de tablas)
  const usable = pageW - mX * 2;

  let logo = null;
  let extImg = null;
  try { logo = await loadImg('assets/logo-qberries.png'); } catch (e) { console.warn(e); }
  try { extImg = await loadImg('assets/extintor.png'); } catch (e) { console.warn(e); }

  const totalPages = pageCountForRows(rows);
  let y = mY;

  const strokeRect = (x, y0, w, h) => {
    doc.setDrawColor(0);
    doc.setLineWidth(0.12);
    doc.rect(x, y0, w, h);
  };
  const fillRect = (x, y0, w, h, rgb = [210, 210, 210]) => {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.rect(x, y0, w, h, 'F');
  };

  const putText = (x, y0, w, h, text, opts = {}) => {
    const size = opts.size || 5;
    const color = opts.color || [0, 0, 0];
    doc.setTextColor(color[0], color[1], color[2]);
    const raw = String(text ?? '');
    if (!raw) return;

    // Check real (✓) con ZapfDingbats — Helvetica no lo trae
    if (raw === 'CHK') {
      doc.setFont('zapfdingbats', 'normal');
      doc.setFontSize(Math.max(4.2, size * 1.0));
      const ty = y0 + h / 2 + size * 0.12;
      doc.text('4', x + w / 2, ty, { align: 'center' }); // '4' = ✔ en ZapfDingbats
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0);
      return;
    }

    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const pad = 0.28;
    const lines = doc.splitTextToSize(raw, Math.max(1.4, w - pad * 2));
    const lineH = size * 0.33;
    const maxLines = Math.max(1, Math.floor((h - 0.2) / lineH));
    const use = lines.slice(0, maxLines);
    let ty = y0 + (h - use.length * lineH) / 2 + lineH * 0.78;
    use.forEach((ln) => {
      if (opts.center) doc.text(ln, x + w / 2, ty, { align: 'center' });
      else doc.text(ln, x + pad, ty);
      ty += lineH;
    });
    doc.setTextColor(0);
  };

  const cell = (x, y0, w, h, text, opts = {}) => {
    if (opts.fill) fillRect(x, y0, w, h, opts.fillRgb);
    strokeRect(x, y0, w, h);
    putText(x, y0, w, h, text, opts);
  };

  const rowCells = (x0, y0, h, widths, texts, optsList = []) => {
    let x = x0;
    const totalW = widths.reduce((a, b) => a + b, 0);
    widths.forEach((w, i) => {
      const o = optsList[i] || {};
      if (o.fill) fillRect(x, y0, w, h, o.fillRgb || [210, 210, 210]);
      x += w;
    });
    strokeRect(x0, y0, totalW, h);
    x = x0;
    for (let i = 0; i < widths.length - 1; i++) {
      x += widths[i];
      doc.setDrawColor(0);
      doc.setLineWidth(0.12);
      doc.line(x, y0, x, y0 + h);
    }
    x = x0;
    widths.forEach((w, i) => {
      putText(x, y0, w, h, texts[i], optsList[i] || { center: true, size: 3.5 });
      x += w;
    });
  };

  // OBS un poco más ancha que el mínimo original, menos que el ajuste fuerte (28)
  const leftW = [7, 9.5, 18, 22, 7.5, 8.5, 10.5, 10.5];
  const leftSum = leftW.reduce((a, b) => a + b, 0);
  const anomN = 17;
  const estadoW = 11;
  const obsTarget = 18;
  const anomBudget = Math.max(36, usable - leftSum - estadoW - obsTarget);
  const anomW = Math.floor((anomBudget / anomN) * 100) / 100;
  const anomTotal = anomW * anomN;
  const obsW = Math.max(obsTarget, usable - leftSum - anomTotal - estadoW);
  const colWs = [...leftW, ...Array(anomN).fill(anomW), estadoW, obsW];
  // Corrige redondeo: el sobrante va SIEMPRE a OBS
  const colSum = colWs.reduce((a, b) => a + b, 0);
  if (Math.abs(colSum - usable) > 0.01) {
    colWs[colWs.length - 1] += (usable - colSum);
  }

  const drawHeader = () => {
    y = mY;
    const metaRows = 5;
    const metaRowH = 1.85;
    const hh = metaRows * metaRowH; // ~9.25 — más bajo
    const logoW = 16;
    const metaW = 42;
    const midW = usable - logoW - metaW;
    const logoSize = 7.2;
    const metaX = m + logoW + midW;

    strokeRect(m, y, usable, hh);
    doc.setDrawColor(0);
    doc.setLineWidth(0.15);
    doc.line(m + logoW, y, m + logoW, y + hh);
    doc.line(metaX, y, metaX, y + hh);

    if (logo) {
      try {
        doc.addImage(
          logo,
          'PNG',
          m + (logoW - logoSize) / 2,
          y + (hh - logoSize) / 2,
          logoSize,
          logoSize
        );
      } catch (e) {
        console.warn('Logo PDF', e);
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0);
    doc.setFontSize(6.2);
    doc.text('FORMATO', m + logoW + midW / 2, y + hh * 0.38, { align: 'center' });
    doc.setFontSize(8);
    doc.text('REGISTRO DE INSPECCIÓN DE EXTINTORES', m + logoW + midW / 2, y + hh * 0.72, { align: 'center' });

    // Meta: cada fila cerrada con línea (mini tabla)
    const metaLines = [
      'Código: QB-GH-FOR-013',
      'Versión: 01',
      'Fecha de Revisión: 12/05/2026',
      'Fecha de Aprobación: 12/05/2026',
      'Página: —'
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.2);
    metaLines.forEach((t, i) => {
      const ry = y + i * metaRowH;
      if (i > 0) {
        doc.setDrawColor(0);
        doc.setLineWidth(0.12);
        doc.line(metaX, ry, metaX + metaW, ry);
      }
      putText(metaX, ry, metaW, metaRowH, t, { size: 4.2, center: false, bold: false });
    });

    y += hh + 0.2;
  };

  const drawEmployerAndDetails = () => {
    cell(m, y, usable, 2.15, 'DATOS DEL EMPLEADOR', { bold: true, fill: true, center: true, size: 5.2 });
    y += 2.15;
    const eW = [usable * 0.22, usable * 0.12, usable * 0.28, usable * 0.26, usable * 0.12];
    rowCells(m, y, 2.05, eW, [
      'RAZÓN SOCIAL O DENOMINACIÓN SOCIAL', 'RUC',
      'DOMICILIO (Dirección, distrito, departamento, provincia)',
      'ACTIVIDAD ECONÓMICA', 'Nº TRABAJADORES'
    ], eW.map(() => ({ bold: true, size: 2.9, center: true, fill: true })));
    y += 2.05;
    rowCells(m, y, 3.1, eW, [
      'QBERRIES S.A.C.', '20610879943',
      'JR. BOLIVAR NRO. 634 LA LIBERTAD - TRUJILLO - TRUJILLO',
      'CULTIVO DE FRUTAS TROPICALES Y SUBTROPICALES',
      meta.trabajadores || '>=800'
    ], eW.map(() => ({ size: 3.6, center: true })));
    y += 3.1;

    cell(m, y, usable, 2.15, 'DETALLES DE LA INSPECCIÓN', { bold: true, fill: true, center: true, size: 5.2 });
    y += 2.15;
    // FIRMA más ancha y más alta (arriba); abajo de las 46 ya está bien
    const dW = [usable * 0.26, usable * 0.18, usable * 0.12, usable * 0.12, usable * 0.32];
    rowCells(m, y, 2.05, dW, ['RESPONSABLE DE LA INSPECCIÓN', 'CARGO', 'FECHA', 'HORA', 'FIRMA'],
      dW.map(() => ({ bold: true, size: 3.2, center: true, fill: true })));
    y += 2.05;
    rowCells(m, y, 7.2, dW, [meta.responsable, meta.cargo, meta.fecha, meta.hora, ''],
      dW.map(() => ({ size: 4.0, center: true })));
    y += 7.35;
  };

  const drawTableHead = () => {
    const topH = 2.0;
    const botH = 2.0;
    const h = topH + botH;
    fillRect(m, y, usable, h);
    strokeRect(m, y, usable, h);

    let x = m;
    const headers = [
      'N° EXT.', 'CÓDIGO', 'ÁREA', 'UBICACIÓN', 'TIPO', 'CAP.',
      'P. HIDRO', 'VENC.'
    ];
    headers.forEach((lab, i) => {
      putText(x, y, leftW[i], h, lab, { bold: true, size: 3.3, center: true });
      x += leftW[i];
      doc.line(x, y, x, y + h);
    });

    putText(x, y, anomTotal, topH, 'ANOMALÍAS', { bold: true, size: 4.2, center: true });
    doc.line(x, y + topH, x + anomTotal, y + topH);
    for (let i = 1; i <= anomN; i++) {
      putText(x + (i - 1) * anomW, y + topH, anomW, botH, String(i), { bold: true, size: 3.4, center: true });
      if (i < anomN) doc.line(x + i * anomW, y + topH, x + i * anomW, y + h);
    }
    x += anomTotal;
    doc.line(x, y, x, y + h);
    putText(x, y, estadoW, h, 'ESTADO', { bold: true, size: 3.5, center: true });
    x += estadoW;
    doc.line(x, y, x, y + h);
    putText(x, y, obsW, h, 'OBS.', { bold: true, size: 3.5, center: true });
    y += h;
  };

  const drawDataRow = (row, rowH) => {
    const texts = [
      row.n, row.codigo, row.area, row.ubicacion, row.tipo,
      row.capacidad, row.prueba, row.vencimiento
    ];
    // Solo data de las 46 filas (no encabezados): letra un poco más grande
    const leftOpts = leftW.map((_, i) => ({
      size: i === 2 || i === 3 ? 3.9 : 4.2,
      center: true
    }));
    const anomOpts = [];
    for (let i = 1; i <= anomN; i++) {
      const mk = mark(row.anomalias?.[i]);
      texts.push(mk);
      if (mk === 'NA') {
        anomOpts.push({
          size: 3.8,
          center: true,
          bold: true,
          fill: true,
          fillRgb: [220, 0, 0],
          color: [255, 255, 255]
        });
      } else {
        anomOpts.push({ size: 4.6, center: true, bold: true });
      }
    }
    texts.push(row.estado || '');
    texts.push(String(row.observaciones || '').slice(0, 22));
    const allOpts = [
      ...leftOpts,
      ...anomOpts,
      { size: 4.0, center: true, bold: true },
      { size: 3.7, center: true }
    ];
    rowCells(m, y, rowH, colWs, texts, allOpts);
    y += rowH;
  };

  const legendList = Array.isArray(anomalias) && anomalias.length
    ? anomalias
    : [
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

  // Pie igual al formato original (foto | ANOMALÍAS / ESTADO en 1 fila / RESPONSABLE)
  const FOOTER = {
    imgW: 38,
    imgH: 28,
    estadoH: 5.0, // más bajo: sin aire debajo del texto
    estadoLabelW: 22,
    respTitleH: 2.3,
    respLabH: 2.2,
    respValH: 9.5, // más alto para firmar
    gap: 0
  };
  const footerH =
    FOOTER.imgH +
    FOOTER.estadoH +
    FOOTER.respTitleH + FOOTER.respLabH + FOOTER.respValH + 0.2;

  const drawLegendAndFooter = () => {
    const legendTop = y;
    const imgW = FOOTER.imgW;
    const imgH = FOOTER.imgH;
    const headH = 2.3;
    const cols = 3;
    const perCol = 6; // 1-6 | 7-12 | 13-17
    const bodyH = imgH - headH;
    const rowHLeg = bodyH / perCol;
    const numW = 4.2; // columna angosta del número

    // Bloque superior: foto (izq) + tabla ANOMALÍAS (der)
    strokeRect(m, legendTop, usable, imgH);
    doc.setDrawColor(0);
    doc.setLineWidth(0.12);
    doc.line(m + imgW, legendTop, m + imgW, legendTop + imgH);

    if (extImg) {
      try {
        doc.addImage(extImg, 'PNG', m + 0.7, legendTop + 0.7, imgW - 1.4, imgH - 1.4);
      } catch (e) {
        console.warn('Extintor PDF', e);
      }
    }

    const legX = m + imgW;
    const legW = usable - imgW;
    // Cada bloque: [nº | texto]; 3 bloques cierran exacto a legW
    const blockW = legW / cols;
    const textW = blockW - numW;

    // Header ANOMALÍAS (cerrado)
    fillRect(legX, legendTop, legW, headH);
    strokeRect(legX, legendTop, legW, headH);
    putText(legX, legendTop, legW, headH, 'ANOMALÍAS', { bold: true, center: true, size: 5.4 });

    // Celdas cerradas una por una: nº + texto (hasta el borde derecho)
    for (let col = 0; col < cols; col++) {
      const blockX = legX + col * blockW;
      for (let row = 0; row < perCol; row++) {
        const i = col * perCol + row;
        const cy = legendTop + headH + row * rowHLeg;
        const nx = blockX;
        const tx = blockX + numW;

        // Celda número (cerrada)
        strokeRect(nx, cy, numW, rowHLeg);
        // Celda texto (cerrada)
        strokeRect(tx, cy, textW, rowHLeg);

        if (i < legendList.length) {
          putText(nx, cy, numW, rowHLeg, String(i + 1), {
            size: 3.4,
            center: true,
            bold: true
          });
          putText(tx, cy, textW, rowHLeg, legendList[i], {
            size: 3.05,
            center: false,
            bold: false
          });
        }
      }
    }
    // Marco exterior derecho/inferior de la tabla de anomalías (cierre total)
    strokeRect(legX, legendTop + headH, legW, bodyH);

    y = legendTop + imgH;

    // ESTADO (*): UNA sola fila — etiqueta izq + texto der (como el original)
    const estH = FOOTER.estadoH;
    const estLabW = FOOTER.estadoLabelW;
    fillRect(m, y, estLabW, estH);
    strokeRect(m, y, usable, estH);
    doc.line(m + estLabW, y, m + estLabW, y + estH);
    putText(m, y, estLabW, estH, 'ESTADO (*)', { bold: true, center: true, size: 5.0 });

    const noteX = m + estLabW;
    const noteW = usable - estLabW;
    const notes = [
      'Operativo: Cuando la anomalía no interviene en su funcionamiento como la N°1, N°8 y otros como aquello relacionado con la señalética.',
      'Inoperativo: Todas las anomalías no descritas en operativa.'
    ];
    // Texto centrado verticalmente en la celda (sin hueco abajo)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(3.7);
    doc.setTextColor(0);
    const noteLines = [];
    notes.forEach((n) => {
      noteLines.push(...doc.splitTextToSize(n, noteW - 2.0));
    });
    const lineH = 1.45;
    let ny = y + (estH - noteLines.length * lineH) / 2 + lineH * 0.85;
    noteLines.forEach((ln) => {
      doc.text(ln, noteX + 1.0, ny);
      ny += lineH;
    });
    y += estH;

    // RESPONSABLE DEL REGISTRO (igual al original)
    cell(m, y, usable, FOOTER.respTitleH, 'RESPONSABLE DEL REGISTRO', {
      bold: true, fill: true, center: true, size: 5.2
    });
    y += FOOTER.respTitleH;
    // Proporciones originales: nombres ~50%, cargo, fecha, firma
    const rW = [usable * 0.42, usable * 0.18, usable * 0.14, usable * 0.26];
    rowCells(m, y, FOOTER.respLabH, rW, ['APELLIDOS Y NOMBRES', 'CARGO', 'FECHA', 'FIRMA'],
      rW.map(() => ({ bold: true, size: 3.6, center: true, fill: true })));
    y += FOOTER.respLabH;
    rowCells(m, y, FOOTER.respValH, rW, [meta.responsable, meta.cargo, meta.fecha, ''],
      rW.map(() => ({ size: 4.6, center: true })));
  };

  // Hoja 1 = siempre el mismo layout 1–46.
  // Hojas extra = misma plantilla, solo cambian los Nº (47–92, …).
  const metaW = 42;
  const metaRowH = 1.85;
  const metaX = m + usable - metaW;
  const pageRowY = mY + 4 * metaRowH;

  for (let page = 1; page <= totalPages; page++) {
    if (page > 1) doc.addPage();
    const startN = (page - 1) * TOTAL_SLOTS + 1;
    const pageRows = padRowsRange(rows, startN, TOTAL_SLOTS);

    drawHeader();
    drawEmployerAndDetails();
    drawTableHead();

    const tableTop = y;
    const bottomLimit = pageH - mY - footerH;
    // Filas bajas y uniformes para que entre el pie completo (igual hoja 1)
    const rowH = Math.max(2.55, (bottomLimit - tableTop) / TOTAL_SLOTS);
    const fitRowH = (bottomLimit - tableTop) / TOTAL_SLOTS;
    const finalRowH = Math.min(rowH, fitRowH);

    pageRows.forEach((row) => drawDataRow(row, finalRowH));
    drawLegendAndFooter();

    doc.setPage(page);
    doc.setFillColor(255, 255, 255);
    doc.rect(metaX + 0.35, pageRowY + 0.15, metaW - 0.7, metaRowH - 0.3, 'F');
    putText(metaX, pageRowY, metaW, metaRowH, pageLabelText(page, totalPages), { size: 4.2, center: false });
  }

  const filename = `QB-GH-FOR-013_Inspeccion_Extintores_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
  return {
    blob: doc.output('blob'),
    dataUrl: doc.output('datauristring'),
    filename
  };
};
