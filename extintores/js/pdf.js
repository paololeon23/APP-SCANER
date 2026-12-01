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

/** Sí = ✓ · No = X · N/A = NA (celda roja) */
function mark(v) {
  if (v === 'Sí') return '✓';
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

function padRows(rows) {
  const byN = new Map();
  (rows || []).forEach((r) => {
    const n = Number(r.n);
    if (n >= 1 && n <= TOTAL_SLOTS) byN.set(n, r);
  });
  const out = [];
  for (let n = 1; n <= TOTAL_SLOTS; n++) {
    out.push(byN.has(n) ? { ...byN.get(n), n } : emptyRow(n));
  }
  return out;
}

/**
 * PDF VERTICAL A4 — 1 hoja: encabezado + 46 filas + pie oficial.
 * Sí=✓ · No=X · N/A=celda roja · Firma vacía
 */
window.generateInspectionPDF = async function generateInspectionPDF({ meta, rows, anomalias }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();  // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const m = 3.5;
  const usable = pageW - m * 2;

  let logo = null;
  let extImg = null;
  try { logo = await loadImg('assets/logo-qberries.png'); } catch (e) { console.warn(e); }
  try { extImg = await loadImg('assets/extintor.png'); } catch (e) { console.warn(e); }

  const allRows = padRows(rows);
  let y = m;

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
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const color = opts.color || [0, 0, 0];
    doc.setTextColor(color[0], color[1], color[2]);
    const raw = String(text ?? '');
    if (!raw) return;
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

  // Columnas compactas
  const leftW = [6.5, 9.5, 17.5, 23, 7, 8.5, 10.5, 10.5];
  const leftSum = leftW.reduce((a, b) => a + b, 0);
  const anomN = 17;
  const anomW = 2.45;
  const anomTotal = anomW * anomN;
  const estadoW = 11;
  const obsW = Math.max(9, usable - leftSum - anomTotal - estadoW);
  const colWs = [...leftW, ...Array(anomN).fill(anomW), estadoW, obsW];

  const drawHeader = () => {
    y = m;
    const hh = 11;
    const logoW = 18;
    const metaW = 40;
    const midW = usable - logoW - metaW;
    const logoSize = 8.5;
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
    doc.setFontSize(6);
    doc.text('FORMATO', m + logoW + midW / 2, y + 4.2, { align: 'center' });
    doc.setFontSize(7.8);
    doc.text('REGISTRO DE INSPECCIÓN DE EXTINTORES', m + logoW + midW / 2, y + 8.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.1);
    [
      'Código: QB-GH-FOR-013',
      'Versión: 01',
      'Fecha de Revisión: 12/05/2026',
      'Fecha de Aprobación: 12/05/2026',
      'Página: —'
    ].forEach((t, i) => doc.text(t, metaX + 1.1, y + 2.1 + i * 1.75));

    y += hh + 0.25;
  };

  const drawEmployerAndDetails = () => {
    cell(m, y, usable, 2.0, 'DATOS DEL EMPLEADOR', { bold: true, fill: true, center: true, size: 4.2 });
    y += 2.0;
    const eW = [usable * 0.22, usable * 0.12, usable * 0.28, usable * 0.26, usable * 0.12];
    rowCells(m, y, 1.9, eW, [
      'RAZÓN SOCIAL O DENOMINACIÓN SOCIAL', 'RUC',
      'DOMICILIO (Dirección, distrito, departamento, provincia)',
      'ACTIVIDAD ECONÓMICA', 'Nº TRABAJADORES'
    ], eW.map(() => ({ bold: true, size: 2.3, center: true, fill: true })));
    y += 1.9;
    rowCells(m, y, 2.9, eW, [
      'QBERRIES S.A.C.', '20610879943',
      'JR. BOLIVAR NRO. 634 LA LIBERTAD - TRUJILLO - TRUJILLO',
      'CULTIVO DE FRUTAS TROPICALES Y SUBTROPICALES',
      meta.trabajadores || '>=800'
    ], eW.map(() => ({ size: 3.0, center: true })));
    y += 2.9;

    cell(m, y, usable, 2.0, 'DETALLES DE LA INSPECCIÓN', { bold: true, fill: true, center: true, size: 4.2 });
    y += 2.0;
    const dW = [usable * 0.28, usable * 0.2, usable * 0.14, usable * 0.14, usable * 0.24];
    rowCells(m, y, 1.9, dW, ['RESPONSABLE DE LA INSPECCIÓN', 'CARGO', 'FECHA', 'HORA', 'FIRMA'],
      dW.map(() => ({ bold: true, size: 2.6, center: true, fill: true })));
    y += 1.9;
    rowCells(m, y, 2.9, dW, [meta.responsable, meta.cargo, meta.fecha, meta.hora, ''],
      dW.map(() => ({ size: 3.3, center: true })));
    y += 3.05;
  };

  const drawTableHead = () => {
    const topH = 1.85;
    const botH = 1.85;
    const h = topH + botH;
    fillRect(m, y, usable, h);
    strokeRect(m, y, usable, h);

    let x = m;
    const headers = [
      'N° EXT.', 'CÓDIGO', 'ÁREA', 'UBICACIÓN', 'TIPO', 'CAP.',
      'P. HIDRO', 'VENC.'
    ];
    headers.forEach((lab, i) => {
      putText(x, y, leftW[i], h, lab, { bold: true, size: 2.7, center: true });
      x += leftW[i];
      doc.line(x, y, x, y + h);
    });

    putText(x, y, anomTotal, topH, 'ANOMALÍAS', { bold: true, size: 3.5, center: true });
    doc.line(x, y + topH, x + anomTotal, y + topH);
    for (let i = 1; i <= anomN; i++) {
      putText(x + (i - 1) * anomW, y + topH, anomW, botH, String(i), { bold: true, size: 2.9, center: true });
      if (i < anomN) doc.line(x + i * anomW, y + topH, x + i * anomW, y + h);
    }
    x += anomTotal;
    doc.line(x, y, x, y + h);
    putText(x, y, estadoW, h, 'ESTADO', { bold: true, size: 2.9, center: true });
    x += estadoW;
    doc.line(x, y, x, y + h);
    putText(x, y, obsW, h, 'OBS.', { bold: true, size: 2.9, center: true });
    y += h;
  };

  const drawDataRow = (row, rowH) => {
    const texts = [
      row.n, row.codigo, row.area, row.ubicacion, row.tipo,
      row.capacidad, row.prueba, row.vencimiento
    ];
    const leftOpts = leftW.map((_, i) => ({
      size: i === 2 || i === 3 ? 2.6 : 2.8,
      center: true
    }));
    const anomOpts = [];
    for (let i = 1; i <= anomN; i++) {
      const mk = mark(row.anomalias?.[i]);
      texts.push(mk);
      if (mk === 'NA') {
        anomOpts.push({
          size: 2.6,
          center: true,
          bold: true,
          fill: true,
          fillRgb: [220, 0, 0],
          color: [255, 255, 255]
        });
      } else {
        anomOpts.push({ size: 3.2, center: true, bold: true });
      }
    }
    texts.push(row.estado || '');
    texts.push(row.observaciones || '');
    const allOpts = [
      ...leftOpts,
      ...anomOpts,
      { size: 2.7, center: true, bold: true },
      { size: 2.4, center: true }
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

  // Pie oficial compacto (reserva exacta)
  const FOOTER = {
    imgW: 34,
    imgH: 22,
    estadoH: 1.9,
    notesH: 4.4,
    respTitleH: 2.0,
    respLabH: 1.8,
    respValH: 4.2,
    gap: 0.55
  };
  const footerH =
    FOOTER.imgH + FOOTER.gap +
    FOOTER.estadoH + FOOTER.notesH + FOOTER.gap +
    FOOTER.respTitleH + FOOTER.respLabH + FOOTER.respValH + 0.3;

  const drawLegendAndFooter = () => {
    const legendTop = y;
    const imgW = FOOTER.imgW;
    const imgH = FOOTER.imgH;
    const headH = 2.0;
    const cols = 3;
    const perCol = Math.ceil(legendList.length / cols); // 6
    const bodyH = imgH - headH;
    const rowHLeg = bodyH / perCol;

    // Marco exterior completo: foto + tabla (cerrado como el formato)
    strokeRect(m, legendTop, usable, imgH);
    doc.line(m + imgW, legendTop, m + imgW, legendTop + imgH);

    // Foto de extintores
    if (extImg) {
      try {
        doc.addImage(extImg, 'PNG', m + 0.55, legendTop + 0.55, imgW - 1.1, imgH - 1.1);
      } catch (e) {
        console.warn('Extintor PDF', e);
      }
    }

    // Tabla ANOMALÍAS cerrada (header + celdas con líneas H/V)
    const legX = m + imgW;
    const legW = usable - imgW;
    const colW = legW / cols;

    fillRect(legX, legendTop, legW, headH);
    doc.setDrawColor(0);
    doc.setLineWidth(0.12);
    doc.line(legX, legendTop + headH, legX + legW, legendTop + headH);
    putText(legX, legendTop, legW, headH, 'ANOMALÍAS', { bold: true, center: true, size: 4.4 });

    // Verticales de columnas
    for (let c = 1; c < cols; c++) {
      doc.line(legX + c * colW, legendTop + headH, legX + c * colW, legendTop + imgH);
    }
    // Horizontales de filas (cierra cada celda)
    for (let r = 1; r < perCol; r++) {
      const ly = legendTop + headH + r * rowHLeg;
      doc.line(legX, ly, legX + legW, ly);
    }

    // Texto por celda
    for (let i = 0; i < perCol * cols; i++) {
      const col = Math.floor(i / perCol);
      const row = i % perCol;
      const cx = legX + col * colW;
      const cy = legendTop + headH + row * rowHLeg;
      const text = legendList[i] ? `${i + 1}. ${legendList[i]}` : '';
      if (!text) continue;
      putText(cx, cy, colW, rowHLeg, text, { size: 2.85, center: false, bold: false });
    }

    y = legendTop + imgH + FOOTER.gap;

    // ESTADO (*)
    cell(m, y, usable, FOOTER.estadoH, 'ESTADO (*)', { bold: true, fill: true, size: 4.0 });
    y += FOOTER.estadoH;
    strokeRect(m, y, usable, FOOTER.notesH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(3.4);
    doc.setTextColor(0);
    const notes = [
      'Operativo: Cuando la anomalía no interviene en su funcionamiento como la N°1, N°8 y otros como aquello relacionado con la señalética.',
      'Inoperativo: Todas las anomalías no descritas en operativa.'
    ];
    let ny = y + 1.45;
    notes.forEach((n) => {
      const lines = doc.splitTextToSize(n, usable - 2);
      doc.text(lines, m + 0.9, ny);
      ny += lines.length * 1.55 + 0.25;
    });
    y += FOOTER.notesH + FOOTER.gap;

    // RESPONSABLE DEL REGISTRO
    cell(m, y, usable, FOOTER.respTitleH, 'RESPONSABLE DEL REGISTRO', {
      bold: true, fill: true, center: true, size: 4.2
    });
    y += FOOTER.respTitleH;
    const rW = [usable * 0.34, usable * 0.24, usable * 0.18, usable * 0.24];
    rowCells(m, y, FOOTER.respLabH, rW, ['APELLIDOS Y NOMBRES', 'CARGO', 'FECHA', 'FIRMA'],
      rW.map(() => ({ bold: true, size: 2.9, center: true, fill: true })));
    y += FOOTER.respLabH;
    rowCells(m, y, FOOTER.respValH, rW, [meta.responsable, meta.cargo, meta.fecha, ''],
      rW.map(() => ({ size: 3.8, center: true })));
  };

  // UNA SOLA HOJA
  drawHeader();
  drawEmployerAndDetails();
  drawTableHead();

  const tableTop = y;
  const bottomLimit = pageH - m - footerH;
  // Filas bajas y uniformes para que entre el pie completo
  const rowH = Math.max(2.55, (bottomLimit - tableTop) / TOTAL_SLOTS);
  // Si el cálculo diera de más y empujara el pie, forzar al espacio exacto
  const fitRowH = (bottomLimit - tableTop) / TOTAL_SLOTS;
  const finalRowH = Math.min(rowH, fitRowH);

  allRows.forEach((row) => drawDataRow(row, finalRowH));
  drawLegendAndFooter();

  // Página 01 de 01 (meta header)
  const metaW = 40;
  const metaX = m + usable - metaW;
  const pageY = m + 2.1 + 4 * 1.75;
  doc.setPage(1);
  doc.setFillColor(255, 255, 255);
  doc.rect(metaX + 1.0, pageY - 1.9, metaW - 2.4, 2.6, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.1);
  doc.setTextColor(0);
  doc.text('Página: 01 de 01', metaX + 1.1, pageY);

  const filename = `QB-GH-FOR-013_Inspeccion_Extintores_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
  return {
    blob: doc.output('blob'),
    dataUrl: doc.output('datauristring'),
    filename
  };
};
