// renderEmail — paste into the function's CODE tab (replace everything)
// Builds the HTML email: header card, hero total, donut chart (QuickChart image), budget bars, AI notes.

// ---------- helpers ----------
function parseMaybeJSON(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return v;
  let s = v.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(s); } catch (e) { return v; }
}
function parseCSV(text) {
  const rows = []; let row = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ""));
}
function toRows(v) {
  const p = parseMaybeJSON(v);
  if (!p) return [];
  if (Array.isArray(p)) {
    if (p.length && !Array.isArray(p[0]) && typeof p[0] === "object") { const k = Object.keys(p[0]); return [k, ...p.map(o => k.map(x => o[x]))]; }
    return p;
  }
  if (typeof p === "object" && Array.isArray(p.values)) return p.values;
  if (typeof p === "string") return parseCSV(p);
  return [];
}
function norm(s) { return String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); }
function toRecords(v) {
  const rows = toRows(v); if (rows.length < 1) return [];
  const h = rows[0].map(norm);
  return rows.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i] === undefined ? "" : r[i]; }); return o; });
}
function num(s) { const n = parseFloat(String(s).replace(/[$,%\s]/g, "")); return isNaN(n) ? 0 : n; }
function money(n) { return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function input(key, fallbackVar) {
  const v = ai.config ? ai.config[key] : undefined;
  return (v !== undefined && v !== null && String(v).trim() !== "") ? v : ai.vars[fallbackVar];
}
function output(key, defaultName, value) {
  const name = (ai.config && ai.config[key]) ? String(ai.config[key]).replace(/[{}\s]/g, "") : defaultName;
  ai.vars[name] = value;
}

// ---------- design tokens (validated reference palette, light mode) ----------
const INK = "#0b0b0b", INK2 = "#52514e", MUTED = "#8a8983", SURFACE = "#fcfcfb", TRACK = "#ecebe7", BRAND = "#1f6f4a";
const SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4"];   // fixed order, never cycled
const OTHER_GRAY = "#b4b2a9";
const STATUS = { good: "#0ca30c", warning: "#fab219", critical: "#d03b3b" };

function renderEmail() {
  const type = String(input("report_type", "reportType") || "daily").toLowerCase().includes("week") ? "weekly" : "daily";
  const recs = toRecords(input("sheet_input", "sheetData"));
  // Add the rows THIS run just logged ({{sheetRows}}): sheetData was fetched before they were written
  const seen = new Set(recs.map(r => String(r.transaction_id)));
  const COLS = ["transaction_id", "date", "merchant", "amount", "plaid_category", "ai_category", "ai_reason", "logged_at"];
  const newRows = input("new_rows_input", "sheetRows");
  if (type === "daily" && newRows && String(newRows).trim()) {
    parseCSV(String(newRows)).forEach(r => {
      const o = {}; COLS.forEach((k, i) => { o[k] = r[i] === undefined ? "" : r[i]; });
      if (o.transaction_id && !seen.has(o.transaction_id)) { recs.push(o); seen.add(o.transaction_id); }
    });
  }
  const budgets = toRecords(input("budget_input", "budgetData")).filter(b => b.category);
  const aiText = String(input("notes_input", type === "weekly" ? "weeklyReport" : "alertEmail") || "");

  const now = new Date();
  const today = now.toISOString().slice(0, 10), month = today.slice(0, 7);
  const weekStart = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
  const monthName = now.toLocaleString("en-US", { month: "long", year: "numeric" });

  // Month-to-date by category (bars) and the donut period (weekly = last 7 days, daily = month)
  const mtd = {}, donut = {};
  recs.forEach(r => {
    const c = r.ai_category || "Other", a = num(r.amount), d = String(r.date);
    if (d.slice(0, 7) === month) mtd[c] = (mtd[c] || 0) + a;
    const inDonut = type === "weekly" ? (d > weekStart && d <= today) : d.slice(0, 7) === month;
    if (inDonut) donut[c] = (donut[c] || 0) + a;
  });
  const donutTotal = Object.values(donut).reduce((s, v) => s + v, 0);

  // Donut: top 5 + "Everything else" (max 6 slices)
  const sorted = Object.entries(donut).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5), rest = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
  const slices = top.map(([c, v], i) => ({ label: c, value: v, color: SERIES[i] }));
  if (rest > 0) slices.push({ label: "Everything else", value: rest, color: OTHER_GRAY });

  const chart = {
    type: "doughnut",
    data: { labels: slices.map(s => s.label), datasets: [{ data: slices.map(s => Math.round(s.value * 100) / 100), backgroundColor: slices.map(s => s.color), borderColor: "#ffffff", borderWidth: 2 }] },
    options: { cutoutPercentage: 62, legend: { display: false }, plugins: { datalabels: { display: false } } }
  };
  const chartUrl = "https://quickchart.io/chart?w=280&h=280&bkg=transparent&c=" + encodeURIComponent(JSON.stringify(chart));

  const legendRows = slices.map(s => {
    const pct = donutTotal ? Math.round(s.value / donutTotal * 100) : 0;
    return `<tr><td style="padding:4px 8px 4px 0;width:12px"><div style="width:10px;height:10px;border-radius:5px;background:${s.color}"></div></td>
      <td style="padding:4px 0;font-size:14px;color:${INK}">${esc(s.label)}</td>
      <td style="padding:4px 0 4px 12px;font-size:14px;color:${INK};text-align:right;white-space:nowrap">${money(s.value)}</td>
      <td style="padding:4px 0 4px 8px;font-size:13px;color:${INK2};text-align:right">${pct}%</td></tr>`;
  }).join("");

  // Budget bars, sorted by % used (most urgent first); only categories with spending
  const bars = budgets.map(b => {
    const limit = num(b.monthly_limit); let alertAt = num(b.alert_at) || 80; if (alertAt <= 1) alertAt *= 100;
    const spent = mtd[b.category] || 0, pct = limit > 0 ? spent / limit * 100 : 0;
    const state = pct >= 100 ? "critical" : pct >= alertAt ? "warning" : "good";
    return { name: b.category, spent, limit, pct, state };
  }).filter(b => b.spent > 0).sort((a, b) => b.pct - a.pct);

  const label = { critical: "&#9650; Over budget", warning: "&#9679; Near limit", good: "&#10003; On track" };
  const barHtml = bars.map(b => {
    const w = Math.max(2, Math.min(100, b.pct));
    const pctTxt = b.pct >= 1000 ? Math.round(b.pct / 100) / 10 + "k%" : Math.round(b.pct) + "%";
    return `<tr><td style="padding:14px 0 0">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
        <td style="font-size:15px;font-weight:600;color:${INK}">${esc(b.name)}</td>
        <td style="font-size:15px;font-weight:600;color:${INK};text-align:right">${pctTxt}</td></tr></table>
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-top:6px"><tr>
        <td style="background:${TRACK};border-radius:6px;height:10px;line-height:10px;font-size:0">
          <div style="width:${w.toFixed(1)}%;background:${STATUS[b.state]};height:10px;border-radius:6px"></div></td></tr></table>
      <div style="font-size:13px;color:${INK2};margin-top:5px">${label[b.state]} &middot; ${money(b.spent)} of ${money(b.limit)}</div>
    </td></tr>`;
  }).join("");

  // AI notes: strip Markdown symbols, one paragraph per line
  const notes = aiText.replace(/\*\*|__|^#+\s*/gm, "").split(/\n+/).map(l => l.trim()).filter(Boolean)
    .map(l => `<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${INK}">${esc(l)}</p>`).join("");

  const title = type === "weekly" ? "Weekly spending report" : "Daily expense report";
  const sub = type === "weekly" ? `from Xpense &middot; ${weekStart} to ${today}` : `from Xpense &middot; with budget warnings`;
  const heroLabel = type === "weekly" ? "Spent in the last 7 days" : `Spent in ${monthName}`;
  const overCount = bars.filter(b => b.state === "critical").length;

  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#eef0ec;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;background:${SURFACE};border-radius:16px;padding:28px">
  <tr><td>
    <table cellpadding="0" cellspacing="0" role="presentation"><tr>
      <td style="width:52px;height:52px;border-radius:26px;background:${BRAND};text-align:center;vertical-align:middle;color:#fff;font-size:24px">&#9993;</td>
      <td style="padding-left:14px"><div style="font-size:20px;font-weight:700;color:${INK}">${title}</div>
        <div style="font-size:14px;color:${INK2}">${sub}</div></td></tr></table>
  </td></tr>
  <tr><td style="padding-top:24px">
    <div style="font-size:13px;color:${INK2}">${heroLabel}</div>
    <div style="font-size:34px;font-weight:700;color:${INK};letter-spacing:-0.5px">${money(donutTotal)}</div>
    ${overCount ? `<div style="font-size:14px;color:${INK};margin-top:2px">&#9650; ${overCount} ${overCount === 1 ? "category is" : "categories are"} over budget</div>` : `<div style="font-size:14px;color:${INK};margin-top:2px">&#10003; Every category is within budget</div>`}
  </td></tr>
  <tr><td style="padding-top:20px">
    <div style="font-size:15px;font-weight:600;color:${INK};margin-bottom:8px">Where it went</div>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
      <td style="width:150px;vertical-align:middle"><img src="${chartUrl}" width="140" height="140" alt="Donut chart of spending by category" style="display:block"></td>
      <td style="vertical-align:middle"><table width="100%" cellpadding="0" cellspacing="0" role="presentation">${legendRows}</table></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding-top:22px;border-top:1px solid ${TRACK};margin-top:20px">
    <div style="font-size:15px;font-weight:600;color:${INK};padding-top:18px">Budgets this month</div>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">${barHtml}</table>
  </td></tr>
  ${notes ? `<tr><td style="padding-top:22px"><div style="background:#f3f5f1;border-radius:12px;padding:16px">
    <div style="font-size:13px;font-weight:600;color:${BRAND};margin-bottom:8px">What your agent suggests</div>${notes}</div></td></tr>` : ""}
  <tr><td style="padding-top:18px;font-size:12px;color:${MUTED}">Sent automatically by your Xpense agent. Budgets live in the Budgets tab of your sheet.</td></tr>
</table></td></tr></table></body></html>`;

  output("html_output", "emailHtml", html);
}

renderEmail();
