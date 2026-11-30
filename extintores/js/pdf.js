'use strict';

const PDF_ROWS = 20;

async function loadImg(path) {
  const res = await fetch(path);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function mark(v) {
  if (v === 'Sí') return 'X';
  if (v === 'N/A') return 'NA';
  return '';
}

function emptyRow() {
  return {
    n: '', codigo: '', area: '', ubicacion: '', tipo: '',
    capacidad: '', prueba: '', vencimiento: '',
    anomalias: {}, estado: '', observaciones: ''
  };
}

function padRows(rows) {
  const out = [...rows];
  const target = Math.max(PDF_ROWS, Math.ceil(Math.max(out.length, 1) / PDF_ROWS) * PDF_ROWS);
  while (out.length < target) out.push(emptyRow());
  return out;
}

/**
 * Genera PDF landscape QB-GH-FOR-013 con 20 filas fijas por bloque.
 * @returns {{ blob: Blob, dataUrl: string, filename: string }}
 */
window.generateInspectionPDF = async function generateInspectionPDF({ meta, rows, anomalias }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const m = 5.5;
  const usable = pageW - m * 2;

  let logo = null;
  let extImg = null;
  try { logo = await loadImg('assets/logo-qberries.png'); } catch { /* */ }
  try { extImg = await loadImg('assets/extintor.png'); } catch { /* */ }

  const allRows = padRows(rows);

  const rect = (x, y, w, h, fill = false) => {
    doc.setDrawColor(0);
    doc.setLineWidth(0.2);
    if (fill) {
      doc.setFillColor(210, 210, 210);
      doc.rect(x, y, w, h, 'FD');
    } else {
      doc.rect(x, y, w, h);
    }
  };

  const textCell = (x, y, w, h, text, opts = {}) => {
    rect(x, y, w, h, !!opts.fill);
    const size = opts.size || 6;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(0);
    const pad = 0.6;
    const raw = String(text ?? '');
    if (!raw) return;
    const lines = doc.splitTextToSize(raw, Math.max(2.5, w - pad * 2));
    const lineH = size * 0.38;
    const maxLines = Math.max(1, Math.floor((h - 0.8) / lineH));
    const use = lines.slice(0, maxLines);
    let ty = y + (h - use.length * lineH) / 2 + lineH * 0.8;
    use.forEach((ln) => {
      if (opts.center) doc.text(ln, x + w / 2, ty, { align: 'center' });
      else doc.text(ln, x + pad, ty);
      ty += lineH;
    });
  };

  const leftW = [9, 12, 22, 30, 9, 11, 14, 14];
  const leftSum = leftW.reduce((a, b) => a + b, 0);
  const anomN = 17;
  const anomW = 3.45;
  const anomTotal = anomW * anomN;
  const estadoW = 14;
  const obsW = usable - leftSum - anomTotal - estadoW;
  const headH = 7.2;
  const rowH = 3.85;
  let y = m;

  const drawHeader = () => {
    y = m;
    const hh = 16;
    rect(m, y, 22, hh);
    if (logo) {
      try { doc.addImage(logo, 'PNG', m + 2, y + 1.2, 14, 14); } catch { /* */ }
    }

    const midX = m + 22;
    const midW = usable - 22 - 44;
    rect(midX, y, midW, hh);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('FORMATO', midX + midW / 2, y + 5.8, { align: 'center' });
    doc.setFontSize(10);
    doc.text('REGISTRO DE INSPECCIÓN DE EXTINTORES', midX + midW / 2, y + 11.5, { align: 'center' });

    const metaX = midX + midW;
    rect(metaX, y, 44, hh);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.4);
    const pageNo = doc.internal.getCurrentPageInfo().pageNumber;
    [
      'Código: QB-GH-FOR-013',
      'Versión: 01',
      'Fecha de Revisión: 12/05/2026',
      'Fecha de Aprobación: 12/05/2026',
      `Página: ${String(pageNo).padStart(2, '0')}`
    ].forEach((t, i) => doc.text(t, metaX + 1.1, y + 2.9 + i * 2.6));
    y += hh;
  };

  const drawEmployerAndDetails = () => {
    textCell(m, y, usable, 4.4, 'DATOS DEL EMPLEADOR', { bold: true, fill: true, center: true, size: 7 });
    y += 4.4;
    const eLabs = [
      'RAZÓN SOCIAL O DENOMINACIÓN SOCIAL',
      'RUC',
      'DOMICILIO (Dirección, distrito, departamento, provincia)',
      'ACTIVIDAD ECONÓMICA',
      'Nº TRABAJADORES EN EL CENTRO LABORAL'
    ];
    const eVals = [
      'QBERRIES S.A.C.',
      '20610879943',
      'JR. BOLIVAR NRO. 634 LA LIBERTAD - TRUJILLO - TRUJILLO',
      'CULTIVO DE FRUTAS TROPICALES Y SUBTROPICALES',
      '>=800'
    ];
    const eW = [usable * 0.22, usable * 0.12, usable * 0.28, usable * 0.26, usable * 0.12];
    let x = m;
    eLabs.forEach((lab, i) => {
      textCell(x, y, eW[i], 4, lab, { bold: true, size: 4.2, center: true });
      x += eW[i];
    });
    y += 4;
    x = m;
    eVals.forEach((val, i) => {
      textCell(x, y, eW[i], 6.5, val, { size: 5.4, center: true });
      x += eW[i];
    });
    y += 6.5;

    textCell(m, y, usable, 4.4, 'DETALLES DE LA INSPECCIÓN', { bold: true, fill: true, center: true, size: 7 });
    y += 4.4;
    const dLabs = ['RESPONSABLE DE LA INSPECCIÓN', 'CARGO', 'FECHA', 'HORA', 'FIRMA'];
    const dVals = [meta.responsable, meta.cargo, meta.fecha, meta.hora, meta.firma];
    const dW = [usable * 0.28, usable * 0.2, usable * 0.14, usable * 0.14, usable * 0.24];
    x = m;
    dLabs.forEach((lab, i) => {
      textCell(x, y, dW[i], 4, lab, { bold: true, size: 4.4, center: true });
      x += dW[i];
    });
    y += 4;
    x = m;
    dVals.forEach((val, i) => {
      textCell(x, y, dW[i], 6.5, val, { size: 6, center: true });
      x += dW[i];
    });
    y += 7;
  };

  const drawTableHead = () => {
    let xx = m;
    const headers = [
      'N° DE EXTINTOR', 'CÓDIGO', 'ÁREA', 'UBICACIÓN', 'TIPO', 'CAPACIDAD',
      'PRUEBA HIDROSTÁTICA (PRÓXIMA)', 'FECHA DE VENCIMIENTO'
    ];
    headers.forEach((h, i) => {
      textCell(xx, y, leftW[i], headH, h, { bold: true, size: 4, center: true });
      xx += leftW[i];
    });
    textCell(xx, y, anomTotal, 4, 'ANOMALÍAS', { bold: true, size: 5, center: true });
    for (let i = 1; i <= anomN; i++) {
      textCell(xx + (i - 1) * anomW, y + 4, anomW, 4, String(i), { bold: true, size: 4.4, center: true });
    }
    xx += anomTotal;
    textCell(xx, y, estadoW, headH, 'ESTADO (*)', { bold: true, size: 4.4, center: true });
    xx += estadoW;
    textCell(xx, y, obsW, headH, 'OBSERVACIONES', { bold: true, size: 4.4, center: true });
    y += headH;
  };

  const drawDataRow = (row) => {
    let xx = m;
    const vals = [
      row.n, row.codigo, row.area, row.ubicacion, row.tipo,
      row.capacidad, row.prueba, row.vencimiento
    ];
    vals.forEach((v, i) => {
      textCell(xx, y, leftW[i], rowH, v, { size: 4.6, center: true });
      xx += leftW[i];
    });
    for (let i = 1; i <= anomN; i++) {
      textCell(xx, y, anomW, rowH, mark(row.anomalias[i]), { size: 4.2, center: true });
      xx += anomW;
    }
    textCell(xx, y, estadoW, rowH, row.estado, { size: 4.2, center: true });
    xx += estadoW;
    textCell(xx, y, obsW, rowH, row.observaciones || '', { size: 4.2, center: true });
    y += rowH;
  };

  const drawLegendAndFooter = () => {
    // Si no cabe leyenda+firma, nueva página (mantiene calidad)
    const need = 52;
    if (y + need > pageH - 4) {
      doc.addPage('a4', 'landscape');
      drawHeader();
    }

    const legendTop = y + 1.2;
    const imgW = 46;
    const imgH = 32;
    rect(m, legendTop, imgW, imgH);
    if (extImg) {
      try { doc.addImage(extImg, 'PNG', m + 1, legendTop + 1, imgW - 2, imgH - 2); } catch { /* */ }
    }

    const legX = m + imgW + 1.5;
    const legW = usable - imgW - 1.5;
    textCell(legX, legendTop, legW, 3.6, 'ANOMALÍAS', { bold: true, fill: true, center: true, size: 5.5 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.2);
    const cols = 3;
    const colW = legW / cols;
    const perCol = Math.ceil(anomalias.length / cols);
    anomalias.forEach((t, i) => {
      const col = Math.floor(i / perCol);
      const row = i % perCol;
      const tx = legX + 0.8 + col * colW;
      const ty = legendTop + 5.8 + row * 4.2;
      const lines = doc.splitTextToSize(`${i + 1}. ${t}`, colW - 1.6);
      lines.slice(0, 2).forEach((ln, li) => doc.text(ln, tx, ty + li * 1.9));
    });
    y = Math.max(legendTop + imgH, legendTop + 5.8 + perCol * 4.2) + 1.2;

    textCell(m, y, usable, 3.6, 'ESTADO (*)', { bold: true, fill: true, size: 5.5 });
    y += 3.6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.6);
    const notes = [
      'Operativo: Cuando la anomalía no interviene en su funcionamiento como la N°1, N°8 y otros como aquello relacionado con la señalética.',
      'Inoperativo: Todas las anomalías no descritas en operativa.'
    ];
    notes.forEach((n) => {
      const lines = doc.splitTextToSize(n, usable - 2);
      doc.text(lines, m + 1, y + 2.2);
      y += lines.length * 2.2 + 0.4;
    });
    y += 0.8;

    textCell(m, y, usable, 3.8, 'RESPONSABLE DEL REGISTRO', { bold: true, fill: true, center: true, size: 6.5 });
    y += 3.8;
    const rLabs = ['APELLIDOS Y NOMBRES', 'CARGO', 'FECHA', 'FIRMA'];
    const rVals = [meta.responsable, meta.cargo, meta.fecha, meta.firma];
    const rW = [usable * 0.34, usable * 0.24, usable * 0.18, usable * 0.24];
    let x = m;
    rLabs.forEach((lab, i) => {
      textCell(x, y, rW[i], 3.6, lab, { bold: true, size: 4.5, center: true });
      x += rW[i];
    });
    y += 3.6;
    x = m;
    rVals.forEach((val, i) => {
      textCell(x, y, rW[i], 6.2, val, { size: 6, center: true });
      x += rW[i];
    });
  };

  // Bloques de 20 filas: cabecera + datos; leyenda al final del último bloque
  const blocks = [];
  for (let i = 0; i < allRows.length; i += PDF_ROWS) {
    blocks.push(allRows.slice(i, i + PDF_ROWS));
  }

  blocks.forEach((block, bi) => {
    if (bi > 0) doc.addPage('a4', 'landscape');
    drawHeader();
    drawEmployerAndDetails();
    drawTableHead();
    block.forEach(drawDataRow);
    if (bi === blocks.length - 1) {
      drawLegendAndFooter();
    }
  });

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.4);
    doc.setFillColor(255, 255, 255);
    const metaX = m + usable - 44;
    doc.rect(metaX + 0.3, m + 12.8, 43, 2.8, 'F');
    doc.setTextColor(0);
    doc.text(
      `Página: ${String(p).padStart(2, '0')} de ${String(totalPages).padStart(2, '0')}`,
      metaX + 1.1,
      m + 14.8
    );
  }

  const filename = `QB-GH-FOR-013_Inspeccion_Extintores_${(meta.fecha || 'sin-fecha').replace(/\//g, '-')}.pdf`;
  return {
    blob: doc.output('blob'),
    dataUrl: doc.output('datauristring'),
    filename
  };
};
