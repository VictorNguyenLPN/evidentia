const importPDFRenderer = () => import('.').then((m) => ({ default: m.PDFViewer }));

let pdfRendererPromise: ReturnType<typeof importPDFRenderer> | undefined;

export const preloadPDFRenderer = (): ReturnType<typeof importPDFRenderer> =>
  (pdfRendererPromise ??= importPDFRenderer().catch((error) => {
    pdfRendererPromise = undefined;
    throw error;
  }));
