import { timesWidths } from "@/lib/pdf-font-metrics";
import { escapePdfText } from "@/lib/text";

export type PdfTextRun = {
  text: string;
  x: number;
  y: number;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  font?: "regular" | "bold" | "italic" | "symbol";
  align?: "left" | "center" | "right";
};

export type PdfLineRun = {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
};

export type PdfRun = PdfTextRun | PdfLineRun;

const pageWidth = 612;
const pageHeight = 792;

export function normalizePdfText(value: string) {
  return value
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2022/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function approximateTextWidth(text: string, size: number, font: "regular" | "bold" | "italic" = "regular") {
  return [...normalizePdfText(text)].reduce((sum, char) => sum + (timesWidths[font][char.charCodeAt(0) - 32] ?? 500), 0) * size / 1000;
}

export function wrapText(text: string, maxWidth: number, size = 10, font: "regular" | "bold" | "italic" = "regular") {
  const words = normalizePdfText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (approximateTextWidth(candidate, size, font) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = "";
    for (const char of word) {
      if (current && approximateTextWidth(current + char, size, font) > maxWidth) {
        lines.push(current);
        current = "";
      }
      current += char;
    }
  }

  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function textCommand(run: PdfTextRun) {
  const size = run.size ?? 10;
  const font = run.font === "symbol" ? "F4" : run.font === "italic" || run.italic ? "F3" : run.font === "bold" || run.bold ? "F2" : "F1";
  if (run.font === "symbol" && run.text === "bullet") {
    return `BT /${font} ${size} Tf ${run.x.toFixed(2)} ${run.y.toFixed(2)} Td (\\267) Tj ET`;
  }
  const text = normalizePdfText(run.text);
  const width = approximateTextWidth(text, size, font === "F2" ? "bold" : font === "F3" ? "italic" : "regular");
  const x = run.align === "center" ? run.x - width / 2 : run.align === "right" ? run.x - width : run.x;
  return `BT /${font} ${size} Tf ${x.toFixed(2)} ${run.y.toFixed(2)} Td (${escapePdfText(text)}) Tj ET`;
}

function lineCommand(run: PdfLineRun) {
  return `${(run.width ?? 0.45).toFixed(2)} w ${run.x1.toFixed(2)} ${run.y1.toFixed(2)} m ${run.x2.toFixed(2)} ${run.y2.toFixed(2)} l S`;
}

function isLineRun(run: PdfRun): run is PdfLineRun {
  return "type" in run && run.type === "line";
}

function runCommand(run: PdfRun) {
  return isLineRun(run) ? lineCommand(run) : textCommand(run);
}

export function renderPdf(runsByPage: PdfRun[][]) {
  const pages = Math.max(1, runsByPage.length);
  const fontObjectId = 3 + pages * 2;
  const boldFontObjectId = fontObjectId + 1;
  const italicFontObjectId = fontObjectId + 2;
  const symbolFontObjectId = fontObjectId + 3;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    `2 0 obj << /Type /Pages /Kids [${runsByPage.map((_, index) => `${3 + index * 2} 0 R`).join(" ")}] /Count ${pages} >> endobj`
  ];

  runsByPage.forEach((runs, index) => {
    const pageObjectId = 3 + index * 2;
    const contentObjectId = pageObjectId + 1;
    const stream = runs.map(runCommand).join("\n");
    objects.push(
      `${pageObjectId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentObjectId} 0 R /Resources << /Font << /F1 ${fontObjectId} 0 R /F2 ${boldFontObjectId} 0 R /F3 ${italicFontObjectId} 0 R /F4 ${symbolFontObjectId} 0 R >> >> >> endobj`,
      `${contentObjectId} 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`
    );
  });

  objects.push(
    `${fontObjectId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >> endobj`,
    `${boldFontObjectId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >> endobj`,
    `${italicFontObjectId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >> endobj`,
    `${symbolFontObjectId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Symbol >> endobj`
  );

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${object}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n `)
    .join("\n");
  pdf += `\ntrailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf);
}
