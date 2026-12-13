(() => {
  const MAX_COLOR = "#EF4444";
  const MIN_COLOR = "#0284C7";
  const GLY_COLOR = "#10B981";

  let currentSorted = [];
  let selectedIndex = null;
  let currentMetricFilter = "ALL";
  let onSelectChange = null;

  function render(records, metricFilter, selectCallback) {
    currentMetricFilter = metricFilter || "ALL";
    onSelectChange = selectCallback;

    const canvas = document.getElementById("trend-canvas");
    const emptyMsg = document.getElementById("chart-empty-msg");
    const legendEl = document.getElementById("chart-legend");
    if (!canvas) return;

    const chron = [...records].sort((a, b) => a.timestamp - b.timestamp);
    if (currentMetricFilter === "PRESSURE_ONLY") {
      currentSorted = chron.filter(window.DiarioStorage.hasPressure);
    } else if (currentMetricFilter === "GLYCEMIA_ONLY") {
      currentSorted = chron.filter(window.DiarioStorage.hasGlycemia);
    } else {
      currentSorted = chron;
    }

    if (currentSorted.length === 0) {
      selectedIndex = null;
      canvas.classList.add("hidden");
      emptyMsg.classList.remove("hidden");
      legendEl.innerHTML = "";
      if (onSelectChange) onSelectChange(null, currentMetricFilter);
      return;
    }

    canvas.classList.remove("hidden");
    emptyMsg.classList.add("hidden");

    if (selectedIndex === null || selectedIndex >= currentSorted.length) {
      selectedIndex = currentSorted.length - 1;
    }

    draw();
    renderLegend(legendEl);
    if (onSelectChange) onSelectChange(currentSorted[selectedIndex], currentMetricFilter);
  }

  function renderLegend(legendEl) {
    const showP = currentMetricFilter === "ALL" || currentMetricFilter === "PRESSURE_ONLY";
    const showG = currentMetricFilter === "ALL" || currentMetricFilter === "GLYCEMIA_ONLY";
    const parts = [];
    if (showP) {
      parts.push(`<span class="legend-item"><span class="dot dot-max"></span>Max (Sistolica)</span>`);
      parts.push(`<span class="legend-item"><span class="dot dot-min"></span>Min (Diastolica)</span>`);
    }
    if (showG) {
      parts.push(`<span class="legend-item"><span class="dot dot-gly"></span>Glicemia (mg/dL)</span>`);
    }
    legendEl.innerHTML = parts.join("");
  }

  function draw() {
    const canvas = document.getElementById("trend-canvas");
    if (!canvas || !currentSorted.length) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const totalW = rect.width;
    const totalH = rect.height;
    const padL = 36;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const w = totalW - padL - padR;
    const h = totalH - padT - padB;

    const showP = currentMetricFilter === "ALL" || currentMetricFilter === "PRESSURE_ONLY";
    const showG = currentMetricFilter === "ALL" || currentMetricFilter === "GLYCEMIA_ONLY";

    let rawMin = Infinity;
    let rawMax = -Infinity;
    for (const r of currentSorted) {
      if (showP && window.DiarioStorage.hasPressure(r)) {
        rawMin = Math.min(rawMin, r.minVal);
        rawMax = Math.max(rawMax, r.maxVal);
      }
      if (showG && window.DiarioStorage.hasGlycemia(r)) {
        rawMin = Math.min(rawMin, r.glycemiaVal);
        rawMax = Math.max(rawMax, r.glycemiaVal);
      }
    }
    if (rawMin === Infinity) rawMin = 60;
    if (rawMax === -Infinity) rawMax = 150;

    const yMin = Math.max(0, Math.round((rawMin - 10) / 10) * 10);
    const yMax = Math.round((rawMax + 15) / 10) * 10;
    const yRange = Math.max(10, yMax - yMin);

    const isDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const gridColor = isDark ? "rgba(148, 163, 184, 0.2)" : "rgba(100, 116, 139, 0.2)";
    const labelColor = isDark ? "#94A3B8" : "#64748B";
    const selLineColor = isDark ? "rgba(241, 245, 249, 0.35)" : "rgba(15, 23, 42, 0.25)";

    ctx.clearRect(0, 0, totalW, totalH);

    // 1. Horizontal grid & Y labels
    const gridLines = 4;
    ctx.font = "11px -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= gridLines; i++) {
      const frac = i / gridLines;
      const y = padT + h - frac * h;
      const val = Math.round(yMin + frac * yRange);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + w, y);
      ctx.stroke();

      ctx.fillStyle = labelColor;
      ctx.fillText(String(val), padL - 6, y);
    }

    const count = currentSorted.length;
    const stepX = count > 1 ? w / (count - 1) : w / 2;

    const maxPts = [];
    const minPts = [];
    const glyPts = [];

    currentSorted.forEach((r, i) => {
      const x = padL + (count > 1 ? i * stepX : w / 2);
      if (showP && window.DiarioStorage.hasPressure(r)) {
        const yMaxPt = padT + h - Math.min(h, Math.max(0, ((r.maxVal - yMin) / yRange) * h));
        const yMinPt = padT + h - Math.min(h, Math.max(0, ((r.minVal - yMin) / yRange) * h));
        maxPts.push({ i, x, y: yMaxPt });
        minPts.push({ i, x, y: yMinPt });
      }
      if (showG && window.DiarioStorage.hasGlycemia(r)) {
        const yGlyPt = padT + h - Math.min(h, Math.max(0, ((r.glycemiaVal - yMin) / yRange) * h));
        glyPts.push({ i, x, y: yGlyPt });
      }
    });

    function drawSeries(pts, color, rgbaTop) {
      if (!pts.length) return;
      if (pts.length > 1) {
        const grad = ctx.createLinearGradient(0, padT, 0, padT + h);
        grad.addColorStop(0, rgbaTop);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, padT + h);
        pts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, padT + h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();
      }
    }

    drawSeries(maxPts, MAX_COLOR, "rgba(239, 68, 68, 0.18)");
    drawSeries(minPts, MIN_COLOR, "rgba(2, 132, 199, 0.18)");
    drawSeries(glyPts, GLY_COLOR, "rgba(16, 185, 129, 0.20)");

    // Selection vertical line
    if (selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count) {
      const selX = padL + (count > 1 ? selectedIndex * stepX : w / 2);
      ctx.strokeStyle = selLineColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(selX, padT);
      ctx.lineTo(selX, padT + h);
      ctx.stroke();
    }

    function drawPoints(pts, color, haloColor) {
      pts.forEach((p) => {
        const isSel = p.i === selectedIndex;
        if (isSel) {
          ctx.fillStyle = haloColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(p.x, p.y, isSel ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isSel ? 4 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    drawPoints(maxPts, MAX_COLOR, "rgba(239, 68, 68, 0.35)");
    drawPoints(minPts, MIN_COLOR, "rgba(2, 132, 199, 0.35)");
    drawPoints(glyPts, GLY_COLOR, "rgba(16, 185, 129, 0.35)");

    // X-axis labels
    ctx.fillStyle = labelColor;
    ctx.font = "10.5px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const stride = Math.max(1, Math.floor(count / 5));
    for (let i = 0; i < count; i += stride) {
      const ptX = padL + (count > 1 ? i * stepX : w / 2);
      const label = String(currentSorted[i].date || "").slice(-5);
      ctx.fillText(label, ptX, padT + h + 8);
    }
  }

  function handlePointer(clientX) {
    const canvas = document.getElementById("trend-canvas");
    if (!canvas || !currentSorted.length) return;
    const rect = canvas.getBoundingClientRect();
    const padL = 36;
    const padR = 16;
    const w = rect.width - padL - padR;
    const relX = clientX - rect.left - padL;
    const count = currentSorted.length;
    const stepX = count > 1 ? w / (count - 1) : w / 2;

    let closest = 0;
    let minDiff = Infinity;
    for (let i = 0; i < count; i++) {
      const px = count > 1 ? i * stepX : w / 2;
      const diff = Math.abs(relX - px);
      if (diff < minDiff) {
        minDiff = diff;
        closest = i;
      }
    }
    if (closest !== selectedIndex) {
      selectedIndex = closest;
      draw();
      if (onSelectChange) onSelectChange(currentSorted[selectedIndex], currentMetricFilter);
    }
  }

  function init() {
    const canvas = document.getElementById("trend-canvas");
    if (!canvas) return;
    let dragging = false;

    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      handlePointer(e.clientX);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (dragging) handlePointer(e.clientX);
    });
    window.addEventListener("pointerup", () => {
      dragging = false;
    });

    canvas.addEventListener("touchstart", (e) => {
      if (e.touches.length) handlePointer(e.touches[0].clientX);
    }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length) handlePointer(e.touches[0].clientX);
    }, { passive: true });

    window.addEventListener("resize", () => draw());
  }

  window.DiarioChart = {
    init,
    render,
    draw
  };
})();
