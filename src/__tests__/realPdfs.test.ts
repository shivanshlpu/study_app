import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeExtractedPages, orderPageSpans, type PdfTextSpan } from '../engine/parser/pdfExtractor';
import { parseExamText } from '../engine/parser/textParser';

async function extractPdfInNode(filePath: string) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;

  const pages: Array<{ pageNumber: number; lines: string[]; detectedTwoColumn: boolean }> = [];
  try {
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const spans: PdfTextSpan[] = [];
      for (const item of content.items) {
        if ('str' in item && item.str) {
          spans.push({
            str: item.str,
            x: item.transform[4],
            y: item.transform[5],
            width: item.width ?? 0,
            height: item.height ?? 10,
          });
        }
      }
      const ordered = orderPageSpans(spans, viewport.width, 'auto');
      pages.push({ pageNumber: p, ...ordered });
    }
  } finally {
    await doc.destroy();
  }
  return analyzeExtractedPages(pages);
}

describe('Real workspace PDF parsing checks', () => {
  it('detects scanned image-only PDF accurately', async () => {
    const p = path.resolve(process.cwd(), 'Image to PDF 20261206 19.52.37.pdf');
    if (!fs.existsSync(p)) return;
    const res = await extractPdfInNode(p);
    expect(res.isScannedImageOnly).toBe(true);
  });

  it('extracts 50 MCQs + answer key from Biology Ecosystem PDF', async () => {
    const p = path.resolve(
      process.cwd(),
      'Class_12_Biology_Ecosystem_50_MCQ_45Min_Test (1).pdf'
    );
    if (!fs.existsSync(p)) return;
    const extracted = await extractPdfInNode(p);
    expect(extracted.isScannedImageOnly).toBe(false);
    expect(extracted.hasGarbledGlyphs).toBe(true);
    const parsed = parseExamText(extracted.fullText);
    expect(parsed.questions).toHaveLength(50);
    expect(parsed.summary.missingAnswerCount).toBe(0);
    expect(parsed.summary.malformedOptionsCount).toBe(0);
  });

  it('extracts 50 MCQs and section headings from Chemistry Worksheet PDF', async () => {
    const p = path.resolve(process.cwd(), 'DOC-20260925-WA0005.pdf');
    if (!fs.existsSync(p)) return;
    const extracted = await extractPdfInNode(p);
    expect(extracted.isScannedImageOnly).toBe(false);
    const parsed = parseExamText(extracted.fullText);
    expect(parsed.questions).toHaveLength(50);
    expect(parsed.summary.malformedOptionsCount).toBe(0);
    expect(parsed.detectedSections.length).toBeGreaterThanOrEqual(2);
  });

  it('extracts 100 Questions-Only Chemistry PDF with zero guessed answers', async () => {
    const p = path.resolve(
      process.cwd(),
      'Sajal_Academy_D_and_F_Block_100_Questions_Only.pdf'
    );
    if (!fs.existsSync(p)) return;
    const extracted = await extractPdfInNode(p);
    expect(extracted.isScannedImageOnly).toBe(false);
    const parsed = parseExamText(extracted.fullText);
    expect(parsed.questions).toHaveLength(100);
    expect(parsed.summary.malformedOptionsCount).toBe(0);
    expect(parsed.questions.every((q) => q.correctOptionId === null)).toBe(true);
    expect(parsed.summary.missingAnswerCount).toBe(100);
  });
});
