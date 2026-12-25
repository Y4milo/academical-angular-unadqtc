import { TestBed } from '@angular/core/testing';
import { problemOfBytes, problemOfError } from './file-problem';
import { PdfLoaderService } from './pdf-loader.service';
import { PdfViewerComponent } from './pdf-viewer.component';

const pdf = (text = '%PDF-1.4') => new Blob([text], { type: 'application/pdf' });

/** A document of blank upright pages: what the viewer needs from PDF.js. */
function fakePdf(pages: number) {
  const page = {
    rotate: 0,
    getTextContent: async () => ({ items: [] }),
    getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 140 * scale }),
    render: () => ({ promise: Promise.resolve() }),
  };

  return { document: { numPages: pages, getPage: async () => page }, close: jasmine.createSpy('close') };
}

describe('PDF viewer', () => {
  async function create(open: () => Promise<unknown>, inputs: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({ imports: [PdfViewerComponent], providers: [{ provide: PdfLoaderService, useValue: { open } }] });
    const fixture = TestBed.createComponent(PdfViewerComponent);
    const problems: string[] = [];
    fixture.componentInstance.failed.subscribe(problem => problems.push(problem));
    for (const [name, value] of Object.entries({ data: pdf(), ...inputs })) fixture.componentRef.setInput(name, value);
    fixture.autoDetectChanges();
    const settle = async () => { await new Promise(resolve => setTimeout(resolve, 30)); await fixture.whenStable(); };
    await settle();
    const buttons = () => Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLElement>).map(button => button.getAttribute('aria-label'));

    return { fixture, viewer: fixture.componentInstance, problems, settle, buttons };
  }

  it('shows every page with all the tools', async () => {
    const { fixture, viewer, buttons } = await create(async () => fakePdf(3));

    expect(viewer.state()).toBe('ready');
    expect(fixture.nativeElement.querySelectorAll('[data-page]').length).toBe(3);
    expect(buttons()).toEqual(['Página anterior', 'Página siguiente', 'Alejar', 'Acercar', 'Ajustar al ancho', 'Girar las páginas', 'Imprimir']);
  });

  it('keeps only the zoom in a document of the system, and the pages when it has more than one', async () => {
    const one = await create(async () => fakePdf(1), { tools: 'basic' });
    expect(one.buttons()).toEqual(['Alejar', 'Acercar', 'Ajustar al ancho']);

    TestBed.resetTestingModule();
    const two = await create(async () => fakePdf(2), { tools: 'basic' });
    expect(two.buttons()).toEqual(['Página anterior', 'Página siguiente', 'Alejar', 'Acercar', 'Ajustar al ancho']);
  });

  it('keeps the zoom when a newer version of the document arrives, and frees the older one', async () => {
    const opened = [fakePdf(1), fakePdf(1)];
    let next = 0;
    const { fixture, viewer, settle } = await create(async () => opened[next++], { tools: 'basic' });
    viewer.changeZoom(1);
    fixture.componentRef.setInput('data', pdf('%PDF-1.5'));
    fixture.detectChanges();
    expect(viewer.state()).toBe('ready');
    await settle();

    expect(viewer.percent()).toBe(125);
    expect(opened[0].close).toHaveBeenCalled();
    expect(opened[1].close).not.toHaveBeenCalled();
    fixture.destroy();
    expect(opened[1].close).toHaveBeenCalled();
  });

  it('tells why a file cannot be shown, without opening what is not a PDF', async () => {
    const open = jasmine.createSpy('open').and.returnValue(Promise.reject({ name: 'PasswordException' }));
    const { fixture, problems, settle } = await create(open, { data: new Blob([]) });
    expect(problems).toEqual(['empty']);
    expect(open).not.toHaveBeenCalled();

    fixture.componentRef.setInput('data', pdf());
    await settle();
    expect(problems).toEqual(['empty', 'locked']);
  });

  it('falls back to the viewer of the browser when PDF.js cannot start', async () => {
    const { viewer, problems, fixture } = await create(() => Promise.reject(new TypeError('no worker')));

    expect(problems).toEqual([]);
    expect(viewer.state()).toBe('native');
    expect(fixture.nativeElement.querySelector('iframe')).not.toBeNull();
  });

  it('recognises the problems of a file', () => {
    const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
    expect(problemOfBytes(bytes('<html>error</html>'))).toBe('damaged');
    expect(problemOfBytes(bytes('\n%PDF-1.7'))).toBeNull();
    expect(problemOfError({ name: 'InvalidPDFException' })).toBe('damaged');
    expect(problemOfError(new Error('network'))).toBeNull();
  });
});
