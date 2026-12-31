import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ensurePromiseTry } from './promise-try';

export interface OpenPdf {
  document: PDFDocumentProxy;
  /** Frees the file and the worker that read it. */
  close(): void;
}

/** Opens a PDF with PDF.js, which is downloaded only when a screen first shows one. Each file has its own worker. */
@Injectable({ providedIn: 'root' })
export class PdfLoaderService {
  private readonly page = inject(DOCUMENT);

  async open(bytes: ArrayBuffer): Promise<OpenPdf> {
    ensurePromiseTry();
    const pdfjs = await import('pdfjs-dist');
    const base = new URL('pdfjs/', this.page.baseURI).href;
    const port = new Worker(new URL('./pdf.worker', import.meta.url), { type: 'module' });
    // The types of PDF.js declare `port` as null; it takes the worker.
    const worker = new pdfjs.PDFWorker({ port: port as unknown as null });
    const task = pdfjs.getDocument({ data: new Uint8Array(bytes), worker, wasmUrl: `${base}wasm/`, standardFontDataUrl: `${base}standard_fonts/` });
    const close = () => {
      void task.destroy().catch(() => undefined).then(() => {
        worker.destroy();
        port.terminate();
      });
    };

    try {
      return { document: await task.promise, close };
    } catch (error) {
      close();
      throw error;
    }
  }
}
