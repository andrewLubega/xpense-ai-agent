// weekly_block4_weeklyStats — paste into the function's CODE tab (replace everything)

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

function weeklyStats() {
  const recs = toRecords(input("sheet_input", "sheetData"));
  const now = new Date();
  const d7 = isoDate(new Date(now - 7 * 86400000));
  const d14 = isoDate(new Date(now - 14 * 86400000));
  const today = isoDate(now);
  const month = today.slice(0, 7);

  const sum = (list) => list.reduce((s, r) => s + num(r.amount), 0);
  const thisWeek = recs.filter(r => r.date > d7 && r.date <= today);
  const lastWeek = recs.filter(r => r.date > d14 && r.date <= d7);
  const byCat = {}; thisWeek.forEach(r => { const c = r.ai_category || "Other"; byCat[c] = (byCat[c] || 0) + num(r.amount); });
  const byMerchant = {}; thisWeek.forEach(r => { byMerchant[r.merchant] = (byMerchant[r.merchant] || 0) + num(r.amount); });
  const mtd = {}; recs.filter(r => String(r.date).slice(0, 7) === month).forEach(r => { const c = r.ai_category || "Other"; mtd[c] = (mtd[c] || 0) + num(r.amount); });

  const tw = sum(thisWeek), lw = sum(lastWeek);
  const change = lw > 0 ? ((tw - lw) / lw * 100).toFixed(0) + "%" : "n/a";
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  const out = [];
  out.push(`Week: ${d7} to ${today}`);
  out.push(`Total spent this week: ${money(tw)} across ${thisWeek.length} transactions (last week: ${money(lw)}, change: ${change})`);
  out.push("", "This week by category:");
  Object.entries(byCat).sort((a, b) => b[1] - a[1]).forEach(([c, v]) => out.push(`- ${c}: ${money(v)}`));
  out.push("", "Top merchants this week:");
  Object.entries(byMerchant).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([m, v]) => out.push(`- ${m}: ${money(v)}`));
  out.push("", `Month-to-date vs budget (day ${dayOfMonth} of ${daysInMonth}, ${(dayOfMonth / daysInMonth * 100).toFixed(0)}% of month elapsed):`);
  toRecords(input("budget_input", "budgetData")).filter(b => b.category).forEach(b => {
    const limit = num(b.monthly_limit), spent = mtd[b.category] || 0;
    out.push(`- ${b.category}: ${money(spent)} of ${money(limit)} (${limit ? (spent / limit * 100).toFixed(0) : 0}%)`);
  });
  output("stats_output", "weeklyStats", out.join("\n"));
}

weeklyStats();
