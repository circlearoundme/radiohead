import type { ProductSize } from "@/modules/catalog/products";

const MM_PER_PT = 25.4 / 72;
const SIZE_TOLERANCE_MM = 3;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

export type OpenedPdf = {
  pageCount: number;
  widthMm: number;
  heightMm: number;
  matchesSize: boolean | null;
  warnings: string[];
  renderPage: (pageNo: number) => Promise<string>;
  destroy: () => Promise<void>;
};

export async function openPdf(
  source: File | string,
  size?: ProductSize,
): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const loadingTask =
    typeof source === "string"
      ? pdfjs.getDocument({ url: source })
      : pdfjs.getDocument({ data: await source.arrayBuffer() });
  const doc = await loadingTask.promise;

  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const widthMm = Math.round(viewport.width * MM_PER_PT);
  const heightMm = Math.round(viewport.height * MM_PER_PT);

  const warnings: string[] = [];
  let matchesSize: boolean | null = null;
  if (size) {
    const widthOk = Math.abs(widthMm - size.widthMm) <= SIZE_TOLERANCE_MM;
    const heightOk = Math.abs(heightMm - size.heightMm) <= SIZE_TOLERANCE_MM;
    const rotatedHeightOk =
      Math.abs(heightMm - size.widthMm) <= SIZE_TOLERANCE_MM;
    const rotatedWidthOk =
      Math.abs(widthMm - size.heightMm) <= SIZE_TOLERANCE_MM;
    matchesSize =
      (widthOk && heightOk) || (rotatedWidthOk && rotatedHeightOk);
    if (!matchesSize) {
      warnings.push(
        `Page 1 measures ${widthMm} × ${heightMm} mm, but you selected ${size.label}. We can scale it, or you can fix the file.`,
      );
    }
  }

  async function renderPage(pageNo: number): Promise<string> {
    const target = await doc.getPage(
      Math.min(Math.max(pageNo, 1), doc.numPages),
    );
    const v1 = target.getViewport({ scale: 1 });
    const renderViewport = target.getViewport({ scale: 200 / v1.width });
    const canvas = document.createElement("canvas");
    canvas.width = renderViewport.width;
    canvas.height = renderViewport.height;
    // pdfjs-dist 6.x: render() returns a RenderTask immediately -- the paint
    // finishes when task.promise resolves. Awaiting the task itself would
    // read the canvas before anything was drawn (blank preview). Pass only
    // `canvas`, never both canvas and canvasContext.
    const task = target.render({ canvas, viewport: renderViewport });
    await task.promise;
    return canvas.toDataURL("image/png");
  }

  return {
    pageCount: doc.numPages,
    widthMm,
    heightMm,
    matchesSize,
    warnings,
    renderPage,
    destroy: () => loadingTask.destroy(),
  };
}
