export interface PdfTextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PdfColumnMode = 'auto' | 'single' | 'two-column';

export interface PdfExtractedPage {
  pageNumber: number;
  text: string;
  detectedTwoColumn: boolean;
  meaningfulCharCount: number;
}

export interface PdfExtractionResult {
  pageCount: number;
  pages: PdfExtractedPage[];
  fullText: string;
  isScannedImageOnly: boolean;
  twoColumnPagesCount: number;
  hasGarbledGlyphs: boolean;
}

const GARBLED_CHECK_RE = /[\uFFFDɟɠɤɡɢɮɥɝɞɜɧɫɬɭɯɰɱɲɳɴɵɶɷɸɹɺɻɼɽɾɿ]/;
const QUESTION_MARKER_IN_COL_RE = /^(?:Q\.?\s*|प्रश्न\s*)?\d{1,4}[.)]\s+/i;

function groupSpansIntoLines(spans: PdfTextSpan[], yTolerance = 4): string[] {
  if (spans.length === 0) return [];
  // PDF coordinates have origin at bottom-left, so higher y is higher on the page
  const sorted = [...spans].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Array<{ y: number; items: PdfTextSpan[] }> = [];

  for (const item of sorted) {
    if (!item.str) continue;
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - item.y) <= yTolerance) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = -Infinity;
      for (const item of row.items) {
        const text = item.str;
        if (!text) continue;
        if (prevEnd > -Infinity) {
          const gap = item.x - prevEnd;
          if (gap > 18) {
            line += '    '; // preserve column/option separator
          } else if (gap > 2 && !line.endsWith(' ') && !text.startsWith(' ')) {
            line += ' ';
          }
        }
        line += text;
        prevEnd = item.x + Math.max(0, item.width);
      }
      return line.trim();
    })
    .filter(Boolean);
}

/**
 * Determines whether a page uses an independent two-column article/exam layout
 * (vs single-column stems with side-by-side option pairs) and orders lines accordingly.
 */
export function orderPageSpans(
  spans: PdfTextSpan[],
  pageWidth: number,
  mode: PdfColumnMode = 'auto'
): { lines: string[]; detectedTwoColumn: boolean } {
  const nonEmpty = spans.filter((s) => s.str.trim().length > 0);
  if (nonEmpty.length === 0) {
    return { lines: [], detectedTwoColumn: false };
  }

  if (mode === 'single') {
    return { lines: groupSpansIntoLines(nonEmpty), detectedTwoColumn: false };
  }

  const midX = pageWidth / 2;
  const centerLeftBound = pageWidth * 0.45;
  const centerRightBound = pageWidth * 0.55;

  const leftSpans: PdfTextSpan[] = [];
  const rightSpans: PdfTextSpan[] = [];
  const crossingSpans: PdfTextSpan[] = [];

  for (const s of nonEmpty) {
    const start = s.x;
    const end = s.x + Math.max(0, s.width);
    if (end <= midX + 6) {
      leftSpans.push(s);
    } else if (start >= midX - 6) {
      rightSpans.push(s);
    } else if (start < centerLeftBound && end > centerRightBound) {
      crossingSpans.push(s);
    } else if (start < midX) {
      leftSpans.push(s);
    } else {
      rightSpans.push(s);
    }
  }

  const rightLines = groupSpansIntoLines(rightSpans);
  const leftLines = groupSpansIntoLines(leftSpans);

  let useTwoColumn = mode === 'two-column';
  if (mode === 'auto') {
    const rightQuestionStarts = rightLines.filter((l) => QUESTION_MARKER_IN_COL_RE.test(l)).length;
    const totalLines = leftLines.length + rightLines.length;
    const crossingRatio = totalLines > 0 ? crossingSpans.length / totalLines : 1;
    // Two-column only if right side actually starts questions (not just B/D option pairs)
    // and crossing spans are rare (not full-width stems)
    if (
      leftLines.length >= 4 &&
      rightLines.length >= 4 &&
      crossingRatio <= 0.15 &&
      rightQuestionStarts >= 2
    ) {
      useTwoColumn = true;
    }
  }

  if (!useTwoColumn) {
    return { lines: groupSpansIntoLines(nonEmpty), detectedTwoColumn: false };
  }

  // Keep top headers (crossing spans above the column start) above both columns
  const minColumnTopY = Math.max(
    ...leftSpans.map((s) => s.y),
    ...rightSpans.map((s) => s.y)
  );
  const headerSpans = crossingSpans.filter((s) => s.y >= minColumnTopY - 24);
  const footerSpans = crossingSpans.filter((s) => s.y < minColumnTopY - 24);

  const ordered = [
    ...groupSpansIntoLines(headerSpans),
    ...leftLines,
    ...rightLines,
    ...groupSpansIntoLines(footerSpans),
  ];

  return { lines: ordered, detectedTwoColumn: true };
}

export function analyzeExtractedPages(
  pages: Array<{ pageNumber: number; lines: string[]; detectedTwoColumn: boolean }>
): PdfExtractionResult {
  let totalMeaningfulChars = 0;
  let pagesWithMeaningfulText = 0;
  let twoColumnPagesCount = 0;
  let hasGarbledGlyphs = false;

  const extractedPages: PdfExtractedPage[] = pages.map((p) => {
    const text = p.lines.join('\n');
    const meaningfulCharCount = text.replace(/[\s\p{P}\p{S}]/gu, '').length;
    totalMeaningfulChars += meaningfulCharCount;
    if (meaningfulCharCount >= 20) pagesWithMeaningfulText += 1;
    if (p.detectedTwoColumn) twoColumnPagesCount += 1;
    if (GARBLED_CHECK_RE.test(text)) hasGarbledGlyphs = true;

    return {
      pageNumber: p.pageNumber,
      text,
      detectedTwoColumn: p.detectedTwoColumn,
      meaningfulCharCount,
    };
  });

  const isScannedImageOnly =
    pages.length > 0 && (totalMeaningfulChars < 40 || pagesWithMeaningfulText === 0);

  return {
    pageCount: pages.length,
    pages: extractedPages,
    fullText: extractedPages.map((p) => p.text).filter(Boolean).join('\n\n'),
    isScannedImageOnly,
    twoColumnPagesCount,
    hasGarbledGlyphs,
  };
}

let pdfjsConfigured = false;

export async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjsConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    pdfjsConfigured = true;
  }
  return pdfjs;
}

export async function openPdfDocumentFromBuffer(buffer: ArrayBuffer) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    useWorkerFetch: false,
  });
  return loadingTask.promise;
}

export async function extractPdfFromBuffer(
  buffer: ArrayBuffer,
  columnMode: PdfColumnMode = 'auto',
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<PdfExtractionResult> {
  const doc = await openPdfDocumentFromBuffer(buffer);
  const pages: Array<{ pageNumber: number; lines: string[]; detectedTwoColumn: boolean }> = [];

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      onProgress?.(pageNum, doc.numPages);
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const spans: PdfTextSpan[] = [];
      for (const item of textContent.items) {
        if ('str' in item && item.str) {
          const tx = item.transform;
          spans.push({
            str: item.str,
            x: tx[4],
            y: tx[5],
            width: item.width ?? 0,
            height: item.height ?? 10,
          });
        }
      }

      const ordered = orderPageSpans(spans, viewport.width, columnMode);
      pages.push({
        pageNumber: pageNum,
        lines: ordered.lines,
        detectedTwoColumn: ordered.detectedTwoColumn,
      });
    }
  } finally {
    await doc.destroy();
  }

  return analyzeExtractedPages(pages);
}
