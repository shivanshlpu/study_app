import { describe, expect, it } from 'vitest';
import { analyzeExtractedPages, orderPageSpans, type PdfTextSpan } from '../engine/parser/pdfExtractor';

describe('pdfExtractor layout and scanned detection', () => {
  it('orders independent two-column exam pages left-column first, then right-column', () => {
    const pageWidth = 600;
    const spans: PdfTextSpan[] = [
      // Full width header
      { str: 'MOCK TEST PAPER', x: 200, y: 760, width: 200, height: 14 },
      // Left column Q1
      { str: '1. Left col Q1', x: 40, y: 700, width: 150, height: 12 },
      { str: 'A) One', x: 40, y: 680, width: 80, height: 12 },
      { str: 'B) Two', x: 40, y: 660, width: 80, height: 12 },
      { str: '2. Left col Q2', x: 40, y: 630, width: 150, height: 12 },
      // Right column Q3, Q4 at overlapping Y coordinates
      { str: '3. Right col Q3', x: 330, y: 700, width: 150, height: 12 },
      { str: 'A) Three', x: 330, y: 680, width: 80, height: 12 },
      { str: '4. Right col Q4', x: 330, y: 650, width: 150, height: 12 },
      { str: 'B) Four', x: 330, y: 630, width: 80, height: 12 },
    ];

    const res = orderPageSpans(spans, pageWidth, 'auto');
    expect(res.detectedTwoColumn).toBe(true);
    expect(res.lines).toEqual([
      'MOCK TEST PAPER',
      '1. Left col Q1',
      'A) One',
      'B) Two',
      '2. Left col Q2',
      '3. Right col Q3',
      'A) Three',
      '4. Right col Q4',
      'B) Four',
    ]);
  });

  it('keeps single-column stems with two-column option pairs in natural row order', () => {
    const pageWidth = 600;
    const spans: PdfTextSpan[] = [
      { str: 'Q1. Which of the following is a primary consumer in a forest ecosystem?', x: 40, y: 700, width: 480, height: 12 },
      { str: 'A. Lion', x: 40, y: 680, width: 80, height: 12 },
      { str: 'B. Deer', x: 320, y: 680, width: 80, height: 12 },
      { str: 'C. Wolf', x: 40, y: 660, width: 80, height: 12 },
      { str: 'D. Eagle', x: 320, y: 660, width: 80, height: 12 },
    ];

    const res = orderPageSpans(spans, pageWidth, 'auto');
    expect(res.detectedTwoColumn).toBe(false);
    expect(res.lines[0]).toContain('Which of the following');
    expect(res.lines[1]).toBe('A. Lion    B. Deer');
    expect(res.lines[2]).toBe('C. Wolf    D. Eagle');
  });

  it('detects scanned image-only PDFs with no selectable text', () => {
    const result = analyzeExtractedPages([
      { pageNumber: 1, lines: [], detectedTwoColumn: false },
      { pageNumber: 2, lines: ['   '], detectedTwoColumn: false },
    ]);
    expect(result.isScannedImageOnly).toBe(true);
  });
});
