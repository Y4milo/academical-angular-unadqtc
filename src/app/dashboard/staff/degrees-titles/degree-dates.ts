/**
 * Reads a date of a padrón record as a local calendar day. The API sends yyyy-mm-dd, but records imported from
 * SISGRADTI may still keep the SUNEDU copy as dd/mm/yyyy text; both are read, and anything else is left empty
 * instead of becoming an invalid date.
 */
export function parseRecordDate(value: string | null | undefined): Date | null {
  const text = (value ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const [year, month, day] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : local ? [Number(local[3]), Number(local[2]), Number(local[1])] : [NaN, NaN, NaN];
  if (!year) return null;

  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}
