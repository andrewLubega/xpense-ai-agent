// block7_buildRowsAndCheckBudget — paste into the function's CODE tab (replace everything)

function parseMaybeJSON(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return v;
  let s = v.trim();
  // strip ```json fences that AI models sometimes add
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(s); } catch (e) { return v; }
}

function parseCSV(text) {
  const rows = []; let row = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ""));
}

// Turns whatever "Fetch Google Sheet" returns into an array of row arrays
function toRows(v) {
  const p = parseMaybeJSON(v);
  if (!p) return [];
  if (Array.isArray(p)) {
    if (p.length && !Array.isArray(p[0]) && typeof p[0] === "object") {
      const keys = Object.keys(p[0]);
      return [keys, ...p.map(o => keys.map(k => o[k]))];
    }
    return p;
  }
  if (typeof p === "object" && Array.isArray(p.values)) return p.values;
  if (typeof p === "string") return parseCSV(p);
  return [];
}

// Array of objects keyed by the header row (case-insensitive lookup via norm())
function toRecords(v) {
  const rows = toRows(v);
  if (rows.length < 1) return [];
  const header = rows[0].map(h => norm(h));
  return rows.slice(1).map(r => {
    const o = {}; header.forEach((h, i) => { o[h] = r[i] === undefined ? "" : r[i]; }); return o;
  });
}

function norm(s) { return String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); }
function num(s) { const n = parseFloat(String(s).replace(/[$,%\s]/g, "")); return isNaN(n) ? 0 : n; }
function money(n) { return "$" + n.toFixed(2); }
function csvCell(v) { const s = String(v === undefined || v === null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function isoDate(d) { return d.toISOString().slice(0, 10); }

// Plaid categories that are NOT spending (money moving between accounts, paychecks, card payments)
const NON_SPEND = ["TRANSFER", "INCOME", "LOAN_PAYMENTS", "LOAN_DISBURSEMENTS", "PAYMENT"];

// Read an input field from this block's configuration (falls back to the workflow variable)
function input(key, fallbackVar) {
  const v = ai.config ? ai.config[key] : undefined;
  return (v !== undefined && v !== null && String(v).trim() !== "") ? v : ai.vars[fallbackVar];
}
// Write a result into the variable name typed in this block's configuration
function output(key, defaultName, value) {
  const name = (ai.config && ai.config[key]) ? String(ai.config[key]).replace(/[{}\s]/g, "") : defaultName;
  ai.vars[name] = value;
}

function buildRowsAndCheckBudget() {
  const txns = parseMaybeJSON(input("txns_input", "newTransactions")) || [];
  let cats = parseMaybeJSON(input("cats_input", "categorized")) || [];
  if (cats && !Array.isArray(cats)) cats = cats.transactions || cats.results || [];
  const catById = {}; cats.forEach(c => { catById[c.id] = c; });

  const now = new Date();
  const loggedAt = now.toISOString().replace("T", " ").slice(0, 16);

  // 1) rows for the sheet
  const rows = txns.map(t => {
    const c = catById[t.id] || {};
    t.ai_category = c.category || "Other";
    return [t.id, t.date, t.merchant, t.amount.toFixed(2), t.plaid_category, t.ai_category, c.reason || "", loggedAt]
      .map(csvCell).join(",");
  });
  output("rows_output", "sheetRows", rows.join("\n"));

  // 2) month-to-date totals = what's already in the sheet + what we're adding now
  const month = isoDate(now).slice(0, 7);
  const totals = {};
  const add = (cat, amt, date) => { if (String(date).slice(0, 7) === month) totals[cat] = (totals[cat] || 0) + amt; };
  toRecords(input("sheet_input", "sheetData")).forEach(r => add(r.ai_category || "Other", num(r.amount), r.date));
  txns.forEach(t => add(t.ai_category, t.amount, t.date));

  // 3) compare with budgets
  const budgets = toRecords(input("budget_input", "budgetData")).filter(b => b.category);
  const lines = ["| Category | Spent (month) | Limit | Used |", "|---|---|---|---|"];
  const alerts = [];
  budgets.forEach(b => {
    const limit = num(b.monthly_limit);
    let alertAt = num(b.alert_at) || 80;
    if (alertAt <= 1) alertAt = alertAt * 100;           // sheet may store 80% as 0.8
    const spent = totals[b.category] || 0;
    const pct = limit > 0 ? (spent / limit) * 100 : 0;
    lines.push(`| ${b.category} | ${money(spent)} | ${money(limit)} | ${pct.toFixed(0)}% |`);
    if (limit > 0 && pct >= 100) alerts.push(`OVER BUDGET: ${b.category} — ${money(spent)} of ${money(limit)} (${pct.toFixed(0)}%)`);
    else if (limit > 0 && pct >= alertAt) alerts.push(`WARNING: ${b.category} — ${money(spent)} of ${money(limit)} (${pct.toFixed(0)}%)`);
  });

  output("status_output", "budgetStatus", lines.join("\n"));
  output("alert_output", "alertSummary", alerts.length ? alerts.join("\n") : "All categories are within budget.");
  output("over_output", "overBudget", alerts.length ? "yes" : "no");
}

buildRowsAndCheckBudget();
