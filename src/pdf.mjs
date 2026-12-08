import * as pdfjs from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import { extractRows, groupPdfItems, detectTemplate } from "./core.mjs";
pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();
export async function parsePdf(file) {
  if (file.size > 15 * 1024 * 1024)
    throw new Error("Choose a PDF under 15 MB.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-")
    throw new Error("Choose an Airtel Money PDF statement.");
  let doc;
  try {
    doc = await pdfjs.getDocument({
      data,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
    }).promise;
    if (doc.numPages > 120)
      throw new Error("Choose a statement with up to 120 pages.");
    let lines = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      lines.push(
        "<PARSED PAGE>",
        ...groupPdfItems((await p.getTextContent()).items),
      );
    }
    const format = detectTemplate(lines);
    if (!format)
      throw new Error(
        "This layout isn’t recognised. Try an Airtel Money Zambia PDF, not a scan.",
      );
    const result = extractRows(lines, format);
    if (!result.rows.length)
      throw new Error(
        "No transactions could be read. Try a text-based Airtel Money Zambia PDF, not a scan.",
      );
    return result;
  } catch (e) {
    if (e?.name === "PasswordException")
      throw new Error(
        "This PDF is password protected. Open it locally and save an unlocked copy, or try the sample.",
      );
    throw e;
  } finally {
    await doc?.destroy();
  }
}
