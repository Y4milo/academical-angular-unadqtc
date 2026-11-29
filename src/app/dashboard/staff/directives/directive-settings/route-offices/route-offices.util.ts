import { CoreUnit, DirectiveRouteOffice, DirectiveRouteOfficeInput, RouteOfficeRole } from '../../../../../services/directives.service';

/** La hoja de firmas tiene 12 lugares y la oficina de origen firma siempre. */
export const MAX_ROUTE_OFFICES = 11;

/** Una oficina de la lista mientras se edita: lo que dice el servidor más la sigla de Core. */
export interface RouteOfficeRow {
  unit: string;
  label: string;
  acronym: string;
  /** La oficina de la lista de la que depende según Core; null si es principal. */
  parent: string | null;
  role: RouteOfficeRole;
  only_if_quality: boolean;
  holder: DirectiveRouteOffice['holder'];
  /** Recién agregada y sin guardar. */
  isNew?: boolean;
}

/** Una oficina principal con las que dependen de ella: se arrastran juntas. */
export interface RouteOfficeBlock {
  principal: RouteOfficeRow;
  children: RouteOfficeRow[];
}

const acronymOf = (unit: string, catalog: CoreUnit[] | null): string => catalog?.find(item => item.code === unit)?.acronym || unit.toUpperCase();

export function rowsFrom(offices: DirectiveRouteOffice[], catalog: CoreUnit[] | null): RouteOfficeRow[] {
  return offices.map(office => ({
    unit: office.unit,
    label: office.label,
    acronym: acronymOf(office.unit, catalog),
    parent: office.parent,
    role: office.role,
    only_if_quality: office.only_if_quality,
    holder: office.holder,
  }));
}

/**
 * De qué oficina de la lista depende cada una, según Core: la más alta de sus superiores que también está en la lista, sin contar la cabeza de la
 * institución (la que no depende de nadie), porque de ella dependen todas. Es la misma regla que `DirectiveRouteOffices::groups()` del API.
 */
export function groupsOf(units: string[], catalog: CoreUnit[]): Record<string, string | null> {
  const parentOf = (code: string): string | null => catalog.find(item => item.code === code)?.parent_code ?? null;
  const inList = new Set(units);
  const groups: Record<string, string | null> = {};

  for (const unit of units) {
    let group: string | null = null;
    const seen = new Set([unit]);

    for (let up = parentOf(unit); up !== null && !seen.has(up); up = parentOf(up)) {
      seen.add(up);
      if (inList.has(up) && parentOf(up) !== null) group = up;
    }

    groups[unit] = group;
  }

  return groups;
}

export function toBlocks(rows: RouteOfficeRow[]): RouteOfficeBlock[] {
  const blocks: RouteOfficeBlock[] = [];

  for (const row of rows) {
    const block = row.parent ? blocks.find(item => item.principal.unit === row.parent) : undefined;
    if (block) block.children.push(row);
    else blocks.push({ principal: row, children: [] });
  }

  return blocks;
}

export const flatten = (blocks: RouteOfficeBlock[]): RouteOfficeRow[] => blocks.flatMap(block => [block.principal, ...block.children]);

/**
 * Vuelve a agrupar según Core y deja cada oficina justo debajo de la que depende (en el orden en que estaban). Sin el catálogo (Core no respondió)
 * se queda como estaba.
 */
export function regroup(rows: RouteOfficeRow[], catalog: CoreUnit[] | null): RouteOfficeRow[] {
  if (!catalog) return rows;

  const groups = groupsOf(rows.map(row => row.unit), catalog);
  const withParents = rows.map(row => ({ ...row, parent: groups[row.unit] ?? null }));
  const principals = withParents.filter(row => row.parent === null);

  return flatten(principals.map(principal => ({ principal, children: withParents.filter(row => row.parent === principal.unit) })));
}

/** Mueve una oficina principal (con las que dependen de ella) a otro lugar entre las principales. */
export function moveBlock(rows: RouteOfficeRow[], from: number, to: number): RouteOfficeRow[] {
  const blocks = toBlocks(rows);
  if (from === to || from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) return rows;
  const [moved] = blocks.splice(from, 1);
  blocks.splice(to, 0, moved);

  return flatten(blocks);
}

/** Mueve una oficina entre las que dependen de la misma principal. */
export function moveChild(rows: RouteOfficeRow[], parent: string, from: number, to: number): RouteOfficeRow[] {
  const blocks = toBlocks(rows);
  const block = blocks.find(item => item.principal.unit === parent);
  if (!block || from === to || from < 0 || to < 0 || from >= block.children.length || to >= block.children.length) return rows;
  const [moved] = block.children.splice(from, 1);
  block.children.splice(to, 0, moved);

  return flatten(blocks);
}

export const toInput = (rows: RouteOfficeRow[]): DirectiveRouteOfficeInput[] => rows.map(row => ({ unit: row.unit, role: row.role, only_if_quality: row.only_if_quality }));

/** Igual orden, oficinas, roles y «solo calidad»: no hay nada que guardar en la lista. */
export const sameRoute = (a: RouteOfficeRow[], b: RouteOfficeRow[]): boolean => JSON.stringify(toInput(a)) === JSON.stringify(toInput(b));

/** Lo que dice la etiqueta de la condición de quien firma. */
export function conditionTag(holder: DirectiveRouteOffice['holder']): { label: string; severity: 'success' | 'warn' | 'info' | 'danger' } {
  if (!holder) return { label: 'Sin titular en Core', severity: 'danger' };
  if (holder.condition === 'encargado') return { label: 'Encargado', severity: 'warn' };
  if (holder.condition === 'suplente') return { label: 'Suplente', severity: 'info' };

  return { label: 'Titular', severity: 'success' };
}
