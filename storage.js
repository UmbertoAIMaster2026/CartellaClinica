(() => {
  const STORAGE_KEY = "diario_valori_records_v1";

  function generateId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function hasPressure(r) {
    return Number(r.maxVal) > 0 && Number(r.minVal) > 0;
  }

  function hasGlycemia(r) {
    return r.glycemiaVal !== null && r.glycemiaVal !== undefined && Number(r.glycemiaVal) > 0;
  }

  function formatDateYMD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatTimeHM(dateObj) {
    const hh = String(dateObj.getHours()).padStart(2, "0");
    const mm = String(dateObj.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function normalizeDate(dateStr) {
    const s = String(dateStr || "").trim();
    let match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (match) {
      return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
    }
    match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (match) {
      return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    }
    return s;
  }

  function parseDateTime(dateStr, timeStr) {
    const norm = normalizeDate(dateStr);
    const t = (timeStr || "12:00").trim();
    const dm = norm.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const tm = t.match(/^(\d{1,2}):(\d{2})$/);
    if (dm) {
      const year = Number(dm[1]);
      const month = Number(dm[2]) - 1;
      const day = Number(dm[3]);
      const hour = tm ? Number(tm[1]) : 12;
      const min = tm ? Number(tm[2]) : 0;
      const dt = new Date(year, month, day, hour, min, 0, 0);
      if (!Number.isNaN(dt.getTime())) {
        return dt.getTime();
      }
    }
    return Date.now();
  }

  function getSampleRecords() {
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    const d4 = new Date(now - 4 * oneDay);
    const d3 = new Date(now - 3 * oneDay);
    const d2 = new Date(now - 2 * oneDay);
    const d1 = new Date(now - 1 * oneDay);
    const d0 = new Date(now);

    return [
      {
        id: generateId(),
        date: formatDateYMD(d4),
        time: "08:15",
        maxVal: 125,
        minVal: 82,
        glycemiaVal: 92,
        notes: "A riposo, prima colazione",
        timestamp: now - 4 * oneDay + 8 * 3600000
      },
      {
        id: generateId(),
        date: formatDateYMD(d3),
        time: "13:30",
        maxVal: 130,
        minVal: 85,
        glycemiaVal: 128,
        notes: "Post pranzo",
        timestamp: now - 3 * oneDay + 13 * 3600000
      },
      {
        id: generateId(),
        date: formatDateYMD(d2),
        time: "08:00",
        maxVal: 118,
        minVal: 78,
        glycemiaVal: 88,
        notes: "Mattina a digiuno",
        timestamp: now - 2 * oneDay + 8 * 3600000
      },
      {
        id: generateId(),
        date: formatDateYMD(d1),
        time: "18:45",
        maxVal: 122,
        minVal: 80,
        glycemiaVal: 105,
        notes: "Serale, post passeggiata",
        timestamp: now - 1 * oneDay + 18 * 3600000
      },
      {
        id: generateId(),
        date: formatDateYMD(d0),
        time: formatTimeHM(d0),
        maxVal: 120,
        minVal: 79,
        glycemiaVal: 95,
        notes: "Misurazione odierna a riposo",
        timestamp: now
      }
    ].sort((a, b) => b.timestamp - a.timestamp);
  }

  function saveRecords(records) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (e) {
      console.error("Errore salvataggio localStorage:", e);
      return false;
    }
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        const initial = getSampleRecords();
        saveRecords(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((r) => ({
          id: r.id || generateId(),
          date: r.date || "",
          time: r.time || "",
          maxVal: Number(r.maxVal) || 0,
          minVal: Number(r.minVal) || 0,
          glycemiaVal:
            r.glycemiaVal !== null && r.glycemiaVal !== undefined
              ? Number(r.glycemiaVal)
              : null,
          notes: r.notes || "",
          timestamp: Number(r.timestamp) || Date.now()
        }))
        .sort((a, b) => b.timestamp - a.timestamp);
    } catch (e) {
      console.error("Errore lettura localStorage:", e);
      return [];
    }
  }

  function formatNum(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return "";
    return n % 1 === 0 ? String(Math.round(n)) : String(n);
  }

  function generateCsv(records) {
    const lines = ["Data;Ora;Valore_Max;Valore_Min;Glicemia;Note"];
    const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
    for (const r of sorted) {
      const sanitizedNotes = String(r.notes || "")
        .replace(/"/g, '""')
        .replace(/\r?\n/g, " ");
      const maxStr = formatNum(r.maxVal);
      const minStr = formatNum(r.minVal);
      const glyStr = hasGlycemia(r) ? formatNum(r.glycemiaVal) : "";
      lines.push(`${r.date};${r.time};${maxStr};${minStr};${glyStr};"${sanitizedNotes}"`);
    }
    return lines.join("\n") + "\n";
  }

  function parseCsvLine(line, delimiter) {
    const tokens = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === delimiter && !inQuotes) {
        tokens.push(current.trim());
        current = "";
      } else {
        current += c;
      }
    }
    tokens.push(current.trim());
    return tokens;
  }

  function parseCsv(csvText) {
    const lines = String(csvText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return [];

    const first = lines[0];
    const semiCount = (first.match(/;/g) || []).length;
    const commaCount = (first.match(/,/g) || []).length;
    const tabCount = (first.match(/\t/g) || []).length;
    const delimiter =
      semiCount >= commaCount && semiCount > 0
        ? ";"
        : tabCount > commaCount
        ? "\t"
        : ",";

    const rowsTokens = lines.map((l) => parseCsvLine(l, delimiter));
    if (rowsTokens.length === 0) return [];

    const header = rowsTokens[0].map((h) => h.toLowerCase().trim());
    let hasHeader = false;
    let dateIdx = 0;
    let timeIdx = 1;
    let maxIdx = 2;
    let minIdx = 3;
    let glycemiaIdx = null;
    let notesIdx = 4;

    if (
      header.some(
        (h) =>
          h.includes("data") ||
          h.includes("date") ||
          h.includes("ora") ||
          h.includes("max") ||
          h.includes("glic")
      )
    ) {
      hasHeader = true;
      header.forEach((title, idx) => {
        if (title.includes("data") || title.includes("date") || title.includes("giorno")) {
          dateIdx = idx;
        } else if (title.includes("ora") || title.includes("time") || title.includes("orario")) {
          timeIdx = idx;
        } else if (title.includes("max") || title.includes("sist") || title.includes("sys")) {
          maxIdx = idx;
        } else if (title.includes("min") || title.includes("diast") || title.includes("dia")) {
          minIdx = idx;
        } else if (
          title.includes("glic") ||
          title.includes("gluc") ||
          title.includes("glyc") ||
          title.includes("sugar")
        ) {
          glycemiaIdx = idx;
        } else if (
          title.includes("note") ||
          title.includes("nota") ||
          title.includes("desc") ||
          title.includes("comment")
        ) {
          notesIdx = idx;
        }
      });
    } else if (rowsTokens[0].length >= 6) {
      glycemiaIdx = 4;
      notesIdx = 5;
    }

    const dataRows = hasHeader ? rowsTokens.slice(1) : rowsTokens;
    const records = [];

    for (const tokens of dataRows) {
      if (!tokens.length) continue;
      const date = (tokens[dateIdx] || "").trim();
      const time = (tokens[timeIdx] || "").trim();
      if (!date) continue;

      const maxStr = (tokens[maxIdx] || "").replace(",", ".").trim();
      const minStr = (tokens[minIdx] || "").replace(",", ".").trim();
      const maxVal = Number.parseFloat(maxStr) || 0;
      const minVal = Number.parseFloat(minStr) || 0;

      const glyStr =
        glycemiaIdx !== null ? (tokens[glycemiaIdx] || "").replace(",", ".").trim() : "";
      const parsedGly = Number.parseFloat(glyStr);
      const glycemiaVal = Number.isFinite(parsedGly) && parsedGly > 0 ? parsedGly : null;

      const notes = (notesIdx < tokens.length ? tokens[notesIdx] : "").trim();

      if ((maxVal > 0 && minVal > 0) || (glycemiaVal !== null && glycemiaVal > 0)) {
        const normDate = normalizeDate(date);
        const normTime = time || "12:00";
        records.push({
          id: generateId(),
          date: normDate,
          time: normTime,
          maxVal,
          minVal,
          glycemiaVal,
          notes,
          timestamp: parseDateTime(normDate, normTime)
        });
      }
    }

    return records.sort((a, b) => b.timestamp - a.timestamp);
  }

  window.DiarioStorage = {
    generateId,
    hasPressure,
    hasGlycemia,
    formatDateYMD,
    formatTimeHM,
    normalizeDate,
    parseDateTime,
    getSampleRecords,
    loadRecords,
    saveRecords,
    generateCsv,
    parseCsv
  };
})();
