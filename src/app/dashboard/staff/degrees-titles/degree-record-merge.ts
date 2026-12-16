import {DegreeRecordPayload} from '../../../services/degrees-titles.service';

/** One field that changed: what it was and what it is now. */
export interface RecordFieldChange {
  key: string;
  label: string;
  from: unknown;
  to: unknown;
}

export interface RecordMerge {
  /** Fields only the other side changed: the form takes them. */
  theirs: RecordFieldChange[];
  /** Fields only this person changed, with their value: they are put back on top of the fresh record. */
  mine: Record<string, unknown> & {sunedu_data?: Record<string, unknown>};
  /** Fields both changed to different values: nothing is saved until the person chooses. */
  conflicts: RecordFieldChange[];
}

/** Fields of the dialog that are not data of the record (they only steer the save). */
const IGNORED = new Set(['version', 'force', 'acknowledge_stale_authorities', 'degree_call_id']);

/**
 * Three-way merge of the edit dialog of a padrón record: `base` is what the dialog read, `mine` what the person has now and `theirs`
 * what was saved meanwhile. A field changed only on one side keeps that change; changed on both sides to different values, it is a conflict.
 * The SUNEDU fields are compared one by one, as the API saves them (it replaces only the keys it receives).
 */
export function mergeRecordChanges(
  base: DegreeRecordPayload | null,
  mine: DegreeRecordPayload,
  theirs: DegreeRecordPayload,
  label: (key: string) => string,
): RecordMerge {
  const result: RecordMerge = {theirs: [], mine: {}, conflicts: []};
  const start = base ?? mine;
  const compare = (key: string, was: unknown, now: unknown, fresh: unknown, setMine: (value: unknown) => void): void => {
    const iChanged = !same(was, now);
    const theyChanged = !same(was, fresh);
    if (iChanged && theyChanged && !same(now, fresh)) {
      result.conflicts.push({key, label: label(key), from: now, to: fresh});
    } else if (iChanged) {
      setMine(now);
    } else if (theyChanged) {
      result.theirs.push({key, label: label(key), from: was, to: fresh});
    }
  };

  const keys = new Set([...Object.keys(start), ...Object.keys(mine), ...Object.keys(theirs)]);
  keys.forEach(key => {
    if (IGNORED.has(key) || key === 'sunedu_data') return;
    compare(key, (start as never)[key], (mine as never)[key], (theirs as never)[key], value => {
      result.mine[key] = value;
    });
  });

  const suneduKeys = new Set([...Object.keys(start.sunedu_data ?? {}), ...Object.keys(mine.sunedu_data ?? {}), ...Object.keys(theirs.sunedu_data ?? {})]);
  suneduKeys.forEach(key => {
    compare(`sunedu_data.${key}`, start.sunedu_data?.[key], mine.sunedu_data?.[key], theirs.sunedu_data?.[key], value => {
      result.mine.sunedu_data = {...(result.mine.sunedu_data ?? {}), [key]: value};
    });
  });

  return result;
}

/** Empty text, null and undefined are the same «nothing»; numbers and their text are the same value. */
function same(left: unknown, right: unknown): boolean {
  const normal = (value: unknown): string => value === null || value === undefined || value === '' ? '' : String(value);
  return normal(left) === normal(right);
}

/** How a value reads in the notice: «—» for nothing. */
export function changeText(value: unknown): string {
  return value === null || value === undefined || value === '' ? '—' : String(value);
}
