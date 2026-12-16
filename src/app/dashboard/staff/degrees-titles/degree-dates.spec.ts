import { parseRecordDate } from './degree-dates';

describe('parseRecordDate', () => {
  const day = (date: Date | null) => date && [date.getFullYear(), date.getMonth() + 1, date.getDate()];

  it('reads the yyyy-mm-dd the API sends, with or without a time', () => {
    expect(day(parseRecordDate('2025-08-15'))).toEqual([2025, 8, 15]);
    expect(day(parseRecordDate('2025-08-15T00:00:00.000000Z'))).toEqual([2025, 8, 15]);
  });

  it('reads the dd/mm/yyyy kept by records imported from SISGRADTI', () => {
    expect(day(parseRecordDate('15/08/2025'))).toEqual([2025, 8, 15]);
    expect(day(parseRecordDate('01/04/2011'))).toEqual([2011, 4, 1]);
  });

  it('leaves empty what is not a real date', () => {
    expect(parseRecordDate(null)).toBeNull();
    expect(parseRecordDate('')).toBeNull();
    expect(parseRecordDate('31/02/2025')).toBeNull();
    expect(parseRecordDate('SIN FECHA')).toBeNull();
  });
});
