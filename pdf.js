(() => {
  const PAGE_W = 595;
  const PAGE_H = 842;
  const PAGE_1_MAX_ROWS = 18;
  const PAGE_N_MAX_ROWS = 36;

  const C_PRIMARY = [37 / 255, 99 / 255, 235 / 255];
  const C_TEXT_MAIN = [15 / 255, 23 / 255, 42 / 255];
  const C_TEXT_MUTED = [100 / 255, 116 / 255, 139 / 255];
  const C_BG_LIGHT = [248 / 255, 250 / 255, 252 / 255];
  const C_BG_HEADER = [241 / 255, 245 / 255, 249 / 255];
  const C_BORDER = [226 / 255, 232 / 255, 240 / 255];
  const C_WHITE = [1, 1, 1];

  const C_MAX = [239 / 255, 68 / 255, 68 / 255];
  const C_MIN = [2 / 255, 132 / 255, 199 / 255];
  const C_GLY = [16 / 255, 185 / 255, 129 / 255];

  function py(y) {
    return PAGE_H - y;
  }

  function rgbFill(c) {
    return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`;
  }

  function rgbStroke(c) {
    return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`;
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/•/g, "-")
      .replace(/[^\x20-\xFF]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function approxTextWidth(text, fontSize) {
    return String(text || "").length * fontSize * 0.52;
  }

  function drawText(ops, text, x, yTop, size, color, bold = false, align = "left") {
    const safe = sanitizePdfText(text);
    let drawX = x;
    const w = approxTextWidth(safe, size);
    if (align === "right") drawX = x - w;
    else if (align === "center") drawX = x - w / 2;

    const font = bold ? "/F2" : "/F1";
    ops.push("BT");
    ops.push(`${font} ${size.toFixed(1)} Tf`);
    ops.push(rgbFill(color));
    ops.push(`${drawX.toFixed(2)} ${py(yTop).toFixed(2)} Td`);
    ops.push(`(${safe}) Tj`);
    ops.push("ET");
  }

  function drawRect(ops, x, yTop, w, h, fillColor, strokeColor = null, strokeWidth = 1) {
    const yBottom = py(yTop + h);
    if (fillColor) {
      ops.push(rgbFill(fillColor));
      ops.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    }
    if (strokeColor) {
      ops.push(`${strokeWidth.toFixed(2)} w`);
      ops.push(rgbStroke(strokeColor));
      ops.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    }
  }

  function drawLine(ops, x1, y1Top, x2, y2Top, color, width = 1) {
    ops.push(`${width.toFixed(2)} w`);
    ops.push(rgbStroke(color));
    ops.push(`${x1.toFixed(2)} ${py(y1Top).toFixed(2)} m ${x2.toFixed(2)} ${py(y2Top).toFixed(2)} l S`);
  }

  function drawCircle(ops, cx, cyTop, r, color) {
    const k = 0.55228475 * r;
    const cy = py(cyTop);
    ops.push(rgbFill(color));
    ops.push(`${(cx + r).toFixed(2)} ${cy.toFixed(2)} m`);
    ops.push(`${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c`);
    ops.push(`${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c`);
    ops.push(`${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c`);
    ops.push(`${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c`);
    ops.push("f");
  }

  function formatDateForReport(dateStr) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return dateStr || "";
  }

  function nowFormatted() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
  }

  function drawKpiCard(ops, x, y, w, h, title, mainValue, subValue, accent) {
    drawRect(ops, x, y, w, h, C_BG_LIGHT, C_BORDER, 1);
    drawRect(ops, x, y + 6, 3.5, h - 12, accent, null);
    drawText(ops, title, x + 12, y + 16, 8.5, C_TEXT_MUTED, true);
    drawText(ops, mainValue, x + 12, y + 33, 14, accent, true);
    drawText(ops, subValue, x + 12, y + 45, 8.5, C_TEXT_MUTED, false);
  }

  function drawChartBox(ops, records, x, y, width, height) {
    drawRect(ops, x, y, width, height, C_WHITE, C_BORDER, 1);

    if (!records.length) {
      drawText(ops, "Nessuna misurazione da tracciare nel periodo selezionato", x + width / 2, y + height / 2, 10, C_TEXT_MUTED, false, "center");
      return;
    }

    const padL = 38;
    const padR = 16;
    const padT = 18;
    const padB = 38;
    const plotX = x + padL;
    const plotY = y + padT;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const r of records) {
      if (window.DiarioStorage.hasPressure(r)) {
        minVal = Math.min(minVal, r.minVal);
        maxVal = Math.max(maxVal, r.maxVal);
      }
      if (window.DiarioStorage.hasGlycemia(r)) {
        minVal = Math.min(minVal, r.glycemiaVal);
        maxVal = Math.max(maxVal, r.glycemiaVal);
      }
    }
    if (minVal === Infinity) minVal = 60;
    if (maxVal === -Infinity) maxVal = 140;

    const yMin = Math.max(0, Math.round((minVal - 10) / 10) * 10);
    const yMax = Math.round((maxVal + 15) / 10) * 10;
    const yRange = Math.max(10, yMax - yMin);

    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
      const frac = i / gridLines;
      const lineY = plotY + plotH - frac * plotH;
      const value = yMin + frac * yRange;
      drawLine(ops, plotX, lineY, plotX + plotW, lineY, C_BORDER, 0.8);
      drawText(ops, String(Math.round(value)), plotX - 6, lineY + 3, 8, C_TEXT_MUTED, false, "right");
    }

    const count = records.length;
    const stepX = count > 1 ? plotW / (count - 1) : plotW / 2;

    const maxPts = [];
    const minPts = [];
    const glyPts = [];

    records.forEach((r, i) => {
      const cx = count > 1 ? plotX + i * stepX : plotX + plotW / 2;
      if (window.DiarioStorage.hasPressure(r)) {
        const cyMax = Math.min(plotY + plotH, Math.max(plotY, plotY + plotH - ((r.maxVal - yMin) / yRange) * plotH));
        const cyMin = Math.min(plotY + plotH, Math.max(plotY, plotY + plotH - ((r.minVal - yMin) / yRange) * plotH));
        maxPts.push([cx, cyMax]);
        minPts.push([cx, cyMin]);
      }
      if (window.DiarioStorage.hasGlycemia(r)) {
        const cyGly = Math.min(plotY + plotH, Math.max(plotY, plotY + plotH - ((r.glycemiaVal - yMin) / yRange) * plotH));
        glyPts.push([cx, cyGly]);
      }
    });

    function drawPolyline(pts, color) {
      if (pts.length < 2) return;
      ops.push("2.0 w");
      ops.push(rgbStroke(color));
      ops.push(`${pts[0][0].toFixed(2)} ${py(pts[0][1]).toFixed(2)} m`);
      for (let i = 1; i < pts.length; i++) {
        ops.push(`${pts[i][0].toFixed(2)} ${py(pts[i][1]).toFixed(2)} l`);
      }
      ops.push("S");
    }

    drawPolyline(maxPts, C_MAX);
    drawPolyline(minPts, C_MIN);
    drawPolyline(glyPts, C_GLY);

    const ptRadius = count > 30 ? 2.2 : 3.0;
    maxPts.forEach(([cx, cy]) => drawCircle(ops, cx, cy, ptRadius, C_MAX));
    minPts.forEach(([cx, cy]) => drawCircle(ops, cx, cy, ptRadius, C_MIN));
    glyPts.forEach(([cx, cy]) => drawCircle(ops, cx, cy, ptRadius + 0.2, C_GLY));

    const stride = Math.max(1, Math.floor(count / 6));
    for (let i = 0; i < count; i += stride) {
      const ptX = count > 1 ? plotX + i * stepX : plotX + plotW / 2;
      const fullDate = formatDateForReport(records[i].date);
      const label = fullDate.length >= 5 ? fullDate.slice(0, 5) : fullDate;
      drawText(ops, label, ptX, plotY + plotH + 13, 7.5, C_TEXT_MUTED, false, "center");
    }

    const legendY = y + height - 11;
    let lx = x + width / 2 - 135;
    drawCircle(ops, lx, legendY - 3, 3.5, C_MAX);
    drawText(ops, "Sistolica (Max)", lx + 7, legendY, 8.5, C_TEXT_MAIN);
    lx += 95;
    drawCircle(ops, lx, legendY - 3, 3.5, C_MIN);
    drawText(ops, "Diastolica (Min)", lx + 7, legendY, 8.5, C_TEXT_MAIN);
    lx += 98;
    drawCircle(ops, lx, legendY - 3, 3.5, C_GLY);
    drawText(ops, "Glicemia (mg/dL)", lx + 7, legendY, 8.5, C_TEXT_MAIN);
  }

  function drawTable(ops, records, x, y, width, startIndex) {
    const rowH = 18;
    let curY = y;
    const colDateW = 65;
    const colTimeW = 40;
    const colMaxW = 62;
    const colMinW = 62;
    const colGlyW = 76;

    drawRect(ops, x, curY, width, rowH, C_BG_HEADER, C_BORDER, 0.8);
    const headerTextY = curY + 12;
    drawText(ops, "Data", x + 6, headerTextY, 7.5, C_TEXT_MAIN, true);
    drawText(ops, "Ora", x + colDateW + 4, headerTextY, 7.5, C_TEXT_MAIN, true);
    drawText(ops, "Max (mmHg)", x + colDateW + colTimeW + 4, headerTextY, 7.5, C_TEXT_MAIN, true);
    drawText(ops, "Min (mmHg)", x + colDateW + colTimeW + colMaxW + 4, headerTextY, 7.5, C_TEXT_MAIN, true);
    drawText(ops, "Glicemia", x + colDateW + colTimeW + colMaxW + colMinW + 4, headerTextY, 7.5, C_TEXT_MAIN, true);
    drawText(ops, "Note / Contesto", x + colDateW + colTimeW + colMaxW + colMinW + colGlyW + 4, headerTextY, 7.5, C_TEXT_MAIN, true);
    curY += rowH;

    if (!records.length) {
      drawRect(ops, x, curY, width, 28, C_WHITE, C_BORDER, 0.5);
      drawText(ops, "Nessuna rilevazione registrata nel periodo selezionato.", x + 10, curY + 17, 8.5, C_TEXT_MUTED);
      return;
    }

    records.forEach((r, idx) => {
      const globalIdx = startIndex + idx;
      const bg = globalIdx % 2 === 1 ? C_BG_LIGHT : C_WHITE;
      drawRect(ops, x, curY, width, rowH, bg, C_BORDER, 0.5);

      const ty = curY + 12;
      const hasP = window.DiarioStorage.hasPressure(r);
      const hasG = window.DiarioStorage.hasGlycemia(r);
      const cleanNotes = String(r.notes || "").replace(/[\r\n]+/g, " ").trim();
      const notesStr = !cleanNotes ? "-" : cleanNotes.length > 44 ? cleanNotes.slice(0, 41) + "..." : cleanNotes;

      drawText(ops, formatDateForReport(r.date), x + 6, ty, 8, C_TEXT_MAIN);
      drawText(ops, r.time || "", x + colDateW + 4, ty, 8, C_TEXT_MAIN);
      drawText(ops, hasP ? String(Math.round(r.maxVal)) : "-", x + colDateW + colTimeW + 4, ty, 8, hasP ? C_MAX : C_TEXT_MUTED);
      drawText(ops, hasP ? String(Math.round(r.minVal)) : "-", x + colDateW + colTimeW + colMaxW + 4, ty, 8, hasP ? C_MIN : C_TEXT_MUTED);
      drawText(ops, hasG ? String(Math.round(r.glycemiaVal)) : "-", x + colDateW + colTimeW + colMaxW + colMinW + 4, ty, 8, hasG ? C_GLY : C_TEXT_MUTED);
      drawText(ops, notesStr, x + colDateW + colTimeW + colMaxW + colMinW + colGlyW + 4, ty, 8, C_TEXT_MUTED);

      curY += rowH;
    });
  }

  function drawFooter(ops, left, right, pageNum, totalPages, isLastPage) {
    if (isLastPage) {
      drawText(ops, "Firma / Timbro del Medico: _______________________________", right, 768, 8.5, C_TEXT_MUTED, false, "right");
    }
    drawLine(ops, left, 794, right, 794, C_BORDER, 1);
    drawText(ops, "Nota: Documento a solo scopo informativo personale. Consultare il medico per diagnosi e terapie.", left, 808, 7.5, C_TEXT_MUTED);
    drawText(ops, `Pagina ${pageNum} di ${totalPages}`, right, 808, 8, C_TEXT_MUTED, true, "right");
  }

  function buildPdfBlob(records, filterLabel) {
    const sortedDesc = [...records].sort((a, b) => b.timestamp - a.timestamp);
    const chronAsc = [...records].sort((a, b) => a.timestamp - b.timestamp);

    const totalPages =
      sortedDesc.length <= PAGE_1_MAX_ROWS
        ? 1
        : 1 + Math.ceil((sortedDesc.length - PAGE_1_MAX_ROWS) / PAGE_N_MAX_ROWS);

    const left = 36;
    const right = PAGE_W - 36;
    const contentWidth = right - left;
    const genStr = `Data: ${nowFormatted()}`;

    const pageStreams = [];

    for (let p = 1; p <= totalPages; p++) {
      const ops = [];
      drawRect(ops, 0, 0, PAGE_W, 6, C_PRIMARY, null);

      if (p === 1) {
        let curY = 38;
        drawText(ops, "DIARIO VALORI & SALUTE", left, curY, 20, C_PRIMARY, true);
        curY += 16;
        drawText(ops, "Report Grafico e Clinico - Pressione Arteriosa e Glicemia", left, curY, 10.5, C_TEXT_MUTED);
        drawText(ops, genStr, right, 36, 9.5, C_TEXT_MUTED, false, "right");
        drawText(ops, `Intervallo: ${filterLabel} (${sortedDesc.length} rilevazioni)`, right, 52, 9.5, C_TEXT_MUTED, false, "right");

        curY += 12;
        drawLine(ops, left, curY, right, curY, C_BORDER, 1);

        curY += 12;
        const kpiH = 50;
        const kpiGap = 10;
        const kpiW = (contentWidth - 2 * kpiGap) / 3;

        const pRecs = sortedDesc.filter(window.DiarioStorage.hasPressure);
        const gRecs = sortedDesc.filter(window.DiarioStorage.hasGlycemia);

        const avgMax = pRecs.length ? Math.round(pRecs.reduce((s, r) => s + r.maxVal, 0) / pRecs.length) : 0;
        const avgMin = pRecs.length ? Math.round(pRecs.reduce((s, r) => s + r.minVal, 0) / pRecs.length) : 0;
        const avgGly = gRecs.length ? Math.round(gRecs.reduce((s, r) => s + r.glycemiaVal, 0) / gRecs.length) : 0;
        const peakMax = pRecs.length ? Math.round(Math.max(...pRecs.map((r) => r.maxVal))) : 0;
        const minMin = pRecs.length ? Math.round(Math.min(...pRecs.map((r) => r.minVal))) : 0;
        const peakGly = gRecs.length ? Math.round(Math.max(...gRecs.map((r) => r.glycemiaVal))) : 0;

        drawKpiCard(ops, left, curY, kpiW, kpiH, "SISTOLICA (MAX)", avgMax > 0 ? `${avgMax} mmHg` : "N/D", peakMax > 0 ? `Picco: ${peakMax}` : "-", C_MAX);
        drawKpiCard(ops, left + kpiW + kpiGap, curY, kpiW, kpiH, "DIASTOLICA (MIN)", avgMin > 0 ? `${avgMin} mmHg` : "N/D", pRecs.length ? `Min: ${minMin}` : "-", C_MIN);
        drawKpiCard(ops, left + 2 * (kpiW + kpiGap), curY, kpiW, kpiH, "GLICEMIA", avgGly > 0 ? `${avgGly} mg/dL` : "N/D", peakGly > 0 ? `Picco: ${peakGly}` : "-", C_GLY);

        curY += kpiH + 14;
        drawText(ops, "Andamento Temporale dei Valori", left, curY, 11.5, C_TEXT_MAIN, true);
        curY += 8;
        const chartH = 210;
        drawChartBox(ops, chronAsc, left, curY, contentWidth, chartH);

        curY += chartH + 16;
        const tableTitle =
          totalPages > 1
            ? `Rilevazioni del Periodo (Pagina 1 di ${totalPages} - ${sortedDesc.length} rilevazioni totali)`
            : `Tutte le Rilevazioni del Periodo (${sortedDesc.length} rilevazioni totali)`;
        drawText(ops, tableTitle, left, curY, 11.5, C_TEXT_MAIN, true);

        curY += 8;
        drawTable(ops, sortedDesc.slice(0, PAGE_1_MAX_ROWS), left, curY, contentWidth, 0);
        drawFooter(ops, left, right, 1, totalPages, totalPages === 1);
      } else {
        let curY = 32;
        drawText(ops, "DIARIO VALORI & SALUTE", left, curY, 13, C_PRIMARY, true);
        drawText(ops, ` - Report Clinico (${filterLabel})`, left + 165, curY, 9.5, C_TEXT_MUTED);
        drawText(ops, genStr, right, curY, 9, C_TEXT_MUTED, false, "right");

        curY += 10;
        drawLine(ops, left, curY, right, curY, C_BORDER, 1);

        curY += 14;
        const startIdx = PAGE_1_MAX_ROWS + (p - 2) * PAGE_N_MAX_ROWS;
        const slice = sortedDesc.slice(startIdx, startIdx + PAGE_N_MAX_ROWS);
        const fromNum = startIdx + 1;
        const toNum = Math.min(startIdx + slice.length, sortedDesc.length);
        drawText(ops, `Rilevazioni del Periodo (Pagina ${p} di ${totalPages} - Rilevazioni da ${fromNum} a ${toNum})`, left, curY, 11, C_TEXT_MAIN, true);

        curY += 8;
        drawTable(ops, slice, left, curY, contentWidth, startIdx);
        drawFooter(ops, left, right, p, totalPages, p === totalPages);
      }

      pageStreams.push(ops.join("\n"));
    }

    // Assemble PDF 1.4 binary bytes (latin1)
    const objects = [];
    // 1: Catalog, 2: Pages, 3: Font F1, 4: Font F2, then pairs of (Page, Content)
    const pageObjIds = [];
    let nextId = 5;
    for (let i = 0; i < pageStreams.length; i++) {
      pageObjIds.push({ pageId: nextId, contentId: nextId + 1 });
      nextId += 2;
    }

    objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((p) => `${p.pageId} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`
    );
    objects.push(
      `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`
    );
    objects.push(
      `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`
    );

    pageStreams.forEach((stream, idx) => {
      const { pageId, contentId } = pageObjIds[idx];
      objects.push(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
      );
      objects.push(
        `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
      );
    });

    let pdfStr = "%PDF-1.4\n";
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(pdfStr.length);
      pdfStr += obj;
    }
    const xrefOffset = pdfStr.length;
    pdfStr += `xref\n0 ${objects.length + 1}\n`;
    pdfStr += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
      pdfStr += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    const bytes = new Uint8Array(pdfStr.length);
    for (let i = 0; i < pdfStr.length; i++) {
      bytes[i] = pdfStr.charCodeAt(i) & 0xff;
    }
    return new Blob([bytes], { type: "application/pdf" });
  }

  window.DiarioPdf = {
    buildPdfBlob
  };
})();
