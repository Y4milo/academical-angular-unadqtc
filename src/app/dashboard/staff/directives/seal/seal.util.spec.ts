import { sealValues } from '../testing/directive-fixtures';
import { markOf, matchesPage, numbersSelector, ruleLabel, sealChangeText, selectorFor } from './seal.util';

describe('seal.util', () => {
  it('writes numbers and ranges as the signer reads them, and refuses what it would refuse', () => {
    expect(numbersSelector(' 5, 8 - 10, 3-última ')).toBe('5,8-10,3-last');
    expect(numbersSelector('3-ultima')).toBe('3-last');
    for (const bad of ['', ' , ', '0', '9-3', 'cinco', '1-', '-3', 'even', '1.5']) expect(numbersSelector(bad)).withContext(bad).toBeNull();
    expect(numbersSelector(Array.from({ length: 30 }, (_, index) => index + 1).join(','))).toBeNull();
  });

  it('builds the selector of each kind of rule', () => {
    expect(selectorFor('last-n', '', 2)).toBe('last:2');
    expect(selectorFor('last-n', '', null)).toBeNull();
    expect(selectorFor('landscape', '', null)).toBe('landscape');
    expect(selectorFor('numbers', '4', null)).toBe('4');
  });

  it('names the pages of a rule', () => {
    expect(ruleLabel('first')).toBe('La primera página');
    expect(ruleLabel('last:2')).toBe('Las 2 últimas páginas');
    expect(ruleLabel('1,2,4')).toBe('Páginas 1, 2 y 4');
    expect(ruleLabel('8-10')).toBe('Páginas 8 a 10');
    expect(ruleLabel('3-last')).toBe('Desde la página 3 hasta la última');
    expect(ruleLabel('landscape')).toBe('Horizontales (detectadas)');
    expect(ruleLabel('1,8-10')).toBe('Páginas: 1,8-10');
  });

  it('matches pages as the signer does', () => {
    expect(matchesPage('last:2', 9, 10, false)).toBeTrue();
    expect(matchesPage('last:2', 8, 10, false)).toBeFalse();
    expect(matchesPage('3-last', 10, 10, false)).toBeTrue();
    expect(matchesPage('1, 4-5', 5, 10, false)).toBeTrue();
    expect(matchesPage('portrait', 1, 10, true)).toBeFalse();
    expect(matchesPage('landscape', 1, 10, true)).toBeTrue();
    expect(matchesPage('last', 10, 10, false)).toBeTrue();
  });

  it('gives each page the replacing sheet, the first rule that takes it or the rest', () => {
    const values = sealValues({ layout: 'footer', sheet_pos: 'replace', sheet_page: 3, rules: [{ pages: 'landscape', action: 'footer_plain' }, { pages: '1-4', action: 'none' }] });

    expect(markOf(values, 3, 10, true)).toBe('sheet');
    expect(markOf(values, 2, 10, true)).toBe('footer_plain');
    expect(markOf(values, 2, 10, false)).toBe('none');
    expect(markOf(values, 8, 10, false)).toBe('footer');
    expect(markOf(sealValues({ rules: [] }), 2, 3, false)).toBe('strip_left');
  });

  it('tells a change of the log in words', () => {
    expect(sealChangeText(null, sealValues())).toBe('Pasó a tener valores propios');
    expect(sealChangeText(sealValues(), null)).toBe('Volvió a usar los valores generales');
    expect(sealChangeText(sealValues(), sealValues({ sheet_pos: 'second', rules: [] }))).toBe('Cambió: reglas, lugar de la hoja');
  });
});
