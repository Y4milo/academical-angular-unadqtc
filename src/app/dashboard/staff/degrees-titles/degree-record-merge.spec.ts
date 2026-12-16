import {DegreeRecordPayload} from '../../../services/degrees-titles.service';
import {mergeRecordChanges} from './degree-record-merge';

describe('mergeRecordChanges', () => {
  const payload = (overrides: Partial<DegreeRecordPayload> = {}): DegreeRecordPayload => ({
    degree_type_id: 1, gender: 'F', diploma_issue_type_id: 2, faculty_id: 3, professional_career_id: 4, degree_program_id: null,
    degree_denomination_id: 5, resolution_number: 'R-1', resolution_date: '2026-12-01', diploma_number: '', diploma_date: null,
    registry_book: '', registry_folio: '', registry_number: '', sunedu_data: {NUM_CRED: 200, MOD_EST: 'P'},
    ...overrides,
  });
  const label = (key: string) => key;

  it('keeps my changes and takes theirs when they touch different fields', () => {
    const merge = mergeRecordChanges(payload(), payload({diploma_number: '0001245'}), payload({resolution_number: 'R-2', sunedu_data: {NUM_CRED: 210, MOD_EST: 'P'}}), label);

    expect(merge.conflicts).toEqual([]);
    expect(merge.mine).toEqual({diploma_number: '0001245'});
    expect(merge.theirs.map(change => change.key)).toEqual(['resolution_number', 'sunedu_data.NUM_CRED']);
  });

  it('is a conflict only when both changed the same field to different values', () => {
    const base = payload();
    expect(mergeRecordChanges(base, payload({diploma_number: 'A'}), payload({diploma_number: 'B'}), label).conflicts)
      .toEqual([{key: 'diploma_number', label: 'diploma_number', from: 'A', to: 'B'}]);
    expect(mergeRecordChanges(base, payload({diploma_number: 'A'}), payload({diploma_number: 'A'}), label).conflicts).toEqual([]);
  });

  it('treats empty text, null and numbers written as text as the same value, and ignores the save flags', () => {
    const merge = mergeRecordChanges(payload({diploma_number: ''}), payload({diploma_number: null as never, version: 'v1'}), payload({sunedu_data: {NUM_CRED: '200', MOD_EST: 'P'}}), label);

    expect(merge).toEqual({theirs: [], mine: {}, conflicts: []});
  });
});
