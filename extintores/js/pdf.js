'use strict';

/** Filas por hoja — igual al formato oficial QB-GH-FOR-013 (horizontal). */
const TOTAL_SLOTS = 20;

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
  if (v === 'Sí') return 'CHK';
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
 * PDF HORIZONTAL A4 — idéntico al formato oficial QB-GH-FOR-013.
 * Coordenadas en puntos (pt) del PDF original.
 * 20 filas por hoja (1–20, 21–40, …).
 */
window.generateInspectionPDF = async function generateInspectionPDF({ meta, rows, anomalias }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();  // ~841.89
  const pageH = doc.internal.pageSize.getHeight(); // ~595.28

  // Márgenes y anchos del oficial
  const m = 45.3;
  const usable = 754.8; // 800.1 - 45.3

  let logo = null;
  let extImg = null;
  try { logo = await loadImg('assets/logo-formato.png'); } catch (_) {
    try { logo = await loadImg('assets/logo-qberries.png'); } catch (e) { console.warn(e); }
  }
  try { extImg = await loadImg('assets/extintor-formato.png'); } catch (_) {
    try { extImg = await loadImg('assets/extintor.png'); } catch (e) { console.warn(e); }
  }

  const totalPages = pageCountForRows(rows);
  let y = 14.1;

  const strokeRect = (x, y0, w, h) => {
    doc.setDrawColor(0);
    doc.setLineWidth(0.4);
    doc.rect(x, y0, w, h);
  };
  const fillRect = (x, y0, w, h, rgb = [210, 210, 210]) => {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.rect(x, y0, w, h, 'F');
  };

  const putText = (x, y0, w, h, text, opts = {}) => {
    const size = opts.size || 6;
    const color = opts.color || [0, 0, 0];
    doc.setTextColor(color[0], color[1], color[2]);
    const raw = String(text ?? '');
    if (!raw) return;

    if (raw === 'CHK') {
      doc.setFont('zapfdingbats', 'normal');
      doc.setFontSize(Math.max(7, size));
      const ty = y0 + h / 2 + size * 0.18;
      doc.text('4', x + w / 2, ty, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0);
      return;
    }

    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const pad = 1.0;
    const lines = doc.splitTextToSize(raw, Math.max(4, w - pad * 2));
    const lineH = size * 0.95;
    const maxLines = Math.max(1, Math.floor((h - 1) / lineH));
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
      doc.setLineWidth(0.4);
      doc.line(x, y0, x, y0 + h);
    }
    x = x0;
    widths.forEach((w, i) => {
      putText(x, y0, w, h, texts[i], optsList[i] || { center: true, size: 6 });
      x += w;
    });
  };

  // Columnas exactas del oficial (pt)
  const leftW = [37.0, 30.8, 50.0, 45.6, 36.1, 46.5, 58.2, 53.1];
  const leftSum = leftW.reduce((a, b) => a + b, 0); // 357.3 → x anom = 45.3+357.3 = 402.6
  const anomN = 17;
  const anomW = 12.26;
  const anomTotal = anomW * anomN; // 208.42
  const estadoW = 60.1;
  const obsW = usable - leftSum - anomTotal - estadoW;
  const colWs = [...leftW, ...Array(anomN).fill(anomW), estadoW, obsW];
  const colSum = colWs.reduce((a, b) => a + b, 0);
  if (Math.abs(colSum - usable) > 0.05) {
    colWs[colWs.length - 1] += (usable - colSum);
  }

  const metaW = 129.2;
  const logoW = 163.4;
  const midW = usable - logoW - metaW;
  const metaX = m + logoW + midW;
  const metaRowH = 7.95;

  const drawHeader = () => {
    y = 14.1;
    const hh = 39.76; // 53.87 - 14.11
    strokeRect(m, y, usable, hh);
    doc.setDrawColor(0);
    doc.setLineWidth(0.4);
    doc.line(m + logoW, y, m + logoW, y + hh);
    doc.line(metaX, y, metaX, y + hh);

    if (logo) {
      try {
        const lw = 118;
        const lh = 26;
        doc.addImage(logo, 'PNG', m + (logoW - lw) / 2, y + (hh - lh) / 2, lw, lh);
      } catch (e) {
        console.warn('Logo PDF', e);
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0);
    doc.setFontSize(11);
    doc.text('FORMATO', m + logoW + midW / 2, y + 16, { align: 'center' });
    doc.setFontSize(13);
    doc.text('REGISTRO DE INSPECCIÓN DE EXTINTORES', m + logoW + midW / 2, y + 32, { align: 'center' });

    const metaLines = [
      'Código: QB-GH-FOR-013',
      'Versión: 01',
      'Fecha de Revisión: 12/05/2026',
      'Fecha de Aprobación: 12/05/2026',
      'Página: —'
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    metaLines.forEach((t, i) => {
      const ry = y + i * metaRowH;
      if (i > 0) {
        doc.setDrawColor(0);
        doc.setLineWidth(0.35);
        doc.line(metaX, ry, metaX + metaW, ry);
      }
      putText(metaX, ry, metaW, metaRowH, t, { size: 7, center: false });
    });

    y = 53.87;
  };

  const drawEmployerAndDetails = () => {
    const titleH = 9.93; // 63.8 - 53.87
    cell(m, y, usable, titleH, 'DATOS DEL EMPLEADOR', {
      bold: true, fill: true, center: true, size: 8
    });
    y += titleH;

    const eW = [usable * 0.22, usable * 0.10, usable * 0.30, usable * 0.24, usable * 0.14];
    const eHeadH = 17.44; // 77.86-ish to values — use 14 for labels
    rowCells(m, y, 14.0, eW, [
      'RAZÓN SOCIAL O DENOMINACIÓN SOCIAL', 'RUC',
      'DOMICILIO (Dirección, distrito, departamento, provincia)',
      'ACTIVIDAD ECONÓMICA', 'Nº TRABAJADORES EN EL CENTRO LABORAL'
    ], eW.map(() => ({ bold: true, size: 5.2, center: true, fill: true })));
    y += 14.0;

    rowCells(m, y, 17.44, eW, [
      'QBERRIES S.A.C.', '20610879943',
      'JR. BOLIVAR NRO. 634 LA LIBERTAD - TRUJILLO - TRUJILLO',
      'CULTIVO DE FRUTAS TROPICALES Y SUBTROPICALES',
      meta.trabajadores || '>=800'
    ], eW.map(() => ({ size: 6.5, center: true })));
    y += 17.44;

    cell(m, y, usable, 9.93, 'DETALLES DE LA INSPECCIÓN', {
      bold: true, fill: true, center: true, size: 8
    });
    y += 9.93;

    const dW = [usable * 0.28, usable * 0.16, usable * 0.12, usable * 0.12, usable * 0.32];
    rowCells(m, y, 9.93, dW, ['RESPONSABLE DE LA INSPECCIÓN', 'CARGO', 'FECHA', 'HORA', 'FIRMA'],
      dW.map(() => ({ bold: true, size: 6.2, center: true, fill: true })));
    y += 9.93;

    // Firma alta como el oficial (~13.8 hasta table head)
    rowCells(m, y, 13.77, dW, [meta.responsable, meta.cargo, meta.fecha, meta.hora, ''],
      dW.map(() => ({ size: 8, center: true })));
    y += 13.77;
  };

  const drawTableHead = () => {
    const topH = 14.9;
    const botH = 24.1;
    const h = topH + botH; // ~39 → 128.93 to 167.91
    fillRect(m, y, usable, h);
    strokeRect(m, y, usable, h);

    let x = m;
    const headers = [
      ['N° DE', 'EXTINTOR'],
      ['CÓDIGO'],
      ['ÁREA'],
      ['UBICACIÓN'],
      ['TIPO'],
      ['CAPACIDAD'],
      ['PRUEBA', 'HIDROSTÁTICA', '(PRÓXIMA)'],
      ['FECHA DE', 'VENCIMIENTO']
    ];
    headers.forEach((parts, i) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(parts.length > 1 ? 5.4 : 6.2);
      const lineH = parts.length > 1 ? 6.0 : 7.2;
      let ty = y + (h - parts.length * lineH) / 2 + lineH * 0.8;
      parts.forEach((p) => {
        doc.text(p, x + leftW[i] / 2, ty, { align: 'center' });
        ty += lineH;
      });
      x += leftW[i];
      doc.line(x, y, x, y + h);
    });

    putText(x, y, anomTotal, topH, 'ANOMALÍAS', { bold: true, size: 8, center: true });
    doc.line(x, y + topH, x + anomTotal, y + topH);
    for (let i = 1; i <= anomN; i++) {
      putText(x + (i - 1) * anomW, y + topH, anomW, botH, String(i), {
        bold: true, size: 7, center: true
      });
      if (i < anomN) doc.line(x + i * anomW, y + topH, x + i * anomW, y + h);
    }
    x += anomTotal;
    doc.line(x, y, x, y + h);
    putText(x, y, estadoW, h, 'ESTADO (*)', { bold: true, size: 7, center: true });
    x += estadoW;
    doc.line(x, y, x, y + h);
    putText(x, y, obsW, h, 'OBSERVACIONES', { bold: true, size: 7, center: true });
    y += h;
  };

  const drawDataRow = (row, rowH) => {
    const texts = [
      row.n, row.codigo, row.area, row.ubicacion, row.tipo,
      row.capacidad, row.prueba, row.vencimiento
    ];
    const leftOpts = leftW.map((_, i) => ({
      size: i === 2 || i === 3 ? 5.8 : 6.8,
      center: true,
      bold: i === 0
    }));
    const anomOpts = [];
    for (let i = 1; i <= anomN; i++) {
      const mk = mark(row.anomalias?.[i]);
      texts.push(mk);
      if (mk === 'NA') {
        anomOpts.push({
          size: 6,
          center: true,
          bold: true,
          fill: true,
          fillRgb: [220, 0, 0],
          color: [255, 255, 255]
        });
      } else {
        anomOpts.push({ size: 7.5, center: true, bold: true });
      }
    }
    texts.push(row.estado || '');
    texts.push(String(row.observaciones || '').slice(0, 22));
    const allOpts = [
      ...leftOpts,
      ...anomOpts,
      { size: 6.2, center: true, bold: true },
      { size: 5.8, center: true }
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
      'Tipo de recarga / N° parte / concentración del agente Ignifugo activo: NO IDENTIFICA',
      'Colgador: Ausente / inadecuado',
      'Sin pasador y/o precinto de seguridad',
      'Manómetro con presión inadecuada / dañado',
      'Manija de acarreo y/o palanca de activación de cabezal / pistola : Dañada / ausente',
      'Manguera dañada / ausente',
      'Tobera, piton o pistola: Dañada / Ausente',
      'Abrazadera o sujetador de manguera: Inadecuado / dañada ausente',
      'Cilindro / botella / cartucho impulsador en mal estado',
      'Pintura deteriorada en: Cilindro / botella / cartucho / impulsor',
      'Otros (indicar)'
    ];

  const drawLegendAndFooter = () => {
    const legendTop = y;
    const imgW = 163.4;
    const imgH = 94.0; // ~421.7 to 515.7
    const headH = 8.5;
    const cols = 3;
    const perCol = 6;
    const bodyH = imgH - headH;
    const rowHLeg = bodyH / perCol;
    const numW = 14;

    strokeRect(m, legendTop, usable, imgH);
    doc.setDrawColor(0);
    doc.setLineWidth(0.4);
    doc.line(m + imgW, legendTop, m + imgW, legendTop + imgH);

    if (extImg) {
      try {
        doc.addImage(extImg, 'PNG', m + 4, legendTop + 4, imgW - 8, imgH - 8);
      } catch (e) {
        console.warn('Extintor PDF', e);
      }
    }

    const legX = m + imgW;
    const legW = usable - imgW;
    const blockW = legW / cols;
    const textW = blockW - numW;

    fillRect(legX, legendTop, legW, headH);
    strokeRect(legX, legendTop, legW, headH);
    putText(legX, legendTop, legW, headH, 'ANOMALÍAS', { bold: true, center: true, size: 8 });

    for (let col = 0; col < cols; col++) {
      const blockX = legX + col * blockW;
      for (let row = 0; row < perCol; row++) {
        const i = col * perCol + row;
        const cy = legendTop + headH + row * rowHLeg;
        strokeRect(blockX, cy, numW, rowHLeg);
        strokeRect(blockX + numW, cy, textW, rowHLeg);
        if (i < legendList.length) {
          putText(blockX, cy, numW, rowHLeg, String(i + 1), {
            size: 6, center: true, bold: true
          });
          putText(blockX + numW, cy, textW, rowHLeg, legendList[i], {
            size: 5.2, center: false
          });
        }
      }
    }
    strokeRect(legX, legendTop + headH, legW, bodyH);
    y = legendTop + imgH;

    // ESTADO (*)
    const estH = 23.7;
    const estLabW = 70;
    fillRect(m, y, estLabW, estH);
    strokeRect(m, y, usable, estH);
    doc.line(m + estLabW, y, m + estLabW, y + estH);
    putText(m, y, estLabW, estH, 'ESTADO (*)', { bold: true, center: true, size: 8 });

    const noteX = m + estLabW;
    const noteW = usable - estLabW;
    const notes = [
      'Operativo: Cuando la anomalía no interviene en su funcionamiento como la N°1, N°8 y otros como aquello relacionado con la señaletica.',
      'Inoperativo: Todas las anomalias no descritas en operativa.'
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(0);
    const noteLines = [];
    notes.forEach((n) => noteLines.push(...doc.splitTextToSize(n, noteW - 8)));
    const lineH = 7.2;
    let ny = y + (estH - noteLines.length * lineH) / 2 + lineH * 0.75;
    noteLines.forEach((ln) => {
      doc.text(ln, noteX + 4, ny);
      ny += lineH;
    });
    y += estH;

    // RESPONSABLE DEL REGISTRO
    cell(m, y, usable, 8.5, 'RESPONSABLE DEL REGISTRO', {
      bold: true, fill: true, center: true, size: 8
    });
    y += 8.5;
    const rW = [usable * 0.42, usable * 0.18, usable * 0.14, usable * 0.26];
    rowCells(m, y, 8.5, rW, ['APELLIDOS Y NOMBRES', 'CARGO', 'FECHA', 'FIRMA'],
      rW.map(() => ({ bold: true, size: 6.5, center: true, fill: true })));
    y += 8.5;
    rowCells(m, y, 21.5, rW, [meta.responsable, meta.cargo, meta.fecha, ''],
      rW.map(() => ({ size: 8, center: true })));
  };

  const pageRowY = 14.1 + 4 * metaRowH;

  for (let page = 1; page <= totalPages; page++) {
    if (page > 1) doc.addPage();
    const startN = (page - 1) * TOTAL_SLOTS + 1;
    const pageRows = padRowsRange(rows, startN, TOTAL_SLOTS);

    drawHeader();
    drawEmployerAndDetails();
    drawTableHead();

    const rowH = 12.2305; // oficial: 20 filas exactas
    pageRows.forEach((row) => drawDataRow(row, rowH));
    drawLegendAndFooter();

    doc.setPage(page);
    doc.setFillColor(255, 255, 255);
    doc.rect(metaX + 1, pageRowY + 0.5, metaW - 2, metaRowH - 1, 'F');
    putText(metaX, pageRowY, metaW, metaRowH, pageLabelText(page, totalPages), {
      size: 7, center: false
    });
  }

  const filename = `QB-GH-FOR-013_Inspeccion_Extintores_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
  return {
    blob: doc.output('blob'),
    dataUrl: doc.output('datauristring'),
    filename
  };
};

window.PDF_TOTAL_SLOTS = TOTAL_SLOTS;
