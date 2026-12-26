import type { PDFPageProxy, PageViewport } from 'pdfjs-dist';

/** A link over a page: where it goes and its area, in percent of the page as it is seen. */
export interface PageLink { href: string; title: string; left: number; top: number; width: number; height: number }

type Point = readonly [number, number];

/** Only the web and the mail open: a PDF can carry any address. */
const OPENS = /^(https?:|mailto:)/i;
const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>"'«»]+/gi;

/**
 * The links of a page: the ones the PDF carries and, where it has none, the web addresses written as plain text (the
 * footer of the documents signed before the signer made it a link).
 */
export async function linksOf(page: PDFPageProxy, view: PageViewport): Promise<PageLink[]> {
  const own: PageLink[] = [];
  for (const note of await page.getAnnotations({ intent: 'display' })) {
    const href: string = note.url ?? '';
    if (note.subtype !== 'Link' || !OPENS.test(href)) continue;
    const [x1, y1, x2, y2]: number[] = note.rect;
    own.push(link(href, view, [[x1, y1], [x2, y2]]));
  }

  const written: PageLink[] = [];
  for (const item of (await page.getTextContent()).items) {
    if (!('str' in item) || !item.str.trim()) continue;
    for (const found of item.str.matchAll(ADDRESS)) {
      const text = found[0].replace(/[.,;:)\]]+$/, '');
      // A hyphen at the end of the line: the address goes on below and half of it would open something else.
      if (text.endsWith('-')) continue;
      const area = link(/^www\./i.test(text) ? `https://${text}` : text, view, corners(item, found.index, found.index + text.length));
      if (!own.some(other => overlap(other, area))) written.push(area);
    }
  }

  return [...own, ...written];
}

function link(href: string, view: PageViewport, points: Point[]): PageLink {
  const seen = points.map(([x, y]) => view.convertToViewportPoint(x, y));
  const xs = seen.map(point => point[0]);
  const ys = seen.map(point => point[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);

  return {
    href,
    title: /^mailto:/i.test(href) ? `Escribir un correo a ${href.slice(7).split('?')[0]}` : `Abrir en otra pestaña: ${href}`,
    left: (left / view.width) * 100,
    top: (top / view.height) * 100,
    width: ((Math.max(...xs) - left) / view.width) * 100,
    height: ((Math.max(...ys) - top) / view.height) * 100,
  };
}

/** The corners of a piece of a line of text, whatever way the line reads. PDF.js gives the width of the whole line. */
function corners(item: { str: string; width: number; transform: number[] }, from: number, to: number): Point[] {
  const [a, b, c, d, x, y] = item.transform;
  const along = Math.hypot(a, b) || 1;
  const up = Math.hypot(c, d) || 1;
  const at = (count: number) => (item.width * widthOf(item.str.slice(0, count))) / (widthOf(item.str) || 1);
  const point = (way: number, rise: number): Point => [x + (a / along) * way + (c / up) * rise, y + (b / along) * way + (d / up) * rise];

  return [point(at(from), -0.25 * up), point(at(from), up), point(at(to), -0.25 * up), point(at(to), up)];
}

let pen: CanvasRenderingContext2D | null = null;

/** Width in a common font: only the proportion between two pieces of the same line is used. */
function widthOf(text: string): number {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length;
  pen.font = '20px sans-serif';

  return pen.measureText(text).width;
}

function overlap(one: PageLink, other: PageLink): boolean {
  return one.left < other.left + other.width && other.left < one.left + one.width && one.top < other.top + other.height && other.top < one.top + one.height;
}
