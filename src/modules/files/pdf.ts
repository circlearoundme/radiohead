import type { ProductSize } from "@/modules/catalog/products";

export type PdfCheckResult = {
  pageCount: number;
  widthMm: number;
  heightMm: number;
  matchesSize: boolean | null;
  warnings: string[];
  thumbnailUrl: string | null;
};

const MM_PER_PT = 25.4 / 72;
const SIZE_TOLERANCE_MM = 3;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

export async function checkPdf(
  file: File,
  size: ProductSize,
): Promise<PdfCheckResult> {
  const pdfjs = await loadPdfjs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: buffer });
  const doc = await loadingTask.promise;

  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const widthMm = Math.round(viewport.width * MM_PER_PT);
  const heightMm = Math.round(viewport.height * MM_PER_PT);

  const warnings: string[] = [];
  const widthOk = Math.abs(widthMm - size.widthMm) <= SIZE_TOLERANCE_MM;
  const heightOk = Math.abs(heightMm - size.heightMm) <= SIZE_TOLERANCE_MM;
  const rotatedHeightOk = Math.abs(heightMm - size.widthMm) <= SIZE_TOLERANCE_MM;
  const rotatedWidthOk = Math.abs(widthMm - size.heightMm) <= SIZE_TOLERANCE_MM;
  const matchesSize =
    (widthOk && heightOk) || (rotatedWidthOk && rotatedHeightOk);

  if (!matchesSize) {
    warnings.push(
      `Page 1 measures ${widthMm} × ${heightMm} mm, but you selected ${size.label}. We can scale it, or you can fix the file.`,
    );
  }

  let thumbnailUrl: string | null = null;
  const renderViewport = page.getViewport({ scale: 200 / viewport.width });
  const canvas = document.createElement("canvas");
  canvas.width = renderViewport.width;
  canvas.height = renderViewport.height;
  await page.render({
    canvas,
    canvasContext: canvas.getContext("2d")!,
    viewport: renderViewport,
  } as Parameters<typeof page.render>[0]);
  thumbnailUrl = canvas.toDataURL("image/png");

  await loadingTask.destroy();
  const pageCount = doc.numPages;
  return {
    pageCount,
    widthMm,
    heightMm,
    matchesSize,
    warnings,
    thumbnailUrl,
  };
}
