import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { extractRows, groupPdfItems, totals } from "../src/core.mjs";
const data = new Uint8Array(
  await readFile(
    new URL("../public/sample-airtel-statement.pdf", import.meta.url),
  ),
);
const doc = await getDocument({
  data,
  useSystemFonts: false,
  disableFontFace: true,
  isEvalSupported: false,
}).promise;
try {
  const lines = groupPdfItems(
    (await (await doc.getPage(1)).getTextContent()).items,
  );
  assert(lines.some((l) => /credited\s+debited\s+balance/i.test(l)));
  const { rows, skipped } = extractRows(lines);
  assert.equal(skipped, 0);
  assert.equal(rows.length, 22);
  const t = totals(rows);
  assert.equal(t.credits, 2090);
  assert.equal(t.debits, 1931);
  console.log("PDF.js integration passed: 22 transactions, reconciled totals.");
} finally {
  await doc.destroy();
}
