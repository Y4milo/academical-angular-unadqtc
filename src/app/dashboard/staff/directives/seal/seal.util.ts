import { SealAction, SealAdjustment, SealLayout, SealValues, SheetPlace } from '../../../../services/directives.service';

/** Los textos y las reglas de la hoja de firmas y el sellado, compartidos por la configuración y por cada documento. */

export const MAX_SEAL_RULES = 20;

export const SEAL_ACTION_OPTIONS: { label: string; value: SealAction }[] = [
  { label: 'No sellar esta página', value: 'none' },
  { label: 'QR con contenido al costado izquierdo', value: 'strip_left' },
  { label: 'QR con contenido al costado derecho', value: 'strip_right' },
  { label: 'QR con contenido abajo', value: 'footer' },
  { label: 'QR con contenido abajo, sin línea', value: 'footer_plain' },
];

/** Las páginas que ninguna regla toma no pueden llevar la franja a la derecha. */
export const SEAL_BASE_OPTIONS: { label: string; value: SealLayout }[] = [
  { label: 'QR con contenido al costado izquierdo', value: 'strip' },
  { label: 'QR con contenido abajo', value: 'footer' },
  { label: 'No sellar', value: 'none' },
];

export const SHEET_PLACE_OPTIONS: { label: string; value: SheetPlace }[] = [
  { label: 'Al final', value: 'end' },
  { label: 'Segunda página', value: 'second' },
  { label: 'En la página n.°', value: 'custom' },
  { label: 'Reemplaza la página n.°', value: 'replace' },
];

export const SHEET_NUMBERING_OPTIONS: { label: string; value: SealValues['sheet_numbering'] }[] = [
  { label: 'De arriba abajo', value: 'position' },
  { label: 'Orden de firma', value: 'signing' },
];

export const CONTENT_LEVEL_OPTIONS: { label: string; value: SealValues['content_min'] }[] = [
  { label: 'Rechazar el PDF (no bajar nunca)', value: 'full' },
  { label: 'Permitir quitar «Página X de N»', value: 'compact' },
  { label: 'Permitir dejar solo la dirección y la clave', value: 'minimal' },
];

/** Las formas de decir «qué páginas» al agregar una regla. */
export type RuleKind = 'numbers' | 'landscape' | 'portrait' | 'last-n' | 'first' | 'last';

export const RULE_KIND_OPTIONS: { label: string; value: RuleKind }[] = [
  { label: 'Números o rangos', value: 'numbers' },
  { label: 'Horizontales (más anchas que altas)', value: 'landscape' },
  { label: 'Verticales', value: 'portrait' },
  { label: 'Las últimas N páginas', value: 'last-n' },
  { label: 'La primera', value: 'first' },
  { label: 'La última', value: 'last' },
];

const NUMBERS = /^(\d+)(?:-(\d+|last))?$/;

/** «5, 8-10, 3-última» como lo entiende el Firmador (`5,8-10,3-last`), o null si no son números ni rangos válidos. */
export function numbersSelector(text: string): string | null {
  const tokens = text.toLowerCase().split(',').map(token => token.replace(/\s+/g, '').replace(/[uú]ltima$/, 'last')).filter(Boolean);
  const valid = tokens.every(token => {
    const match = NUMBERS.exec(token);
    if (!match || Number(match[1]) < 1) return false;

    return match[2] === undefined || match[2] === 'last' || Number(match[2]) >= Number(match[1]);
  });
  const selector = tokens.join(',');

  return tokens.length && valid && selector.length <= 60 ? selector : null;
}

/** El selector de la regla nueva, o null si lo escrito no sirve. */
export function selectorFor(kind: RuleKind, text: string, count: number | null): string | null {
  if (kind === 'numbers') return numbersSelector(text);
  if (kind === 'last-n') return count !== null && count >= 1 ? `last:${count}` : null;

  return kind;
}

const joinNumbers = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}` : items[0]);

/** El nombre en español de las páginas que toma una regla. */
export function ruleLabel(selector: string): string {
  const tokens = selector.toLowerCase().split(',').map(token => token.trim()).filter(Boolean);
  if (tokens.length === 1) {
    const token = tokens[0];
    const words: Record<string, string> = { all: 'Todas las páginas', first: 'La primera página', last: 'La última página', landscape: 'Horizontales (detectadas)', portrait: 'Verticales (detectadas)' };
    if (words[token]) return words[token];
    const lastN = /^last:(\d+)$/.exec(token);
    if (lastN) return lastN[1] === '1' ? 'La última página' : `Las ${lastN[1]} últimas páginas`;
    const range = /^(\d+)-(\d+|last)$/.exec(token);
    if (range) return range[2] === 'last' ? `Desde la página ${range[1]} hasta la última` : `Páginas ${range[1]} a ${range[2]}`;
    if (/^\d+$/.test(token)) return `Página ${token}`;
  }

  return tokens.every(token => /^\d+$/.test(token)) ? `Páginas ${joinNumbers(tokens)}` : `Páginas: ${selector}`;
}

/** ¿La regla toma esa página? Las mismas formas que entiende el Firmador. */
export function matchesPage(selector: string, page: number, pages: number, landscape: boolean): boolean {
  return selector.toLowerCase().split(',').map(token => token.trim()).filter(Boolean).some(token => {
    if (token === 'all') return true;
    if (token === 'first') return page === 1;
    if (token === 'landscape' || token === 'portrait') return (token === 'landscape') === landscape;
    const lastN = /^last:(\d+)$/.exec(token);
    if (lastN) return page > pages - Number(lastN[1]);
    const match = /^(\d+|last)(?:-(\d+|last))?$/.exec(token);
    if (!match) return false;
    const number = (value: string): number => (value === 'last' ? pages : Number(value));

    return page >= number(match[1]) && page <= number(match[2] ?? match[1]);
  });
}

/** Lo que se hace con las páginas que ninguna regla toma. */
export const baseAction = (layout: SealLayout): SealAction => (layout === 'strip' ? 'strip_left' : layout);

export type PageMark = SealAction | 'sheet';

/** Cómo queda una página del PDF: la que la hoja reemplaza, la de la primera regla que la toma o la de las demás. */
export function markOf(values: SealValues, page: number, pages: number, landscape: boolean): PageMark {
  if (values.sheet && values.sheet_pos === 'replace' && page === values.sheet_page) return 'sheet';

  return values.rules.find(rule => matchesPage(rule.pages, page, pages, landscape))?.action ?? baseAction(values.layout);
}

export function sheetPlaceText(values: SealAdjustment): string {
  if (!values.sheet) return 'Sin hoja de firmas';

  return { end: 'Hoja: al final', second: 'Hoja: segunda página', custom: `Hoja: en la página ${values.sheet_page}`, replace: `Hoja: reemplaza la página ${values.sheet_page}` }[values.sheet_pos];
}

export const baseText = (layout: SealLayout): string => SEAL_BASE_OPTIONS.find(option => option.value === layout)!.label;

export const rulesCountText = (count: number): string => (count === 1 ? '1 regla' : `${count} reglas`);

export function adjustmentOf(values: SealValues): SealAdjustment {
  return { layout: values.layout, rules: values.rules.map(rule => ({ ...rule })), sheet: values.sheet, sheet_pos: values.sheet_pos, sheet_page: values.sheet_page };
}

export const copyValues = (values: SealValues): SealValues => ({ ...values, rules: values.rules.map(rule => ({ ...rule })) });

const KEYS: (keyof SealValues)[] = ['layout', 'rules', 'content_min', 'page_text', 'sheet', 'sheet_pos', 'sheet_page', 'sheet_title', 'sheet_numbering'];

const KEY_NAMES: Record<keyof SealValues, string> = {
  layout: 'demás páginas', rules: 'reglas', content_min: 'contenido del QR', page_text: '«Página X de N»', sheet: 'hoja de firmas', sheet_pos: 'lugar de la hoja',
  sheet_page: 'página de la hoja', sheet_title: 'título de la hoja', sheet_numbering: 'numeración',
};

const same = (key: keyof SealValues, a: SealValues, b: SealValues): boolean =>
  key === 'rules' ? a.rules.length === b.rules.length && a.rules.every((rule, index) => rule.pages === b.rules[index].pages && rule.action === b.rules[index].action) : a[key] === b[key];

export const sameValues = (a: SealValues, b: SealValues): boolean => KEYS.every(key => same(key, a, b));

/** Lo que cuenta el registro de cambios de un ámbito. */
export function sealChangeText(before: SealValues | null, after: SealValues | null): string {
  if (!after) return 'Volvió a usar los valores generales';
  if (!before) return 'Pasó a tener valores propios';
  const changed = KEYS.filter(key => !same(key, before, after)).map(key => KEY_NAMES[key]);

  return changed.length ? `Cambió: ${changed.join(', ')}` : 'Sin cambios';
}
