import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crop, X } from 'lucide-react';
import { openPdfDocumentFromBuffer } from '../../engine/parser/pdfExtractor';

interface PdfCropModalProps {
  open: boolean;
  pdfBuffer: ArrayBuffer;
  initialPage?: number;
  onConfirmCrop: (dataUrl: string) => void;
  onClose: () => void;
}

interface CropRect {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export const PdfCropModal: React.FC<PdfCropModalProps> = ({
  open,
  pdfBuffer,
  initialPage = 1,
  onConfirmCrop,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageNum, setPageNum] = useState(initialPage);
  const [pageCount, setPageCount] = useState(1);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const renderPage = async () => {
      setRendering(true);
      setError(null);
      setCrop(null);
      try {
        const doc = await openPdfDocumentFromBuffer(pdfBuffer);
        if (cancelled) {
          await doc.destroy();
          return;
        }
        setPageCount(doc.numPages);
        const safePage = Math.min(Math.max(1, pageNum), doc.numPages);
        const page = await doc.getPage(safePage);
        const viewport = page.getViewport({ scale: 1.75 });
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport }).promise;
          }
        }
        await doc.destroy();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to render PDF page.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [open, pdfBuffer, pageNum]);

  if (!open) return null;

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e);
    setDragging(true);
    setCrop({ startX: pt.x, startY: pt.y, endX: pt.x, endY: pt.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const pt = getRelativePoint(e);
    setCrop((prev) => (prev ? { ...prev, endX: pt.x, endY: pt.y } : null));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const normalizedBox = crop
    ? {
        x: Math.min(crop.startX, crop.endX),
        y: Math.min(crop.startY, crop.endY),
        w: Math.abs(crop.endX - crop.startX),
        h: Math.abs(crop.endY - crop.startY),
      }
    : null;

  const handleAttachCrop = () => {
    const canvas = canvasRef.current;
    if (!canvas || !normalizedBox || normalizedBox.w < 12 || normalizedBox.h < 12) return;
    const displayRect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / displayRect.width;
    const scaleY = canvas.height / displayRect.height;

    const sx = Math.round(normalizedBox.x * scaleX);
    const sy = Math.round(normalizedBox.y * scaleY);
    const sw = Math.round(normalizedBox.w * scaleX);
    const sh = Math.round(normalizedBox.h * scaleY);

    const out = document.createElement('canvas');
    const maxW = 1000;
    const ratio = sw > maxW ? maxW / sw : 1;
    out.width = Math.max(1, Math.round(sw * ratio));
    out.height = Math.max(1, Math.round(sh * ratio));
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    onConfirmCrop(out.toDataURL('image/png'));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-page)]"
      role="dialog"
      aria-modal="true"
      aria-label="Crop diagram from PDF"
    >
      <div className="safe-pt px-4 pb-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crop className="w-5 h-5 text-[var(--accent)]" />
          <div>
            <h2 className="font-bold text-base">Crop Equation or Diagram</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Drag across the PDF page to select an image
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cropper"
          className="min-h-12 min-w-12 flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-3 py-2 px-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <button
          type="button"
          disabled={pageNum <= 1 || rendering}
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          className="min-h-12 min-w-12 flex items-center justify-center rounded-xl border border-[var(--border-subtle)] disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-sm font-semibold tabular-nums">
          Page {pageNum} of {pageCount}
        </span>
        <button
          type="button"
          disabled={pageNum >= pageCount || rendering}
          onClick={() => setPageNum((p) => Math.min(pageCount, p + 1))}
          className="min-h-12 min-w-12 flex items-center justify-center rounded-xl border border-[var(--border-subtle)] disabled:opacity-40"
          aria-label="Next page"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
        {error ? (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-4 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : (
          <div className="relative inline-block shadow-lg border border-[var(--border-subtle)] bg-white">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ touchAction: 'none' }}
              className="max-w-full h-auto block cursor-crosshair select-none"
            />
            {normalizedBox && normalizedBox.w > 4 && normalizedBox.h > 4 && (
              <div
                className="pointer-events-none absolute border-2 border-teal-500 bg-teal-500/20"
                style={{
                  left: `${normalizedBox.x}px`,
                  top: `${normalizedBox.y}px`,
                  width: `${normalizedBox.w}px`,
                  height: `${normalizedBox.h}px`,
                }}
              />
            )}
            {rendering && (
              <div className="absolute inset-0 bg-black/25 flex items-center justify-center text-white text-sm font-semibold">
                Rendering page...
              </div>
            )}
          </div>
        )}
      </div>

      <div className="safe-pb px-4 pt-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 min-h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!normalizedBox || normalizedBox.w < 12 || normalizedBox.h < 12}
          onClick={handleAttachCrop}
          className="flex-1 min-h-12 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm disabled:opacity-40"
        >
          Attach Selected Area
        </button>
      </div>
    </div>
  );
};
