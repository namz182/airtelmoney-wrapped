import { writeFileSync } from "node:fs";
import { sampleLines } from "../src/core.mjs";
const safe = (s) => s.replace(/[\\()]/g, "\\$&");
let c = "";
const print = (s, x, y, size = 11) =>
  (c +=
    "BT /F1 " +
    size +
    " Tf 1 0 0 1 " +
    x +
    " " +
    y +
    " Tm (" +
    safe(s) +
    ") Tj ET\n");
print("Airtel Money - Fictional Demo Statement", 45, 780, 19);
print("For Money Wrapped testing only. Not a financial record.", 45, 753);
print("Account holder: Ruth Banda", 45, 733);
print("Statement period: 01 Oct 2026 to 30 Nov 2026", 45, 713);
print("Date & Time", 45, 688);
print("Details", 130, 688);
print("Credited", 370, 688);
print("Debited", 439, 688);
print("Balance", 514, 688);
sampleLines.slice(2).forEach((row, i) => {
  const [, date, details, credit, debit, balance] = row.match(
    /^(\S+) (.*?) (\S+) (\S+) (\S+)$/,
  );
  const y = 659 - i * 28;
  print(date, 45, y);
  print("10:00 AM", 45, y - 14, 9);
  print(details, 130, y);
  print(credit, 370, y);
  print(debit, 439, y);
  print(balance, 514, y);
});
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length " + Buffer.byteLength(c) + " >>\nstream\n" + c + "endstream",
];
let pdf = "%PDF-1.4\n";
const offsets = [0];
objects.forEach((o, i) => {
  offsets.push(Buffer.byteLength(pdf));
  pdf += i + 1 + " 0 obj\n" + o + "\nendobj\n";
});
const x = Buffer.byteLength(pdf);
pdf +=
  "xref\n0 " +
  offsets.length +
  "\n0000000000 65535 f \n" +
  offsets
    .slice(1)
    .map((x) => String(x).padStart(10, "0") + " 00000 n \n")
    .join("") +
  "trailer\n<< /Size " +
  offsets.length +
  " /Root 1 0 R >>\nstartxref\n" +
  x +
  "\n%%EOF\n";
writeFileSync(
  new URL("../public/sample-airtel-statement.pdf", import.meta.url),
  pdf,
);
