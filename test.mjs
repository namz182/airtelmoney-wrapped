import test from "node:test";
import assert from "node:assert/strict";
import {
  extractRows,
  sampleLines,
  totals,
  groupPdfItems,
} from "./src/core.mjs";
test("reconciles fictional Airtel credits and debits without retaining source details", () => {
  const { rows, skipped } = extractRows(sampleLines);
  assert.equal(skipped, 0);
  assert.equal(rows.length, 22);
  const t = totals(rows);
  assert.equal(t.credits, 2090);
  assert.equal(t.debits, 1931);
  assert.equal(t.min, "2026-10-01");
  assert.equal(t.max, "2026-11-30");
  assert.equal(rows[0].details, undefined);
  assert.equal(t.top[0][0], "Transfers");
});
test("groups PDF fragments and skips malformed transaction rows", () => {
  const d = groupPdfItems([
    { str: "Balance", transform: [1, 0, 0, 1, 550, 500] },
    { str: "Debited", transform: [1, 0, 0, 1, 480, 500] },
  ]);
  assert.deepEqual(d, ["Debited Balance"]);
  const { rows, skipped } = extractRows([
    "31/02/26 Transfer -- 10 0",
    "01/12/26 A 10 20 30",
    "01/12/26 A -- 10 0",
    "02/12/26 A 1,000.50 -- 1,000.50",
  ]);
  assert.equal(rows.length, 2);
  assert.equal(skipped, 2);
  assert.equal(rows[1].credit, 1000.5);
});
import { makeScenes, sceneText, drawScene } from "./src/scenes.mjs";
test("uses statement dates and aggregates repeated named recipients by money sent", () => {
  const result = extractRows(sampleLines);
  const t = totals(result.rows);
  assert.deepEqual(
    { holder: result.holder, start: result.start, end: result.end },
    { holder: "Ruth Banda", start: "2026-10-01", end: "2026-11-30" },
  );
  assert.deepEqual(t.people.slice(0, 2), [
    { name: "Tali Mwansa", total: 570, count: 2 },
    { name: "Leya Tembo", total: 110, count: 1 },
  ]);
  assert.equal(t.people.length, 6);
  assert.equal(t.agents.length, 5);
  assert.equal(t.sentTotal, 910);
  assert.equal(t.withdrawnTotal, 660);
  assert.deepEqual(t.agents[0], {
    name: "Luma Cash Point",
    total: 300,
    count: 2,
  });
  const scenes = makeScenes(result, t);
  assert.deepEqual(
    scenes.find((s) => s.key === "ranking").items.map((x) => x.label),
    ["Tali Mwansa", "Leya Tembo", "Kalu Phiri", "Mika Daka", "Amu Zulu"],
  );
  assert.deepEqual(
    scenes.find((s) => s.key === "agents").items.map((x) => [x.label, x.value]),
    [
      ["Luma Cash Point", 300],
      ["Sabo Mobile", 100],
      ["Noki Corner", 75],
      ["Zula Kiosk", 70],
    ],
  );
  assert.doesNotMatch(JSON.stringify(scenes), /Receiving TID|7654321/);
  const anonymous = makeScenes(result, t, { account: false, recipients: false })
    .flatMap(sceneText)
    .join(" ");
  assert.match(anonymous, /Agent 1: K300.00/);
  assert.doesNotMatch(anonymous, /Luma|Tali|Ruth/);
  assert.equal(t.smallestOut.debit, 30);
  assert.equal(t.lowestWithdrawal.debit, 55);
  assert.equal(t.highestWithdrawal.debit, 180);
});
test("strips identifiers, excludes self and preserves optional export redaction", () => {
  const r = extractRows([
    "<PARSED TEXT FOR PAGE: 1 / 3>",
    "Maya Demo +260971234567",
    "",
    "",
    "",
    "",
    "Balance statement for the period",
    "01 Oct 2026 to 30 Nov 2026",
    "02/10/26 Money Sent to AIRTEL SELF CARE -- 8 12",
    "03/10/26 Money Sent to Toni Demo +260971234567 -- 4 8",
    "04/10/26 Money Sent to Toni Demo 7 -- 15",
  ]);
  const t = totals(r.rows);
  assert.equal(r.holder, "Maya Demo");
  assert.deepEqual(t.people, [{ name: "Toni Demo", total: 4, count: 1 }]);
  const visible = makeScenes(r, t),
    privateVideo = makeScenes(r, t, {
      account: false,
      recipients: false,
      amounts: false,
    });
  assert.deepEqual(
    visible.map((s) => s.key),
    [
      "period",
      "money",
      "small",
      "sent",
      "ranking",
      "top",
      "withdrawn",
      "agents",
      "high",
      "low",
    ],
  );
  const text = privateVideo.flatMap(sceneText).join(" ");
  assert.match(text, /Recipient 1/);
  assert.match(text, /None recorded/);
  assert.doesNotMatch(text, /Maya|Toni|K\d|260971234567/);
  assert.match(visible.flatMap(sceneText).join(" "), /Toni Demo/);
  const drawn = [];
  const ctx = new Proxy(
    {
      fillText: (v) => drawn.push(v),
      measureText: (v) => ({ width: v.length * 12 }),
    },
    { get: (a, k) => a[k] ?? (() => {}) },
  );
  for (const [i, s] of privateVideo.entries()) drawScene(ctx, s, i, s.ms, true);
  assert.doesNotMatch(drawn.join(" "), /Maya|Toni|K\d|260971234567/);
});
import { detectTemplate } from "./src/core.mjs";
test("parses transaction-ID statements with wrapped names and ignores failed or duplicate entries", () => {
  const lines = [
    "AIRTEL MONEY STATEMENT",
    "Customer Name: Kupe Example",
    "Statement Period: 01-Oct-26 to 30-Nov-26",
    "Opening Balance: Zmk 100.00",
    "Closing Balance: Zmk 180.00",
    "Total Credit: Zmk 125.00",
    "Total Debit: Zmk 45.00",
    "Transaction ID Transaction Date Description Status Transaction Amount Credit/Debit Balance",
    "PP000001.1000.A01234 02-10-26 10:00 AM Sent Money to 090000000 , Tali Transaction Successful 20.00 Debit 78.00",
    "Mwansa",
    "PP000002.1000.A01235 03-10-26 10:00 AM Sent Money to . Tali Mwansa Transaction Successful 10.00 Debit 67.00",
    "0900000000",
    "PP000002.1000.A01235 03-10-26 10:00 AM Sent Money to . Tali Mwansa Transaction Successful 10.00 Debit 67.00",
    "PP000003.1000.A01236 04-10-26 10:00 AM Sent Money to . Tali Mwansa Transaction Failed 100.00 Debit 67.00",
    "CI000004.1000.A01237 08-10-26 10:00 AM Received from Sample Contact Transaction Successful 125.00 Credit 192.00",
    "CW000005.1000.A01238 10-10-26 10:00 AM Withdrawn by Sample Agent Transaction Successful 10.00 Debit 180.00",
    "Disclaimer: For support contact Airtel customer care.",
  ];
  assert.equal(detectTemplate(lines), "detailed");
  const s = extractRows(lines),
    t = totals(s.rows, s.summary);
  assert.equal(s.holder, "Kupe Example");
  assert.equal(s.start, "2026-10-01");
  assert.equal(s.end, "2026-11-30");
  assert.equal(s.skipped, 0);
  assert.equal(s.unsuccessful, 1);
  assert.equal(s.rows.length, 4);
  assert.equal(t.credits, 125);
  assert.equal(t.debits, 45);
  assert.deepEqual(t.people, [{ name: "Tali Mwansa", total: 30, count: 2 }]);
  assert.equal(t.highestWithdrawal.debit, 10);
  assert.doesNotMatch(JSON.stringify(s), /090000000|PP000001/);
});

test("recognizes wrapped agent names and counts unlabelled or reference-only sends without ranking them", () => {
  const lines = [
    "Transaction ID Transaction Date Description Status Transaction Amount Credit/Debit Balance",
    "PP000001.1000.A01231 02-10-26 10:00 AM Sent Money to . Receiving TID Transaction Successful 20.00 Debit 78.00",
    "0912345678",
    "PP000002.1000.A01232 03-10-26 10:00 AM Sent Money to 090000000 Transaction Successful 10.00 Debit 68.00",
    "PP000003.1000.A01233 04-10-26 10:00 AM Send Money to Tia Daka Receiving TID 456789 Transaction Successful 5.00 Debit 63.00",
    "CW000004.1000.A01234 05-10-26 10:00 AM Withdrawn by 90001234 , Kato Transaction Successful 12.00 Debit 51.00",
    "Mobile Services",
    "CW000005.1000.A01235 06-10-26 10:00 AM Cash withdrawal Transaction Successful 10.00 Debit 41.00",
    "CW000006.1000.A01236 07-10-26 10:00 AM Withdrawn by 90001234 , KATO MOBILE SERVICES Transaction Successful 11.00 Debit 30.00",
    "CW000007.1000.A01237 08-10-26 10:00 AM Withdrawn by 90001234 , KATO MOBILE SERVICES Transaction Failed 28.00 Debit 30.00",
  ];
  const s = extractRows(lines),
    t = totals(s.rows);
  assert.equal(t.sentTotal, 35);
  assert.equal(t.withdrawnTotal, 33);
  assert.deepEqual(t.people, [{ name: "Tia Daka", total: 5, count: 1 }]);
  assert.deepEqual(t.agents, [
    { name: "Kato Mobile Services", total: 23, count: 2 },
  ]);
  assert.doesNotMatch(
    JSON.stringify(s),
    /90001234|Receiving TID|0912345678|456789/,
  );
});
