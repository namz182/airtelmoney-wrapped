const rowPattern =
  /^\s*(\d{1,2}[\/-]\d{1,2}[\/-](?:\d{4}|\d{2}))\s+(.*?)\s+(-{1,2}|[–—]|[\d,]+(?:\.\d+)?)\s+(-{1,2}|[–—]|[\d,]+(?:\.\d+)?)\s+(-?[\d,]+(?:\.\d+)?)\s*$/;
const n = (s) => (/^[-–—]+$/.test(s) ? 0 : Number(s.replaceAll(",", "")));
const cleanName = (raw) =>
  String(raw ?? "")
    .replace(/^[\s.,:–-]+/, "")
    .replace(/^\+?\d[\d -]{5,}\s*[,.:–-]*\s*/, "")
    .replace(/^[\s.,:–-]+/, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(
      /\s+(?:ref(?:erence)?|transaction id|msisdn|(?:mobile|phone)(?:\s+number|\s*[:=]|(?=\s+\+?\d)))\b.*$/i,
      "",
    )
    .replace(/\s*[:|-]?\s*\+?\d[\d\s-]{5,}\s*$/, "")
    .replace(/[\s.,:–-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
const humanName = (raw) => {
  const v = cleanName(raw);
  return v.length >= 2 && v.length <= 80 && /^\p{L}[\p{L}\p{M} .’'-]*$/u.test(v)
    ? v
    : "";
};
const sentPattern =
  /^(?:money\s+)?(?:sent(?:\s+money)?|send(?:\s+money)?|transfer(?:red)?)\s+to\b[\s:–-]*(.*)$/i;
const incomingPattern =
  /^(?:(?:money\s+)?(?:received(?:\s+money)?|transfer(?:red)?)|incoming\s+transfer)\s+from\b[\s:–-]*(.*)$/i;
const incomingInstitution =
  /^(?:zanaco|absa|stanbic|fnb|indo zambia|standard chartered|access bank|izb|ecobank|uba|atlas mara|zanaco xpress|bank of|nfs|eft|rtgs)\b/i;
const agentPattern =
  /^(?:money\s+)?(?:(?:cash\s+)?withdraw(?:n|al)?|cash[ -]?out)\s+(?:from|by|at|via)\b[\s:–-]*(.*)$/i;
const metadata =
  /\b(?:receiving\s+(?:t\s*\.?\s*i\s*\.?\s*d|transaction\s+id)|(?:sender|receiver)\s+tid|tid|transaction\s+id|reference(?:\s+no)?)\b/i;
const nonPerson =
  /\b(?:airtel|self|service|merchant|agent|wallet|bank|fee|business|ltd|limited|zamtel|mtn|receiving|unknown|unnamed|customer|recipient|beneficiary|not available|reference|number|phone|tid|system|account)\b/i;
const personName = (raw) => {
  const name = humanName(raw?.split(metadata)[0]);
  return name &&
    !nonPerson.test(name) &&
    /[\p{L}\p{M}]{2,}[ .’-]+[\p{L}\p{M}]{2,}/u.test(name) &&
    name.includes(" ")
    ? name
    : "";
};
const agentName = (raw) => {
  const name = humanName(raw?.split(metadata)[0]);
  return name &&
    !/^(?:(?:an?\s+)?agent|airtel(?:\s+money)?(?:\s+agent)?|unknown|unnamed|not available|none)$/i.test(
      name,
    )
    ? name
    : "";
};
const dateText =
  "(\\d{1,2})[ \u00a0/-]+([A-Za-z]{3,9})[ \u00a0/-]+(\\d{4}|\\d{2})(?!\\d)";
const monthKeys = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
function isoWords(day, month, year) {
  const m = monthKeys.indexOf(month.slice(0, 3).toLowerCase());
  if (m < 0) return "";
  const d = new Date(Date.UTC(+year < 100 ? 2000 + +year : +year, m, +day));
  return d.getUTCDate() === +day ? d.toISOString().slice(0, 10) : "";
}
export function statementInfo(lines) {
  const top = lines
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("<PARSED TEXT"))
      .slice(0, 20),
    header = top.join(" "),
    range = header.match(
      new RegExp(dateText + "\\s*(?:to|through|[–—-])\\s*" + dateText, "i"),
    );
  const period = range
    ? [isoWords(...range.slice(1, 4)), isoWords(...range.slice(4, 7))]
    : [];
  let holder = "";
  const generic =
    /airtel|balance statement|statement period|money statement|customer details|account summary|transaction|fictional demo|sample pdf/i;
  for (const line of top) {
    const m = line.match(
      /^\s*(?:account holder(?: name)?|customer name|subscriber name|name)\s*[:–-]\s*(.+)$/i,
    );
    if (m) {
      holder = humanName(m[1]);
      if (holder) break;
    }
  }
  if (!holder) {
    const idx = top.findIndex((l) =>
      /balance statement for the period/i.test(l),
    );
    if (idx >= 0) {
      for (let j = idx - 1; j >= Math.max(0, idx - 3); j--) {
        if (!generic.test(top[j]) && (holder = humanName(top[j]))) break;
      }
    }
  }
  const metric = (label) => {
    const line = top.find((l) => label.test(l));
    if (!line) return null;
    const number = line.match(/(-?[\d,]+(?:\.\d+)?)\s*$/);
    return number ? Number(number[1].replaceAll(",", "")) : null;
  };
  const o = metric(/^opening balance\b/i),
    c = metric(/^closing balance\b/i),
    credits = metric(/^total (?:money )?credit(?:ed)?\b/i),
    debits = metric(/^total (?:money )?debit(?:ed)?\b/i);
  const summary =
    [o, c, credits, debits].every(Number.isFinite) &&
    credits >= 0 &&
    debits >= 0 &&
    Math.abs(o + credits - debits - c) < 0.025
      ? { credits, debits }
      : null;
  return {
    summary,
    holder,
    start: period[0] && period[1] && period[0] <= period[1] ? period[0] : "",
    end: period[0] && period[1] && period[0] <= period[1] ? period[1] : "",
  };
}
function parseDate(raw) {
  const [day, month, yr] = raw.split(/[\/-]/).map(Number);
  const year = yr < 100 ? 2000 + yr : yr,
    d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCDate() === day && d.getUTCMonth() === month - 1
    ? d.toISOString().slice(0, 10)
    : "";
}
function makeRow(raw, details, credit, debit, balance = null, clock = "") {
  const date = parseDate(raw);
  if (
    !date ||
    !Number.isFinite(credit) ||
    !Number.isFinite(debit) ||
    credit > 0 === debit > 0
  )
    return null;
  const category = /withdraw|cash[ -]?out/i.test(details)
    ? "Cash out"
    : /airtime|bundle|data pack/i.test(details)
      ? "Airtime & data"
      : /merchant|pay bill|purchase|payment/i.test(details)
        ? "Payments"
        : /transfer|sent|send money|received|receive money/i.test(details)
          ? "Transfers"
          : /cash.in|deposit/i.test(details)
            ? "Cash in"
            : /fee|charge/i.test(details)
              ? "Fees"
              : "Other";
  const sent = debit > 0 ? details.match(sentPattern) : null;
  const agent =
    category === "Cash out" && debit > 0 ? details.match(agentPattern) : null;
  const incoming = credit > 0 ? details.match(incomingPattern) : null;
  const rawSender = incoming?.[1]?.replace(/^[\s.,:–-]+/, "") || "";
  const sender =
    incoming && !incomingInstitution.test(rawSender)
      ? personName(rawSender)
      : "";
  return {
    date,
    time: clockValue(clock),
    category,
    credit,
    debit,
    balance,
    sent: !!sent,
    recipient: sent ? personName(sent[1]) : "",
    agent: agent ? agentName(agent[1]) : "",
    sender,
  };
}
const clockPattern = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i;
function clockValue(raw = "") {
  const q = raw.match(clockPattern);
  if (!q) return null;
  let h = +q[1];
  const m = +q[2],
    s = +(q[3] || 0),
    ap = q[4]?.toUpperCase();
  if (m > 59 || s > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap) h = (h % 12) + (ap === "PM" ? 12 : 0);
  return h * 3600 + m * 60 + s;
}
const legacyStart = /^\s*\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\s/;
const detailStart =
  /^\s*([\w.-]+)\s+(\d{1,2}[\/-]\d{1,2}[\/-](?:\d{4}|\d{2}))\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\s*/i;
const detailTail =
  /^(.*?)\s+(?:(?:Transaction\s+)?(Successful|Completed|Success|Failed|Pending|Reversed|Declined|Cancelled|Expired))\s+((?:ZMW\s*|K\s*)?[\d,]+(?:\.\d+)?)\s+(Credit|Debit)\s+((?:ZMW\s*|K\s*)?-?[\d,]+(?:\.\d+)?)\s*$/i;
const amount = (s) =>
  Number(s.replace(/^(?:ZMW|K)\s*/i, "").replaceAll(",", ""));
const noContinuation =
  /^(?:<PARSED|disclaimer|for self.service|for (?:help|support|more)|https?:|www\.|airtel(?: money)? statement|customer name|mobile number|email address|statement period|generated date|summary|transaction (?:id|date|amount)|opening balance|closing balance|total (?:credit|debit)|page\b|details? statement|statement details)/i;
export function detectTemplate(lines) {
  if (lines.some((l) => /\bcredited\s+debited\s+balance\b/i.test(l)))
    return "legacy";
  if (
    lines.some((l) =>
      /\btransaction\s+id\b.+\btransaction\s+date\b.+\bdescription\b/i.test(l),
    ) &&
    lines.some((l) => /\b(?:credit|debit)\s+-?[\d,]+(?:\.\d+)?\s*$/i.test(l))
  )
    return "detailed";
  return "";
}
export function extractRows(lines, format = detectTemplate(lines) || "legacy") {
  const rows = [];
  let skipped = 0,
    unsuccessful = 0;
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (format === "legacy") {
      if (!legacyStart.test(line)) continue;
      const m = line.match(rowPattern);
      const row =
        m && Number.isFinite(n(m[5]))
          ? makeRow(m[1], m[2], n(m[3]), n(m[4]), n(m[5]))
          : null;
      if (row) rows.push(row);
      else skipped++;
      continue;
    }
    const begin = line.match(detailStart);
    if (!begin) continue;
    const [, id, raw, clock] = begin;
    const m = line.slice(begin[0].length).match(detailTail);
    if (!m) {
      skipped++;
      continue;
    }
    if (!/^(?:successful|completed|success)$/i.test(m[2])) {
      unsuccessful++;
      continue;
    }
    if (seen.has(id)) continue;
    let details = m[1];
    for (let j = i + 1; j < lines.length && j < i + 5; j++) {
      const tail = lines[j].trim();
      if (!tail) continue;
      if (
        detailStart.test(tail) ||
        noContinuation.test(tail) ||
        tail.length > 72 ||
        !/^[-+.,\p{L}\p{N}\p{M}'’& /]+$/u.test(tail)
      )
        break;
      details += " " + tail;
    }
    const v = amount(m[3]),
      credit = /^Credit$/i.test(m[4]);
    const row = Number.isFinite(amount(m[5]))
      ? makeRow(raw, details, credit ? v : 0, credit ? 0 : v, amount(m[5]), clock)
      : null;
    if (row) {
      seen.add(id);
      rows.push(row);
    } else skipped++;
  }
  return { rows, skipped, unsuccessful, format, ...statementInfo(lines) };
}
export function groupPdfItems(items) {
  const ys = [];
  for (const i of items) {
    if (!i.str?.trim()) continue;
    const y = i.transform[5],
      x = i.transform[4];
    let g = ys.find((a) => Math.abs(a.y - y) < 2);
    if (!g) {
      g = { y, items: [] };
      ys.push(g);
    }
    g.items.push({ x, str: i.str.trim() });
  }
  return ys
    .sort((a, b) => b.y - a.y)
    .map((g) =>
      g.items
        .sort((a, b) => a.x - b.x)
        .map((x) => x.str)
        .join(" "),
    );
}
function tally(map, name, amount) {
  if (!name) return;
  const key = name
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .replace(/[.’']/g, "");
  const entry = map.get(key) || { name, total: 0, count: 0 };
  entry.total += Math.round(amount * 1000);
  entry.count++;
  map.set(key, entry);
}
const ordered = (map) =>
  [...map.values()]
    .sort(
      (a, b) =>
        b.total - a.total || b.count - a.count || a.name.localeCompare(b.name),
    )
    .map((p) => ({ ...p, total: p.total / 1000 }));
function balanceStats(rows) {
  const observed = rows
    .map((row, i) => ({ ...row, i }))
    .filter((row) => Number.isFinite(row.balance));
  if (!observed.length) return null;
  const firstDay = observed[0].date,
    lastDay = observed.at(-1).date,
    direction = firstDay > lastDay ? -1 : 1,
    timedDays = new Map();
  for (const row of observed)
    timedDays.set(
      row.date,
      (timedDays.get(row.date) ?? true) && row.time != null,
    );
  observed.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (timedDays.get(a.date) ? a.time - b.time : 0) ||
      direction * (a.i - b.i),
  );
  let high = observed[0],
    low = high;
  for (const row of observed) {
    if (row.balance > high.balance) high = row;
    if (row.balance < low.balance) low = row;
  }
  const point = (row) => ({ date: row.date, value: row.balance });
  return {
    points: observed.map((row) => row.balance),
    first: point(observed[0]),
    last: point(observed.at(-1)),
    high: point(high),
    low: point(low),
  };
}
export function totals(rows, summary = null) {
  const buckets = new Map();
  const days = new Map();
  const byRecipient = new Map(),
    byAgent = new Map(),
    bySender = new Map();
  let credits = 0,
    debits = 0,
    sentTotal = 0,
    withdrawnTotal = 0,
    sentCount = 0,
    withdrawalCount = 0,
    min = "",
    max = "",
    smallestOut = null,
    highestWithdrawal = null,
    lowestWithdrawal = null;
  for (const r of rows) {
    credits += r.credit;
    debits += r.debit;
    if (r.debit) {
      buckets.set(r.category, (buckets.get(r.category) || 0) + r.debit);
    }
    days.set(r.date, (days.get(r.date) || 0) + 1);
    if (r.credit > 0) tally(bySender, r.sender, r.credit);
    if (r.debit > 0) {
      if (!smallestOut || r.debit < smallestOut.debit) smallestOut = r;
      if (r.category === "Cash out") {
        withdrawnTotal += Math.round(r.debit * 1000);
        withdrawalCount++;
        tally(byAgent, r.agent, r.debit);
        if (!lowestWithdrawal || r.debit < lowestWithdrawal.debit)
          lowestWithdrawal = r;
        if (!highestWithdrawal || r.debit > highestWithdrawal.debit)
          highestWithdrawal = r;
      }
      if (r.sent) {
        sentTotal += Math.round(r.debit * 1000);
        sentCount++;
        tally(byRecipient, r.recipient, r.debit);
      }
    }
    if (!min || r.date < min) min = r.date;
    if (r.date > max) max = r.date;
  }
  const dayRanks = [...days].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    ),
    busiest = dayRanks.length
      ? {
          date: dayRanks[0][0],
          count: dayRanks[0][1],
          tied: dayRanks.filter((day) => day[1] === dayRanks[0][1]).length,
        }
      : null;
  return {
    balance: balanceStats(rows),
    busiest,
    senders: ordered(bySender),
    credits: summary?.credits ?? credits,
    debits: summary?.debits ?? debits,
    min,
    max,
    count: rows.length,
    top: [...buckets].sort((a, b) => b[1] - a[1]),
    days: days.size,
    people: ordered(byRecipient),
    agents: ordered(byAgent),
    sentTotal: sentTotal / 1000,
    withdrawnTotal: withdrawnTotal / 1000,
    sentCount,
    withdrawalCount,
    smallestOut,
    highestWithdrawal,
    lowestWithdrawal,
  };
}
export const money = (n, prefix = "K") =>
  prefix +
  new Intl.NumberFormat("en-ZM", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(n);
export const month = (d) =>
  d
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(d))
    : "";
export const dateLabel = (d) =>
  d
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(d))
    : "";
export const sampleLines = [
  "Account holder: Ruth Banda",
  "Statement period: 01 Oct 2026 to 30 Nov 2026",
  "01/10/26 Cash In from Agent 800 -- 800.000",
  "02/10/26 Merchant payment at Copper Market -- 120.50 679.500",
  "08/10/26 Transfer to Tali Mwansa -- 250 429.500",
  "11/10/26 Airtime purchase -- 30 399.500",
  "14/10/26 Received money from Sample Contact 450 -- 849.500",
  "21/10/26 Cash Withdrawal from Luma Cash Point -- 180 669.500",
  "28/10/26 Money Sent to Leya Tembo -- 110 559.500",
  "03/11/26 Cash In from Agent 600 -- 1159.500",
  "05/11/26 Merchant payment at Cedar Grocer -- 210.50 949.000",
  "11/11/26 Cash withdrawal from Kunda Trading -- 55 894.000",
  "18/11/26 Money Sent to TALI MWANSA -- 320 574.000",
  "27/11/26 Received money from Sample Contact 240 -- 814.000",
  "28/11/26 Money Sent to Mika Daka -- 45 769.000",
  "28/11/26 Money Sent to Kalu Phiri -- 60 709.000",
  "28/11/26 Money Sent to Amu Zulu -- 40 669.000",
  "28/11/26 Money Sent to Sali Moyo -- 35 634.000",
  "29/11/26 Money Sent to Receiving TID 7654321 -- 50 584.000",
  "29/11/26 Money Withdrawn from LUMA CASH POINT -- 120 464.000",
  "29/11/26 Money Withdrawn from Sabo Mobile -- 100 364.000",
  "29/11/26 Money Withdrawn from Noki Corner -- 75 289.000",
  "30/11/26 Money Withdrawn from Zula Kiosk -- 70 219.000",
  "30/11/26 Cash withdrawal -- 60 159.000",
];
