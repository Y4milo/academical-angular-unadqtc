import { CoreUnit } from '../../../../../services/directives.service';
import { groupsOf, moveBlock, moveChild, regroup, RouteOfficeRow, sameRoute, toBlocks } from './route-offices.util';

describe('route offices', () => {
  const unit = (code: string, parent: string | null): CoreUnit => ({ code, acronym: code.toUpperCase(), name: code, unit_type: null, parent_code: parent });
  /** Como en Core: PCO es la cabeza; OPP y OAJ dependen de PCO; UPME de OPP; UE de UPME. */
  const catalog = [unit('pco', null), unit('opp', 'pco'), unit('oaj', 'pco'), unit('upme', 'opp'), unit('ue', 'upme')];
  const row = (code: string, parent: string | null = null): RouteOfficeRow => ({ unit: code, label: code, acronym: code.toUpperCase(), parent, role: 'visto_bueno', only_if_quality: false, holder: null });
  const units = (rows: RouteOfficeRow[]) => rows.map(item => item.unit + (item.parent ? '<' + item.parent : ''));

  it('groups an office under the highest superior that is in the list, never under the head', () => {
    expect(groupsOf(['pco', 'opp', 'upme', 'oaj'], catalog)).toEqual({ pco: null, opp: null, upme: 'opp', oaj: null });
    // One level: UE depends on UPME and UPME on OPP, so both go inside OPP.
    expect(groupsOf(['opp', 'upme', 'ue'], catalog)).toEqual({ opp: null, upme: 'opp', ue: 'opp' });
    // Without OPP in the list, UPME stands on its own.
    expect(groupsOf(['pco', 'upme'], catalog)).toEqual({ pco: null, upme: null });
  });

  it('regroups keeping each office right under the one it depends on, and does nothing without the catalog', () => {
    expect(units(regroup([row('upme'), row('pco'), row('opp')], catalog))).toEqual(['pco', 'opp', 'upme<opp']);
    expect(units(regroup([row('upme'), row('pco')], null))).toEqual(['upme', 'pco']);
  });

  it('moves a principal with the offices that depend on it, and a dependent only among its sisters', () => {
    const rows = [row('pco'), row('opp'), row('upme', 'opp'), row('ue', 'opp'), row('oaj')];

    expect(toBlocks(rows).map(block => block.principal.unit)).toEqual(['pco', 'opp', 'oaj']);
    expect(units(moveBlock(rows, 1, 0))).toEqual(['opp', 'upme<opp', 'ue<opp', 'pco', 'oaj']);
    expect(units(moveChild(rows, 'opp', 0, 1))).toEqual(['pco', 'opp', 'ue<opp', 'upme<opp', 'oaj']);
    expect(moveBlock(rows, 0, 9)).toBe(rows);
  });

  it('knows when there is nothing to save in the list', () => {
    const rows = [row('pco'), row('oaj')];

    expect(sameRoute(rows, [row('pco'), row('oaj')])).toBeTrue();
    expect(sameRoute(rows, [row('oaj'), row('pco')])).toBeFalse();
    expect(sameRoute(rows, [row('pco'), { ...row('oaj'), role: 'aprobacion' }])).toBeFalse();
  });
});
