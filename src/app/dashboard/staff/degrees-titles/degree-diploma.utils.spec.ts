import {
  BACHELOR_OBTAINMENT_MODALITIES,
  coreCandidateAcademicLine,
  coreCandidateDocumentLine,
  denominationForDegreeType,
  identityNotFoundNote,
  identitySourceLabel,
  institutionalIdentityDisplayStatus,
  isProfileGenderResolved,
  obtainmentModalityForType,
  obtainmentModalityOptions,
  resolveDegreeDenomination,
  resolvedGenderLabel,
  summaryPercent,
  TITLE_OBTAINMENT_MODALITY,
  toggleCardFilter, diplomaStatus} from './degree-diploma.utils';
import {DegreeAcademicCareer, DegreeAcademicDenomination, DegreeStudentCandidate} from '../../../services/degrees-titles.service';

describe('resolveDegreeDenomination', () => {
  const denomination = {
    id: 1,
    code: 'TP-AV',
    label: 'Licenciado en Artes Visuales',
    degree_type_id: 2,
    degree_type_code: 'professional_title',
    specialty_required: false,
    denomination_male: 'Licenciado en Artes Visuales',
    denomination_female: 'Licenciada en Artes Visuales',
  } as DegreeAcademicDenomination;

  it('uses the male Arts denomination', () => expect(resolveDegreeDenomination(denomination, 'M')).toBe('Licenciado en Artes Visuales'));
  it('uses the female Arts denomination', () => expect(resolveDegreeDenomination(denomination, 'F')).toBe('Licenciada en Artes Visuales'));
  it('falls back to the general label', () => expect(resolveDegreeDenomination({...denomination, denomination_female: null}, 'F')).toBe(denomination.label));
  it('keeps the saved snapshot when reopening a record', () => expect(resolveDegreeDenomination(denomination, 'F', 'Denominación histórica')).toBe('Denominación histórica'));
});

describe('denominationForDegreeType', () => {
  const career = {
    denominations: [
      {id: 1, degree_type_id: 10, label: 'Bachiller en Educación Artística'},
      {id: 2, degree_type_id: 20, label: 'Licenciado en Educación Artística'},
    ],
  } as DegreeAcademicCareer;

  it('updates the denomination when the degree type changes', () => {
    expect(denominationForDegreeType(career, 10)?.id).toBe(1);
    expect(denominationForDegreeType(career, 20)?.id).toBe(2);
  });

  it('clears the denomination when the career changes to one without that degree type', () => {
    expect(denominationForDegreeType({...career, denominations: []}, 20)).toBeNull();
  });

  it('resolves the female variant after changing careers', () => {
    const artsCareer = {
      ...career,
      denominations: [{
        id: 3,
        degree_type_id: 20,
        label: 'Licenciado en Artes Visuales',
        denomination_male: 'Licenciado en Artes Visuales',
        denomination_female: 'Licenciada en Artes Visuales',
      }],
    } as DegreeAcademicCareer;

    expect(resolveDegreeDenomination(denominationForDegreeType(artsCareer, 20), 'F'))
      .toBe('Licenciada en Artes Visuales');
  });
});

describe('isProfileGenderResolved / resolvedGenderLabel', () => {
  it('hides the selector and resolves the male denomination when the profile provides gender M', () => {
    expect(isProfileGenderResolved(true, 'M')).toBeTrue();
    expect(resolvedGenderLabel('M')).toBe('Masculino');
  });

  it('hides the selector and resolves the female denomination when the profile provides gender F', () => {
    expect(isProfileGenderResolved(true, 'F')).toBeTrue();
    expect(resolvedGenderLabel('F')).toBe('Femenino');
  });

  it('shows the selector as required when the profile cannot resolve a gender', () => {
    expect(isProfileGenderResolved(true, null)).toBeFalse();
    expect(resolvedGenderLabel(null)).toBe('');
  });

  it('shows the selector when no candidate is selected at all, regardless of a stale form value', () => {
    expect(isProfileGenderResolved(false, 'M')).toBeFalse();
  });
});

describe('coreCandidateAcademicLine', () => {
  const ref = (label: string): {code: string; value: string; label: string} => ({code: label, value: label, label});

  it('joins facultad, carrera and especialidad with a middle dot', () => {
    expect(coreCandidateAcademicLine({faculty: ref('Facultad de Arte'), major: ref('Artes Visuales'), specialization: ref('Dibujo y Pintura')}))
      .toBe('Facultad de Arte · Artes Visuales · Dibujo y Pintura');
  });

  it('omits specialization entirely instead of a trailing separator when it is null', () => {
    expect(coreCandidateAcademicLine({faculty: ref('Facultad de Educación'), major: ref('Educación Artística'), specialization: null}))
      .toBe('Facultad de Educación · Educación Artística');
  });

  it('never renders "null" or "-" for a missing dimension', () => {
    const line = coreCandidateAcademicLine({faculty: ref('Facultad de Arte'), major: null, specialization: null});
    expect(line).not.toContain('null');
    expect(line).not.toContain('-');
    expect(line).toBe('Facultad de Arte');
  });
});

describe('coreCandidateDocumentLine', () => {
  it('renders "DNI xxxxxxxx · Código xxxxxx" on one line', () => {
    expect(coreCandidateDocumentLine({document_type: 'dni', document_number: '72718179', code: '222102'}))
      .toBe('DNI 72718179 · Código 222102');
  });

  it('uppercases a non-DNI document type using its real code', () => {
    expect(coreCandidateDocumentLine({document_type: 'ce', document_number: '000123', code: '151165'}))
      .toBe('CE 000123 · Código 151165');
  });
});

describe('institutionalIdentityDisplayStatus', () => {
  const email = (overrides: Partial<DegreeStudentCandidate['institutional_email']>) =>
    ({core: null, candidate: null, verified: null, match_status: null, verified_at: null,
      status: null, checked_at: null, error_code: null, ...overrides}) as DegreeStudentCandidate['institutional_email'];

  it('reports verified as-is', () => expect(institutionalIdentityDisplayStatus(email({status: 'verified'}))).toBe('verified'));

  it('reports not_found as-is, distinct from a technical failure', () =>
    expect(institutionalIdentityDisplayStatus(email({status: 'not_found'}))).toBe('not_found'));

  it('reports a never-checked candidate as pending, not as a technical error', () =>
    expect(institutionalIdentityDisplayStatus(email({status: 'pending', error_code: null}))).toBe('pending'));

  it('reports a Microsoft outage as technical_error, never as not_found', () =>
    expect(institutionalIdentityDisplayStatus(email({status: 'pending', error_code: 'connection_error'}))).toBe('technical_error'));

  it('defaults to pending when no institutional_email data is present yet', () =>
    expect(institutionalIdentityDisplayStatus(null)).toBe('pending'));
});

describe('obtainment modality', () => {
  it('is fixed to thesis defence for a professional title and cleared when going back to a bachelor degree', () => {
    expect(obtainmentModalityForType('professional_title', null)).toBe(TITLE_OBTAINMENT_MODALITY);
    expect(obtainmentModalityForType('professional_title', 'AUTOMÁTICO')).toBe(TITLE_OBTAINMENT_MODALITY);
    expect(obtainmentModalityForType('bachelor', TITLE_OBTAINMENT_MODALITY)).toBeNull();
    expect(obtainmentModalityForType('bachelor', 'TRABAJO ACADÉMICO')).toBe('TRABAJO ACADÉMICO');
  });

  it('offers the six university options and keeps an older saved value selectable', () => {
    expect(obtainmentModalityOptions([], null)).toEqual(BACHELOR_OBTAINMENT_MODALITIES);
    expect(BACHELOR_OBTAINMENT_MODALITIES.length).toBe(6);
    expect(obtainmentModalityOptions(['Automático', 'Trabajo académico'], null)).toEqual(['AUTOMÁTICO', 'TRABAJO ACADÉMICO']);
    expect(obtainmentModalityOptions(['Automático'], 'curso de trabajo de investigación')).toEqual(['AUTOMÁTICO', 'CURSO DE TRABAJO DE INVESTIGACIÓN']);
  });
});

describe('identity check wording', () => {
  it('names where the searched address came from', () => {
    expect(identitySourceLabel('core')).toBe('Correo registrado en Core');
    expect(identitySourceLabel('academic_code')).toContain('Generado con el código');
    expect(identitySourceLabel(undefined)).toBe('Dato guardado');
  });

  it('tells apart "Core has an address Microsoft lacks", "Core has no account yet" and "Core did not answer"', () => {
    const fromCore = identityNotFoundNote({institutional_email: '153103@unadqtc.edu.pe', institutional_email_source: 'core', core: {consulted: true, email: '153103@unadqtc.edu.pe', consulted_at: null}});
    expect(fromCore).toContain('Core registra el correo 153103@unadqtc.edu.pe');
    const noCoreAccount = identityNotFoundNote({institutional_email: '05070994@unadqtc.edu.pe', institutional_email_source: 'academic_code', core: {consulted: true, email: null, consulted_at: null}});
    expect(noCoreAccount).toContain('Core todavía no registra una cuenta');
    const coreDown = identityNotFoundNote({institutional_email: '05070994@unadqtc.edu.pe', institutional_email_source: 'academic_code', core: {consulted: false, email: null, consulted_at: null}});
    expect(coreDown).toContain('No se pudo consultar a Core');
  });
});

describe('padrón summary', () => {
  it('turns counts into whole percentages and never divides by zero', () => {
    expect(summaryPercent(1, 8)).toBe(13);
    expect(summaryPercent(5, 8)).toBe(63);
    expect(summaryPercent(8, 8)).toBe(100);
    expect(summaryPercent(0, 0)).toBe(0);
  });

  it('applies a card filter, replaces one of the same kind and lifts it when pressed again', () => {
    const pending = toggleCardFilter({}, 'ethnicity', 'pending');
    expect(pending).toEqual({ethnicity: 'pending'});
    expect(toggleCardFilter(pending, 'identity', 'not_found')).toEqual({ethnicity: 'pending', identity: 'not_found'});
    expect(toggleCardFilter(pending, 'ethnicity', 'received')).toEqual({ethnicity: 'received'});
    expect(toggleCardFilter(pending, 'ethnicity', 'pending')).toEqual({});
  });
});

describe('diplomaStatus', () => {
  it('says a record without pending data is ready', () => {
    expect(diplomaStatus({ready: true, missing: []})).toEqual({ready: true, label: 'Listo para descargar', summary: 'Datos completos', all: ''});
    expect(diplomaStatus(undefined).ready).toBeTrue();
  });

  it('names what is missing and counts the rest', () => {
    const one = diplomaStatus({ready: false, missing: ['número de diploma']});
    expect(one.ready).toBeFalse();
    expect(one.label).toBe('Falta 1 dato');
    expect(one.summary).toBe('Falta: número de diploma');

    const many = diplomaStatus({ready: false, missing: ['a', 'b', 'c', 'd', 'e']});
    expect(many.label).toBe('Faltan 5 datos');
    expect(many.summary).toBe('Falta: a, b, c y 2 más');
    expect(many.all).toBe('Falta: a, b, c, d, e');
  });
});
