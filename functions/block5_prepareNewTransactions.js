// block5_prepareNewTransactions — paste into the function's CODE tab (replace everything)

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

function prepareNewTransactions() {
  const plaid = parseMaybeJSON(input("plaid_input", "plaidResult")) || {};
  const added = plaid.added || plaid.transactions || [];
  const logged = new Set(toRecords(input("sheet_input", "sheetData")).map(r => String(r.transaction_id || "").trim()));
  const lookback = num(ai.vars.lookbackDays) || 45;
  const cutoff = isoDate(new Date(Date.now() - lookback * 86400000));

  const fresh = added
    .filter(t => !t.pending)                                   // skip pending: they can still change
    .filter(t => t.amount > 0)                                 // positive = money out
    .filter(t => {
      const pfc = (t.personal_finance_category && t.personal_finance_category.primary) || "";
      return !NON_SPEND.some(x => pfc.includes(x));
    })
    .filter(t => (t.date || "") >= cutoff)
    .filter(t => !logged.has(t.transaction_id))                // already in the sheet -> skip
    .map(t => ({
      id: t.transaction_id,
      date: t.date,
      merchant: t.merchant_name || t.name || "Unknown",
      description: t.name || "",
      amount: Math.round(t.amount * 100) / 100,
      plaid_category: (t.personal_finance_category && t.personal_finance_category.primary) || "",
      plaid_detail: (t.personal_finance_category && t.personal_finance_category.detailed) || ""
    }));

  output("txns_output", "newTransactions", JSON.stringify(fresh));
  output("count_output", "newCount", String(fresh.length));
  if (ai.log) ai.log("New transactions to log: " + fresh.length);
}

prepareNewTransactions();
