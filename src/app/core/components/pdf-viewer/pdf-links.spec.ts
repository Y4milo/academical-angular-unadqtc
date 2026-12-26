import type { PDFPageProxy, PageViewport } from 'pdfjs-dist';
import { linksOf } from './pdf-links';

const view = { width: 200, height: 100, convertToViewportPoint: (x: number, y: number) => [x, 100 - y] } as unknown as PageViewport;
const page = (texts: { str: string; transform?: number[]; width?: number }[], notes: unknown[] = []) => ({
  getAnnotations: async () => notes,
  getTextContent: async () => ({ items: texts.map(text => ({ transform: [10, 0, 0, 10, 0, 20], width: 200, ...text })) }),
}) as unknown as PDFPageProxy;
const hrefs = async (...texts: string[]) => (await linksOf(page(texts.map(str => ({ str }))), view)).map(link => link.href);

describe('Links of a PDF page', () => {
  it('finds the addresses written as text, without the punctuation that follows them', async () => {
    expect(await hrefs('Verifique en https://verifica.test/ABCDE-12345 Clave', 'Vea www.unadqtc.edu.pe.', '(http://a.test/b), y sin dirección'))
      .toEqual(['https://verifica.test/ABCDE-12345', 'https://www.unadqtc.edu.pe', 'http://a.test/b']);
  });

  it('leaves out an address cut at the end of the line', async () => {
    expect(await hrefs('https://verifica.test/ABCDE-')).toEqual([]);
  });

  it('puts the area on the address and not on the whole line, also when the text stands', async () => {
    const [flat] = await linksOf(page([{ str: 'antes https://a.test' }]), view);
    expect(flat.left).toBeGreaterThan(20);
    expect(flat.left + flat.width).toBeCloseTo(100, 0);
    expect(flat.top).toBeCloseTo(70, 0);

    const [standing] = await linksOf(page([{ str: 'https://a.test', transform: [0, 10, -10, 0, 50, 10], width: 60 }]), view);
    expect(standing.height).toBeCloseTo(60, 0);
    expect(standing.width).toBeLessThan(10);
  });

  it('does not repeat the link the PDF already has there', async () => {
    const links = await linksOf(page([{ str: 'https://a.test/visto' }], [{ subtype: 'Link', url: 'https://a.test/propio', rect: [0, 15, 200, 32] }]), view);
    expect(links.map(link => link.href)).toEqual(['https://a.test/propio']);
  });
});
