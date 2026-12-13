(() => {
  const {
    generateId,
    hasPressure,
    hasGlycemia,
    formatDateYMD,
    formatTimeHM,
    parseDateTime,
    getSampleRecords,
    loadRecords,
    saveRecords,
    generateCsv,
    parseCsv
  } = window.DiarioStorage;

  const QUICK_TAGS = [
    "A digiuno", "A riposo", "Mattina", "Sera",
    "Post colazione", "Post pranzo", "Post cena",
    "Braccio Sx", "Braccio Dx"
  ];

  const FILTER_LABELS = {
    ALL: "Tutti",
    LAST_7_DAYS: "7 Giorni",
    LAST_30_DAYS: "30 Giorni"
  };

  const AUTH_STORAGE_KEY = "diario_valori_auth_v1";
  const EXPECTED_CRED_HASH = "f71bb313c4093180cec8f3e8fb1ae48d9880bbc496d72061492edbcf2bc5349e";

  // Pure-JS SHA-256 fallback for non-HTTPS local testing where crypto.subtle is unavailable
  function sha256Fallback(str) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const bytes = new TextEncoder().encode(str);
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const W = new Uint32Array(64);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));

    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
        const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [(H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0,
           (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0];
    }
    return H.map((x) => x.toString(16).padStart(8, "0")).join("");
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(str);
      const buf = await window.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return sha256Fallback(str);
  }

  function setAuthenticatedUI(isAuth) {
    document.getElementById("login-screen").classList.toggle("hidden", isAuth);
    document.getElementById("app").classList.toggle("hidden", !isAuth);
    if (isAuth) {
      renderAll();
    }
  }

  function setupAuth() {
    const isAuth = localStorage.getItem(AUTH_STORAGE_KEY) === EXPECTED_CRED_HASH;
    setAuthenticatedUI(isAuth);

    const loginForm = document.getElementById("login-form");
    const userInput = document.getElementById("login-user");
    const passInput = document.getElementById("login-pass");
    const errEl = document.getElementById("login-error");
    const toggleBtn = document.getElementById("toggle-pass-btn");

    toggleBtn.addEventListener("click", () => {
      const isHidden = passInput.type === "password";
      passInput.type = isHidden ? "text" : "password";
      toggleBtn.textContent = isHidden ? "Nascondi" : "Mostra";
    });

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.classList.add("hidden");
      const user = userInput.value.trim();
      const pass = passInput.value;
      const digest = await sha256Hex(`${user}:${pass}`);
      if (digest === EXPECTED_CRED_HASH) {
        localStorage.setItem(AUTH_STORAGE_KEY, EXPECTED_CRED_HASH);
        passInput.value = "";
        setAuthenticatedUI(true);
      } else {
        errEl.textContent = "Utente o password non validi.";
        errEl.classList.remove("hidden");
      }
    });

    document.getElementById("logout-btn").addEventListener("click", () => {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      setAuthenticatedUI(false);
    });
  }

  let allRecords = loadRecords();
  let selectedTab = 0;
  let timeFilter = "ALL";
  let searchQuery = "";
  let chartMetricFilter = "ALL";
  let editingId = null;
  let toastTimer = null;
  let confirmCallback = null;

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function getFilteredRecords(applySearch = true) {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    let list = allRecords.filter((r) => {
      if (timeFilter === "LAST_7_DAYS") return r.timestamp >= now - 7 * dayMs;
      if (timeFilter === "LAST_30_DAYS") return r.timestamp >= now - 30 * dayMs;
      return true;
    });

    if (applySearch && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((r) => {
        return (
          (r.notes || "").toLowerCase().includes(q) ||
          (r.date || "").toLowerCase().includes(q) ||
          (hasPressure(r) &&
            (String(r.maxVal).includes(q) || String(r.minVal).includes(q))) ||
          (hasGlycemia(r) && String(r.glycemiaVal).includes(q))
        );
      });
    }

    return [...list].sort((a, b) => b.timestamp - a.timestamp);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderHistory() {
    const records = getFilteredRecords(true);
    const listEl = document.getElementById("records-list");
    const emptyEl = document.getElementById("empty-state");
    const summaryEl = document.getElementById("history-summary-card");

    if (records.length > 0) {
      const pRecs = records.filter(hasPressure);
      const gRecs = records.filter(hasGlycemia);
      const metricsHtml = [];
      if (pRecs.length) {
        const avgMax = Math.round(pRecs.reduce((s, r) => s + r.maxVal, 0) / pRecs.length);
        const avgMin = Math.round(pRecs.reduce((s, r) => s + r.minVal, 0) / pRecs.length);
        metricsHtml.push(`<span class="text-max">P: ${avgMax}/${avgMin}</span>`);
      }
      if (gRecs.length) {
        const avgGly = Math.round(gRecs.reduce((s, r) => s + r.glycemiaVal, 0) / gRecs.length);
        metricsHtml.push(`<span class="text-gly">Glic: ${avgGly}</span>`);
      }
      summaryEl.innerHTML = `<span>${records.length} Rilevazioni</span><div class="summary-metrics">${metricsHtml.join("")}</div>`;
      summaryEl.classList.remove("hidden");
    } else {
      summaryEl.classList.add("hidden");
    }

    if (records.length === 0) {
      listEl.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    listEl.innerHTML = records
      .map((r) => {
        const pBadges = hasPressure(r)
          ? `<div class="metric-badge max"><span class="dot dot-max"></span><div><div class="badge-label">MAX</div><div class="badge-value">${Math.round(r.maxVal)}</div></div></div>
             <div class="metric-badge min"><span class="dot dot-min"></span><div><div class="badge-label">MIN</div><div class="badge-value">${Math.round(r.minVal)}</div></div></div>`
          : "";
        const gBadge = hasGlycemia(r)
          ? `<div class="metric-badge gly"><span class="dot dot-gly"></span><div><div class="badge-label">GLICEMIA</div><div class="badge-value">${Math.round(r.glycemiaVal)} mg/dL</div></div></div>`
          : "";
        const notesHtml = r.notes && r.notes.trim()
          ? `<p class="record-notes">Nota: ${escapeHtml(r.notes)}</p>`
          : "";

        return `
          <article class="record-card" data-id="${escapeHtml(r.id)}">
            <div class="record-header">
              <span class="record-date-pill">${escapeHtml(r.date)} &nbsp;•&nbsp; ${escapeHtml(r.time)}</span>
              <div class="record-actions">
                <button class="action-icon-btn edit" type="button" data-action="edit" data-id="${escapeHtml(r.id)}" aria-label="Modifica">
                  <svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                </button>
                <button class="action-icon-btn del" type="button" data-action="delete" data-id="${escapeHtml(r.id)}" aria-label="Elimina">
                  <svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
                </button>
              </div>
            </div>
            <div class="badges-row">${pBadges}${gBadge}</div>
            ${notesHtml}
          </article>
        `;
      })
      .join("");
  }

  function renderSelectedPointCard(record, metricFilter) {
    const card = document.getElementById("selected-point-card");
    if (!record) {
      card.classList.add("hidden");
      return;
    }
    const showP = metricFilter === "ALL" || metricFilter === "PRESSURE_ONLY";
    const showG = metricFilter === "ALL" || metricFilter === "GLYCEMIA_ONLY";
    const vals = [];
    if (showP && hasPressure(record)) {
      vals.push(`<span class="text-max">● Max: ${Math.round(record.maxVal)}</span>`);
      vals.push(`<span class="text-min">● Min: ${Math.round(record.minVal)}</span>`);
    }
    if (showG && hasGlycemia(record)) {
      vals.push(`<span class="text-gly">● Glic: ${Math.round(record.glycemiaVal)}</span>`);
    }
    const notes = record.notes && record.notes.trim()
      ? `<div class="selected-point-notes">${escapeHtml(record.notes)}</div>`
      : "";

    card.innerHTML = `
      <div class="selected-point-meta">
        <div class="selected-point-date">${escapeHtml(record.date)} ore ${escapeHtml(record.time)}</div>
        ${notes}
      </div>
      <div class="selected-point-vals">${vals.join("")}</div>
    `;
    card.classList.remove("hidden");
  }

  function renderChartTab() {
    const records = getFilteredRecords(false);
    window.DiarioChart.render(records, chartMetricFilter, renderSelectedPointCard);

    const statsEl = document.getElementById("chart-stats-section");
    const pRecs = records.filter(hasPressure);
    const gRecs = records.filter(hasGlycemia);

    if (!pRecs.length && !gRecs.length) {
      statsEl.classList.add("hidden");
      statsEl.innerHTML = "";
      return;
    }

    let html = `<h3 class="section-heading">Statistiche Periodo Selezionato</h3>`;
    if (pRecs.length) {
      const avgMax = Math.round(pRecs.reduce((s, r) => s + r.maxVal, 0) / pRecs.length);
      const avgMin = Math.round(pRecs.reduce((s, r) => s + r.minVal, 0) / pRecs.length);
      const peakMax = Math.round(Math.max(...pRecs.map((r) => r.maxVal)));
      const lowMin = Math.round(Math.min(...pRecs.map((r) => r.minVal)));
      html += `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Media Max</div>
            <div class="stat-val text-max">${avgMax}</div>
            <div class="stat-sub">Picco: ${peakMax}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Media Min</div>
            <div class="stat-val text-min">${avgMin}</div>
            <div class="stat-sub">Minima: ${lowMin}</div>
          </div>
        </div>
      `;
    }
    if (gRecs.length) {
      const avgGly = Math.round(gRecs.reduce((s, r) => s + r.glycemiaVal, 0) / gRecs.length);
      const peakGly = Math.round(Math.max(...gRecs.map((r) => r.glycemiaVal)));
      const lowGly = Math.round(Math.min(...gRecs.map((r) => r.glycemiaVal)));
      html += `
        <div class="card gly-stats-row">
          <div>
            <div class="stat-label">Media Glicemia</div>
            <div class="badge-value text-gly">${avgGly} mg/dL</div>
          </div>
          <div>
            <div class="stat-label">Picco Max</div>
            <div class="badge-value">${peakGly} mg/dL</div>
          </div>
          <div>
            <div class="stat-label">Valore Min</div>
            <div class="badge-value">${lowGly} mg/dL</div>
          </div>
        </div>
      `;
    }
    html += `
      <div class="card">
        <div class="card-title-sm">💡 Suggerimento di Lettura</div>
        <p class="card-desc" style="margin-bottom:0;">Tocca o trascina il dito lungo il grafico per visualizzare il valore esatto di pressione e glicemia, la data e le note registrate. Usa 'Condividi PDF' per inviare il resoconto al tuo medico.</p>
      </div>
    `;
    statsEl.innerHTML = html;
    statsEl.classList.remove("hidden");
  }

  function renderExportTab() {
    const csv = generateCsv(allRecords);
    document.getElementById("csv-export-desc").textContent =
      `Esporta tutte le ${allRecords.length} misurazioni salvate in locale in un file CSV standard compatibile con Microsoft Excel, Google Fogli o qualsiasi software di analisi.`;
    document.getElementById("csv-preview").textContent = csv.trim() ? csv : "Nessun dato presente";
  }

  function syncTimeChips() {
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === timeFilter);
    });
  }

  function renderAll() {
    syncTimeChips();
    renderHistory();
    if (selectedTab === 1) renderChartTab();
    if (selectedTab === 2) renderExportTab();
  }

  function setTab(idx) {
    selectedTab = idx;
    const panels = [
      document.getElementById("tab-history"),
      document.getElementById("tab-chart"),
      document.getElementById("tab-export")
    ];
    panels.forEach((p, i) => p.classList.toggle("active", i === idx));
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.tab) === idx);
    });
    document.getElementById("fab-add").classList.toggle("hidden", idx === 2);
    if (idx === 1) {
      requestAnimationFrame(() => renderChartTab());
    } else if (idx === 2) {
      renderExportTab();
    }
  }

  function openRecordModal(record = null) {
    editingId = record ? record.id : null;
    const now = new Date();
    document.getElementById("modal-title").textContent = record ? "Modifica Misurazione" : "Nuova Misurazione";
    document.getElementById("modal-save-btn").textContent = record ? "Aggiorna" : "Salva Misurazione";
    document.getElementById("input-date").value = record ? record.date : formatDateYMD(now);
    document.getElementById("input-time").value = record ? record.time : formatTimeHM(now);
    document.getElementById("input-max").value = record && record.maxVal > 0 ? record.maxVal : "";
    document.getElementById("input-min").value = record && record.minVal > 0 ? record.minVal : "";
    document.getElementById("input-gly").value = record && record.glycemiaVal ? record.glycemiaVal : "";
    document.getElementById("input-notes").value = record ? record.notes || "" : "";
    document.getElementById("form-error").classList.add("hidden");
    document.getElementById("record-modal").classList.remove("hidden");
  }

  function closeRecordModal() {
    document.getElementById("record-modal").classList.add("hidden");
    editingId = null;
  }

  function openConfirm(title, message, okLabel, onOk) {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    document.getElementById("confirm-ok-btn").textContent = okLabel;
    confirmCallback = onOk;
    document.getElementById("confirm-modal").classList.remove("hidden");
  }

  function closeConfirm() {
    document.getElementById("confirm-modal").classList.add("hidden");
    confirmCallback = null;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function shareOrDownloadFile(blob, filename, title, text) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title, text, files: [file] });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    downloadBlob(blob, filename);
    showToast(`File ${filename} scaricato!`);
  }

  function handleExportPdf(recordsToExport, filterLabel, share) {
    if (!recordsToExport.length) {
      showToast("Nessun dato da esportare nel PDF");
      return;
    }
    const blob = window.DiarioPdf.buildPdfBlob(recordsToExport, filterLabel);
    if (share) {
      shareOrDownloadFile(
        blob,
        "report_grafico_salute.pdf",
        `Report Grafico Diario Valori - ${filterLabel}`,
        `In allegato il report PDF con grafico e rilevazioni (${filterLabel}).`
      );
    } else {
      downloadBlob(blob, "report_grafico_salute.pdf");
      showToast("Report Grafico PDF salvato!");
    }
  }

  function init() {
    window.DiarioChart.init();

    // Quick tags
    const tagsEl = document.getElementById("quick-tags");
    tagsEl.innerHTML = QUICK_TAGS.map(
      (t) => `<button type="button" class="tag-chip">${escapeHtml(t)}</button>`
    ).join("");
    tagsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".tag-chip");
      if (!btn) return;
      const notesInput = document.getElementById("input-notes");
      const cur = notesInput.value.trim();
      notesInput.value = cur ? `${cur}, ${btn.textContent}` : btn.textContent;
    });

    // Bottom navigation
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => setTab(Number(btn.dataset.tab)));
    });

    // Search
    const searchInput = document.getElementById("search-input");
    const clearSearchBtn = document.getElementById("clear-search-btn");
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      clearSearchBtn.classList.toggle("hidden", !searchQuery);
      renderHistory();
    });
    clearSearchBtn.addEventListener("click", () => {
      searchQuery = "";
      searchInput.value = "";
      clearSearchBtn.classList.add("hidden");
      renderHistory();
    });

    // Time filters (shared across History & Chart)
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        timeFilter = btn.dataset.filter;
        renderAll();
      });
    });

    // Chart metric filter
    document.querySelectorAll("[data-metric]").forEach((btn) => {
      btn.addEventListener("click", () => {
        chartMetricFilter = btn.dataset.metric;
        document.querySelectorAll("[data-metric]").forEach((b) =>
          b.classList.toggle("active", b.dataset.metric === chartMetricFilter)
        );
        renderChartTab();
      });
    });

    // List edit/delete delegation
    document.getElementById("records-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const rec = allRecords.find((r) => r.id === id);
      if (!rec) return;

      if (btn.dataset.action === "edit") {
        openRecordModal(rec);
      } else if (btn.dataset.action === "delete") {
        let details = `Sei sicuro di voler eliminare la misurazione del ${rec.date} alle ${rec.time}`;
        if (hasPressure(rec)) details += ` (Pressione ${Math.round(rec.maxVal)}/${Math.round(rec.minVal)})`;
        if (hasGlycemia(rec)) details += ` (Glicemia ${Math.round(rec.glycemiaVal)} mg/dL)`;
        details += "?";
        openConfirm("Elimina Rilevazione", details, "Elimina", () => {
          allRecords = allRecords.filter((r) => r.id !== id);
          saveRecords(allRecords);
          renderAll();
          showToast("Rilevazione eliminata");
        });
      }
    });

    // FAB & empty state buttons
    document.getElementById("fab-add").addEventListener("click", () => openRecordModal());
    document.getElementById("empty-add-btn").addEventListener("click", () => openRecordModal());
    document.getElementById("empty-sample-btn").addEventListener("click", () => {
      allRecords = getSampleRecords();
      saveRecords(allRecords);
      renderAll();
      showToast("Dati di esempio caricati");
    });

    // Record modal form
    document.getElementById("modal-cancel-btn").addEventListener("click", closeRecordModal);
    document.getElementById("record-modal").addEventListener("click", (e) => {
      if (e.target.id === "record-modal") closeRecordModal();
    });
    document.getElementById("record-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const dateVal = document.getElementById("input-date").value.trim();
      const timeVal = document.getElementById("input-time").value.trim();
      const maxStr = document.getElementById("input-max").value.trim().replace(",", ".");
      const minStr = document.getElementById("input-min").value.trim().replace(",", ".");
      const glyStr = document.getElementById("input-gly").value.trim().replace(",", ".");
      const notesVal = document.getElementById("input-notes").value.trim();
      const errEl = document.getElementById("form-error");

      const maxNum = Number.parseFloat(maxStr);
      const minNum = Number.parseFloat(minStr);
      const glyNum = Number.parseFloat(glyStr);

      const hasPInput = maxStr !== "" || minStr !== "";
      const hasGInput = glyStr !== "";

      let errMsg = "";
      if (!dateVal) errMsg = "Inserisci una data valida";
      else if (!timeVal) errMsg = "Inserisci un'ora valida";
      else if (!hasPInput && !hasGInput) {
        errMsg = "Inserisci almeno un valore di Pressione (Max e Min) oppure di Glicemia.";
      } else if (hasPInput && (!Number.isFinite(maxNum) || !Number.isFinite(minNum) || maxNum <= 0 || minNum <= 0)) {
        errMsg = "Per registrare la pressione inserisci sia il valore Max che Min validi.";
      } else if (hasGInput && (!Number.isFinite(glyNum) || glyNum <= 0)) {
        errMsg = "Inserisci un valore numerico valido per la glicemia.";
      }

      if (errMsg) {
        errEl.textContent = errMsg;
        errEl.classList.remove("hidden");
        return;
      }

      const timestamp = parseDateTime(dateVal, timeVal);
      const recordData = {
        id: editingId || generateId(),
        date: dateVal,
        time: timeVal,
        maxVal: hasPInput ? maxNum : 0,
        minVal: hasPInput ? minNum : 0,
        glycemiaVal: hasGInput ? glyNum : null,
        notes: notesVal,
        timestamp
      };

      if (editingId) {
        allRecords = allRecords.map((r) => (r.id === editingId ? recordData : r));
      } else {
        allRecords.unshift(recordData);
      }
      allRecords.sort((a, b) => b.timestamp - a.timestamp);
      saveRecords(allRecords);
      closeRecordModal();
      renderAll();
      showToast(editingId ? "Misurazione aggiornata" : "Misurazione salvata");
    });

    // Confirm modal
    document.getElementById("confirm-cancel-btn").addEventListener("click", closeConfirm);
    document.getElementById("confirm-ok-btn").addEventListener("click", () => {
      const cb = confirmCallback;
      closeConfirm();
      if (cb) cb();
    });

    // Chart PDF buttons
    document.getElementById("chart-share-pdf-btn").addEventListener("click", () => {
      handleExportPdf(getFilteredRecords(false), FILTER_LABELS[timeFilter], true);
    });
    document.getElementById("chart-save-pdf-btn").addEventListener("click", () => {
      handleExportPdf(getFilteredRecords(false), FILTER_LABELS[timeFilter], false);
    });

    // Export tab buttons
    const fileInput = document.getElementById("csv-file-input");
    document.getElementById("import-csv-btn").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      const text = await file.text();
      const imported = parseCsv(text);
      let added = 0;
      for (const item of imported) {
        const dup = allRecords.some(
          (r) =>
            r.date === item.date &&
            r.time === item.time &&
            r.maxVal === item.maxVal &&
            r.minVal === item.minVal &&
            r.glycemiaVal === item.glycemiaVal
        );
        if (!dup) {
          allRecords.push(item);
          added++;
        }
      }
      allRecords.sort((a, b) => b.timestamp - a.timestamp);
      saveRecords(allRecords);
      renderAll();
      showToast(
        added > 0
          ? `Importate con successo ${added} nuove misurazioni!`
          : "Nessuna nuova misurazione trovata o file già importato."
      );
    });

    document.getElementById("export-share-pdf-btn").addEventListener("click", () => {
      handleExportPdf(allRecords, "Tutte le misurazioni", true);
    });
    document.getElementById("export-save-pdf-btn").addEventListener("click", () => {
      handleExportPdf(allRecords, "Tutte le misurazioni", false);
    });

    document.getElementById("export-share-csv-btn").addEventListener("click", () => {
      if (!allRecords.length) {
        showToast("Nessun dato da esportare");
        return;
      }
      const blob = new Blob([generateCsv(allRecords)], { type: "text/csv;charset=utf-8" });
      shareOrDownloadFile(
        blob,
        "misurazioni_valori.csv",
        "Esportazione CSV Diario Valori",
        "In allegato il file CSV con le misurazioni registrate."
      );
    });

    document.getElementById("export-save-csv-btn").addEventListener("click", () => {
      if (!allRecords.length) {
        showToast("Nessun dato da esportare");
        return;
      }
      const blob = new Blob([generateCsv(allRecords)], { type: "text/csv;charset=utf-8" });
      downloadBlob(blob, "misurazioni_valori.csv");
      showToast("File CSV salvato!");
    });

    document.getElementById("export-copy-csv-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(generateCsv(allRecords));
        showToast("CSV copiato negli appunti!");
      } catch {
        showToast("Impossibile copiare negli appunti");
      }
    });

    document.getElementById("reset-sample-btn").addEventListener("click", () => {
      allRecords = getSampleRecords();
      saveRecords(allRecords);
      renderAll();
      showToast("Dati di prova caricati");
    });

    document.getElementById("clear-all-btn").addEventListener("click", () => {
      openConfirm(
        "Eliminare tutti i dati?",
        "Questa operazione cancellerà permanentemente tutte le misurazioni salvate sul dispositivo.",
        "Conferma Eliminazione",
        () => {
          allRecords = [];
          saveRecords(allRecords);
          renderAll();
          showToast("Tutti i dati sono stati cancellati");
        }
      );
    });

    setupAuth();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("Registrazione Service Worker fallita:", err);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
