import {Injectable} from '@angular/core';
import {HttpClient, HttpHeaders, HttpParams, HttpResponse} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../environments/environment';
import {ApiData} from '../models/api/api-data.model';

export type DegreeCallStatusValue = 'draft' | 'open' | 'closed' | 'exported' | 'annulled';

export interface DegreeCallStatus {
  id: number;
  value: DegreeCallStatusValue;
  label: string;
}

/** Somebody has the edit dialog of a call or of a student open (the API frees it two minutes after the last renewal). */
export interface DegreeEditLockInfo {
  user_id: number;
  name: string;
  since: string | null;
  expires_at: string | null;
  tab: string;
}

export type DegreeEditLockType = 'call' | 'record';

export interface DegreeCall {
  id: number;
  name: string;
  resolution_number: string | null;
  resolution_date: string | null;
  status: DegreeCallStatus;
  records_count: number;
  exports_count: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Who is editing the call now. */
  lock?: DegreeEditLockInfo | null;
  /** Somebody editing one of its students (closing and exporting wait). */
  record_lock?: (DegreeEditLockInfo & {count: number}) | null;
}

/** A call no longer carries a resolution: its form sets the name and the state (open or closed). */
export interface DegreeCallPayload {
  name: string;
  status?: 'open' | 'closed';
  /** The updated_at the dialog read; a different one on the server means somebody saved meanwhile. */
  version?: string | null;
  /** «Guardar encima»: save even if somebody saved meanwhile. */
  force?: boolean;
}

export interface DegreeCallListResponse {
  data: DegreeCall[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

/** Numbers above the padrón de aptos for one call (annulled records are not counted). */
export interface DegreeRecordsSummary {
  total: number;
  by_type: {professional_title: number; bachelor: number};
  ethnicity: {received: number; pending: number};
  identity: {verified: number; not_found: number; other: number};
  complete: {complete: number; incomplete: number};
  careers: {label: string; count: number}[];
}

/** The filters a summary card applies to the list; the server uses the same classification. */
export interface DegreeRecordCardFilter {
  degree_type?: 'professional_title' | 'bachelor';
  ethnicity?: 'received' | 'pending';
  identity?: 'verified' | 'not_found' | 'other';
  complete?: 'yes' | 'no';
  career?: string;
}

export interface DegreeRecordListFilters extends DegreeRecordCardFilter {
  call_id?: number | null;
  search?: string;
  status?: string;
  page?: number;
  per_page?: number;
}

export interface DegreeCatalogOption {
  id: number;
  value?: string;
  label?: string;
  name?: string;
  resolution_number?: string | null;
  resolution_date?: string | null;
  records_count?: number;
  exports_count?: number;
}

/**
 * A degree program is not always a specialty. For example, CROA / Educación Artística
 * can have `specialization.local_id` set (a real degree program) while `specialization.code`
 * stays null. Never treat degree_program as a specialty by inference.
 */
export interface DegreeAcademicDimension {
  code: string | null;
  value: string | null;
  label: string | null;
  local_id: number | null;
}

/**
 * Search candidate sourced exclusively from the local AcademicStudentProfile replica of Core.
 * `academic_profile_id` is the primary identity for selection — never `student_id`.
 * `student_id` is a legacy operational reference only and may be null; that is expected and valid.
 */
export interface DegreeStudentCandidate {
  source: 'academic_profile' | 'manual_academic_profile';
  academic_profile_id: number | null;
  manual_academic_profile_id: number | null;
  core_person_id: number;
  core_student_id: number;
  student_id: number | null;

  code: string;
  legacy_code: string | null;

  document: {type: string | null; number: string};

  names: string;
  paternal_last_name: string;
  maternal_last_name: string | null;
  full_name: string;

  gender: {code: string | null; local_id: number | null};

  faculty: DegreeAcademicDimension;
  major: DegreeAcademicDimension;
  specialization: DegreeAcademicDimension;
  campus: DegreeAcademicDimension;

  study_plan: number | null;
  academic_is_complete: boolean;
  crosswalk_status: 'complete' | 'incomplete' | 'ambiguous';

  institutional_email: {
    core: string | null;
    candidate: string | null;
    verified: string | null;
    status: string | null;
    match_status: string | null;
    verified_at: string | null;
    checked_at: string | null;
    error_code: string | null;
  };
}

export interface CoreAcademicCatalogReference {
  code: string;
  value: string;
  label: string;
}

export interface CoreAcademicStudentCandidate {
  core_student_id: number; core_person_id: number; code: string; legacy_code: string | null;
  document_type: string | null; document_number: string; names: string;
  paternal_last_name: string; maternal_last_name: string | null; full_name: string;
  faculty: CoreAcademicCatalogReference | null;
  major: CoreAcademicCatalogReference | null;
  specialization: CoreAcademicCatalogReference | null;
}

export type DegreeStudentSearchStatus = 'found' | 'core_candidates_found' | 'core_not_found' | 'core_search_unsupported' | 'technical_error';

export interface DegreeStudentSearchResponse {
  data: DegreeStudentCandidate[];
  meta: {search: {status: DegreeStudentSearchStatus; source: 'local' | 'core' | 'none'; candidates?: CoreAcademicStudentCandidate[]}};
}

export interface DegreeResolvedIdentity {
  core_person_id: number | null;
  document_type: 'dni';
  document_number: string;
  names: string;
  paternal_last_name: string;
  maternal_last_name: string | null;
  full_name: string;
  gender: {code: string | null; value: string | null; label: string | null};
  identity_source: string | null;
}

export interface DegreeIdentityResolutionResponse {
  data: {
    status: 'academic_profile_found' | 'identity_found' | 'identity_not_found' | 'technical_error';
    source: 'core_academic' | 'core_person' | 'core';
    candidate: DegreeStudentCandidate | null;
    identity: DegreeResolvedIdentity | null;
  };
}

export type ManualAcademicCodeStatus = 'core_profile_found' | 'code_available' | 'identity_conflict' | 'technical_error';

export interface DegreeManualAcademicProfilePayload {
  document_type: 'dni'; document_number: string; core_person_id: number | null; student_code: string;
  faculty_id: number; professional_career_id: number; degree_program_id: number; campus_id: number;
  study_plan: number | null; reason: string;
}

export interface DegreeCatalogReference {
  id: number;
  code: string;
  label: string;
  metadata?: Record<string, unknown> | null;
}

export interface DegreeAcademicDenomination extends DegreeCatalogReference {
  degree_type_id: number;
  degree_type_code: string;
  specialty_required: boolean;
  denomination_male: string | null;
  denomination_female: string | null;
}

export interface DegreeAcademicProgram extends DegreeCatalogReference {
  specialty: string | null;
}

export interface DegreeAcademicCareer extends DegreeCatalogReference {
  requires_specialty: boolean;
  programs: DegreeAcademicProgram[];
  denominations: DegreeAcademicDenomination[];
}

export interface DegreeAcademicFaculty extends DegreeCatalogReference {
  careers: DegreeAcademicCareer[];
}

export interface DegreeRecord {
  id: number;
  degree_call_id: number;
  call: {id: number; name: string; status: {value: string; label: string}};
  student_id: number | null;
  academic_profile_id: number | null;
  manual_academic_profile_id: number | null;
  academic_source: 'academic_profile' | 'manual_academic_profile' | 'legacy_student' | null;
  barcode: string;
  student_code: string;
  document_type: string | null;
  document_type_label: string | null;
  document_number: string;
  gender: 'M' | 'F' | null;
  faculty_id: number | null;
  professional_career_id: number | null;
  degree_program_id: number | null;
  degree_denomination_id: number | null;
  full_name: string;
  faculty: string | null;
  major: string | null;
  specialty: string | null;
  degree_type: DegreeCatalogOption;
  diploma_issue_type: DegreeCatalogOption | null;
  status: DegreeCatalogOption;
  degree_denomination: string;
  resolution_number: string | null;
  resolution_date: string | null;
  diploma_number: string | null;
  diploma_date: string | null;
  registry_book: string | null;
  registry_folio: string | null;
  registry_number: string | null;
  sunedu_schema_version: string;
  sunedu_data: Record<string, string | number | null>;
  ethnicity_form: {
    generated: boolean; expires_at: string | null; submitted_at: string | null;
    email_recipient: string | null; email_status: string | null; email_sent_at: string | null;
    email_intended_recipient: string | null; email_test_mode: boolean;
  };
  institutional_identity: {
    personal_email: string | null; institutional_email: string | null; status: string | null;
    candidate?: string | null; match_status?: string | null; microsoft_user_id?: string | null;
    source?: 'academic_profile' | 'manual_academic_profile' | 'legacy_student'; checked_at?: string | null; error_code?: string | null;
    verified_at: string | null; synced_at: string | null;
    code_status: 'confirmed' | 'provisional'; legacy_reference: string | null;
  };
  /** Whether the diploma PDF can be generated and, when it cannot, what is missing (Spanish labels). */
  diploma?: {ready: boolean; missing: string[]};
  updated_at?: string | null;
  /** Who has the edit dialog of this student open now. */
  lock?: DegreeEditLockInfo | null;
}

export interface InstitutionalIdentityLookup {
  status?: 'verified' | 'confirmed' | 'probable' | 'review_required' | 'not_match' | 'not_found' | 'pending' | 'test' | 'invalid_domain' | 'academic_code_required';
  institutional_email?: string | null;
  institutional_email_source?: string;
  /** What Core answered when the account was checked; `consulted` is false when Core could not be reached. */
  core?: {consulted: boolean; email: string | null; consulted_at: string | null} | null;
  comparison?: {
    status: 'confirmed' | 'probable' | 'review_required' | 'not_match'; score: number;
    verified_100: boolean;
    checks: {code: boolean; at_least_one_name: boolean; father_last_name: boolean; mother_last_name: boolean;
      email_address?: boolean; account_enabled?: boolean; linked_by?: 'academic_code' | 'core_email' | null};
    differences: string[];
  };
  academical?: {code: string; full_name: string; personal_email: string | null};
  microsoft?: {
    id: string; userPrincipalName: string; mail: string | null; displayName: string;
    givenName: string | null; surname: string | null; accountEnabled: boolean; department: string | null;
  };
}

export interface EthnicityOption { code: string; label: string; }
export interface PublicEthnicityForm {
  student: {full_name: string; student_code: string; document: string};
  degree: {denomination: string; call: string | null};
  catalogs: {ethnic_options: EthnicityOption[]; language_options: EthnicityOption[]; peoples: EthnicityOption[]; languages: EthnicityOption[]};
  submitted: boolean;
  expires_at: string;
  test_mode: boolean;
}

export interface DegreeBulkProcess {
  key: string;
  action: 'pdf' | 'ethnicity-email';
  status: 'queued' | 'processing' | 'completed';
  total: number;
  processed: number;
  completed: number;
  failed: number;
  progress: number;
  download_available: boolean;
  results: {record_id: number; student_name?: string; status: 'completed' | 'failed'; message?: string}[];
}

export interface DegreeRecordPayload {
  /** Continuar bajo responsabilidad del usuario con copias de CORE vencidas o desactualizadas (se audita). */
  acknowledge_stale_authorities?: boolean;
  degree_call_id?: number;
  academic_profile_id?: number | null;
  manual_academic_profile_id?: number | null;
  student_id?: number | null;
  degree_type_id: number;
  gender: 'M' | 'F' | null;
  diploma_issue_type_id: number | null;
  faculty_id: number;
  professional_career_id: number;
  degree_program_id: number | null;
  degree_denomination_id: number;
  resolution_number: string | null;
  resolution_date: string | null;
  diploma_number: string | null;
  diploma_date: string | null;
  registry_book: string | null;
  registry_folio: string | null;
  registry_number: string | null;
  sunedu_data: Record<string, string | number | null>;
  /** The updated_at the dialog read; a different one on the server means something saved the record meanwhile. */
  version?: string | null;
  force?: boolean;
}

export type DegreeGeneralAuthorityRoleKey =
  'gyt_responsible' | 'president' | 'academic_vicepresident' | 'secretary_general';

export interface DegreeGeneralAuthorityStaff {
  id: number;
  number: string;
  full_name: string;
}

export interface DegreeGeneralAuthorityDictionaryRef {
  id: number;
  value: string;
  label: string;
}

export interface DegreeGeneralAuthority {
  id: number;
  role_key: string;
  administrative_unit: DegreeGeneralAuthorityDictionaryRef | null;
  staff: DegreeGeneralAuthorityStaff;
  professional_prefix: DegreeGeneralAuthorityDictionaryRef | null;
  academic_title: string | null;
  role_label: string;
  short_role: string | null;
  document_phrase: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
  activated_at: string | null;
  deactivated_at: string | null;
  snapshot?: DegreeGeneralAuthoritySnapshot;
}

/** Vigencia de la copia de CORE: `outdated` solo lo devuelve la verificación en vivo. */
export type CoreSnapshotStatus = 'fresh' | 'expiring' | 'expired' | 'missing' | 'outdated';

/** Origen de cada dato de una autoridad: `core` (bloqueado), `manual` (completado a mano) o faltante. */
export type CoreFieldSource = 'core' | 'manual' | null;

export type CoreResolvedField = 'academic_title' | 'professional_prefix_id' | 'email' | 'phone';

export interface DegreeGeneralAuthoritySnapshot {
  status: CoreSnapshotStatus;
  field_sources: Partial<Record<CoreResolvedField, CoreFieldSource>> | null;
  synced_at: string | null;
  expires_at: string | null;
}

export interface CoreAuthorityFields {
  status: 'available' | 'not_in_core' | 'technical_error';
  values?: {academic_title: string | null; professional_prefix_id: number | null; email: string | null; phone: string | null};
  sources?: Record<CoreResolvedField, CoreFieldSource>;
  email_candidates?: string[];
}

/** Datos que aún no existen y se completan después de designar; solo se envían los que faltan. */
export interface DegreeGeneralAuthorityCompletePayload {
  professional_prefix_id?: number | null;
  academic_title?: string | null;
  email?: string | null;
  phone?: string | null;
  reason: string;
}

export type DegreeGeneralAuthorityAuditAction = 'designated' | 'manual_completed' | 'synced_from_core' | 'stale_acknowledged';

/** Cambio auditado de una designación: quién, cuándo, por qué y qué cambió. */
export interface DegreeGeneralAuthorityAudit {
  id: number;
  role_key: string;
  action: DegreeGeneralAuthorityAuditAction;
  reason: string | null;
  changes: Record<string, unknown> | null;
  changed_by: {id: number; nick: string; name: string} | null;
  authority: {id: number; staff_name: string | null; active: boolean} | null;
  created_at: string | null;
}

export interface DegreeGeneralAuthorityAuditsResponse {
  data: DegreeGeneralAuthorityAudit[];
  meta: {current_page: number; last_page: number; per_page: number; total: number};
}

export interface CoreSnapshotCheck {
  status: CoreSnapshotStatus;
  changes: Record<string, {from: unknown; to: unknown}>;
  core_available: boolean;
  /** Core conoce a la persona pero puede no tenerla como personal (sin grado, prefijo ni correo institucional). */
  has_staff_profile?: boolean;
}

export interface CoreSnapshotRefresh {
  authority: DegreeGeneralAuthority;
  changes: Record<string, {from: unknown; to: unknown}>;
  core_available?: boolean;
  has_staff_profile?: boolean;
}

/** Advertencia 409 al crear/actualizar un registro con copias de CORE vencidas o desactualizadas. */
export interface StaleSnapshotWarning {
  requires_acknowledgement: true;
  title: string;
  message: string;
  stale_authorities: {
    role_key: string;
    role_label: string;
    full_name: string | null;
    snapshot_status: CoreSnapshotStatus;
    synced_at?: string | null;
    expires_at: string | null;
    changes: Record<string, {from: unknown; to: unknown}> | never[];
  }[];
  stale_student: {
    academic_profile_id: number;
    full_name: string;
    student_code: string;
    snapshot_status: CoreSnapshotStatus;
    synced_at: string | null;
    expires_at: string | null;
    changes?: {field: string; label: string; from: string | null; to: string | null}[];
  } | null;
  /** CORE no respondió: solo se aplicó la vigencia local. */
  core_check_unavailable?: boolean;
}

export interface DegreeGeneralDataResponse {
  data: {
    roles: {role_key: DegreeGeneralAuthorityRoleKey; current: DegreeGeneralAuthority | null}[];
    professional_prefixes: DegreeGeneralAuthorityDictionaryRef[];
  };
}

export interface DegreeGeneralAuthorityDesignationPayload {
  staff_id: number;
  professional_prefix_id: number | null;
  academic_title: string | null;
  short_role: string | null;
  document_phrase: string | null;
  email: string | null;
  phone: string | null;
}

export type DegreeGeneralAuthorityGenderStatus = 'resolved' | 'unavailable' | 'technical_error';

export interface StaffSearchResponse {
  data: {
    status: 'found' | 'not_found' | 'invalid_document';
    staff: DegreeGeneralAuthorityStaff | null;
    role_label: string | null;
    gender_status: DegreeGeneralAuthorityGenderStatus | null;
    core_fields?: CoreAuthorityFields;
  };
}

/** The check the screen opens before exporting a call to SUNEDU: what blocks it, who misses data, earlier exports. */
export interface DegreeSuneduExportCheck {
  call: {id: number; name: string; resolution_number: string | null; resolution_date: string | null; status: {value: string | null; label: string | null}};
  totals: {records: number; ready: number; incomplete: number};
  incomplete: {record_id: number; full_name: string; document_number: string | null; missing: string[]}[];
  exports: {id: number; file_name: string; record_count: number; generated_at: string | null; generated_by: string | null; file_available: boolean}[];
  can_export: boolean;
  blocked_reasons: string[];
  excel_available: boolean;
  /** Only on the answer to a generation: the history row that was just created. */
  generated_export_id?: number;
}

@Injectable({providedIn: 'root'})
export class DegreesTitlesService {
  private readonly apiURL = `${environment.apiUrl}/degrees-titles`;

  /**
   * One id per browser tab: the API tells «you, in another tab» apart from this tab when it checks an edit lock. It lives in the tab's
   * sessionStorage, so reloading the page keeps it and the person is not locked out of what they had open.
   */
  readonly editTab = DegreesTitlesService.tabId();

  private static tabId(): string {
    const key = 'degrees-edit-tab';
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) return saved;
      const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(key, id);
      return id;
    } catch {
      return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }
  }

  constructor(private http: HttpClient) {}

  private get tabHeaders(): {headers: HttpHeaders} {
    return {headers: new HttpHeaders({'X-Edit-Tab': this.editTab})};
  }

  /** Takes or renews the edit lock (409 with `lock` says who has it). */
  acquireEditLock(type: DegreeEditLockType, id: number): Observable<ApiData<{message: string; expires_in: number}>> {
    return this.http.post<ApiData<{message: string; expires_in: number}>>(`${this.apiURL}/locks`, {type, id, tab: this.editTab});
  }

  releaseEditLock(type: DegreeEditLockType, id: number): Observable<ApiData<{message: string}>> {
    return this.http.delete<ApiData<{message: string}>>(`${this.apiURL}/locks`, {body: {type, id, tab: this.editTab}});
  }

  listCalls(filters: {
    search?: string;
    status?: string;
    page?: number;
    per_page?: number;
  }): Observable<DegreeCallListResponse> {
    let params = new HttpParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<DegreeCallListResponse>(`${this.apiURL}/calls`, {params});
  }

  createCall(payload: DegreeCallPayload): Observable<ApiData<DegreeCall>> {
    return this.http.post<ApiData<DegreeCall>>(`${this.apiURL}/calls`, payload);
  }

  updateCall(id: number, payload: DegreeCallPayload): Observable<ApiData<DegreeCall>> {
    return this.http.put<ApiData<DegreeCall>>(`${this.apiURL}/calls/${id}`, payload, this.tabHeaders);
  }

  openCall(id: number): Observable<ApiData<DegreeCall>> {
    return this.http.patch<ApiData<DegreeCall>>(`${this.apiURL}/calls/${id}/open`, {}, this.tabHeaders);
  }

  closeCall(id: number): Observable<ApiData<DegreeCall>> {
    return this.http.patch<ApiData<DegreeCall>>(`${this.apiURL}/calls/${id}/close`, {}, this.tabHeaders);
  }

  annulCall(id: number): Observable<ApiData<DegreeCall>> {
    return this.http.delete<ApiData<DegreeCall>>(`${this.apiURL}/calls/${id}`, this.tabHeaders);
  }

  getSuneduExportCheck(callId: number): Observable<ApiData<DegreeSuneduExportCheck>> {
    return this.http.get<ApiData<DegreeSuneduExportCheck>>(`${this.apiURL}/calls/${callId}/sunedu-export`);
  }

  /** Generates the SUNEDU Excel of the call (a new history row each time) and answers with the refreshed check. */
  generateSuneduExport(callId: number): Observable<ApiData<DegreeSuneduExportCheck>> {
    return this.http.post<ApiData<DegreeSuneduExportCheck>>(`${this.apiURL}/calls/${callId}/sunedu-export`, {});
  }

  downloadSuneduExport(callId: number, exportId: number): Observable<Blob> {
    return this.http.get(`${this.apiURL}/calls/${callId}/sunedu-export/${exportId}/download`, {responseType: 'blob'});
  }

  getRecordCatalogs(): Observable<{data: {
    degree_types: DegreeCatalogOption[];
    diploma_issue_types: DegreeCatalogOption[];
    degree_obtainment_modalities?: DegreeCatalogOption[];
    id_types: DegreeCatalogOption[];
    genders: DegreeCatalogOption[];
    campuses: DegreeCatalogOption[];
    academic_tree: DegreeAcademicFaculty[];
    all_calls: DegreeCatalogOption[];
    open_calls: DegreeCatalogOption[];
    sunedu_schema: {
      version: string;
      fields: string[];
      date_fields: string[];
      automatic_fields: string[];
    };
    mail_delivery: {test_mode: boolean; test_recipient: string | null};
    diploma_defaults: {
      university_name: string;
      institution_code: string;
      authorities: {name: string; role: string; short_role?: string}[];
    };
  }}> {
    return this.http.get<any>(`${this.apiURL}/record-catalogs`);
  }

  searchStudents(search: string): Observable<DegreeStudentSearchResponse> {
    return this.http.get<DegreeStudentSearchResponse>(`${this.apiURL}/students/search`, {
      params: new HttpParams().set('search', search),
    });
  }

  syncCoreCandidate(code: string): Observable<{data: {status: 'found' | 'core_not_found' | 'technical_error'; candidate: DegreeStudentCandidate | null}}> {
    return this.http.post<any>(`${this.apiURL}/students/sync-core-candidate`, {code});
  }

  resolveStudentIdentity(dni: string): Observable<DegreeIdentityResolutionResponse> {
    return this.http.post<DegreeIdentityResolutionResponse>(`${this.apiURL}/students/resolve-identity`, {
      document_type: 'dni',
      document_number: dni,
    });
  }

  checkManualAcademicCode(payload: Pick<DegreeManualAcademicProfilePayload, 'document_number' | 'core_person_id' | 'student_code'>): Observable<any> {
    return this.http.post(`${this.apiURL}/students/manual-academic/check-code`, payload);
  }

  createManualAcademicProfile(payload: DegreeManualAcademicProfilePayload): Observable<any> {
    return this.http.post(`${this.apiURL}/students/manual-academic`, payload);
  }

  checkStudentInstitutionalIdentity(id: number): Observable<ApiData<any>> {
    return this.http.get<ApiData<any>>(`${this.apiURL}/students/${id}/institutional-identity`);
  }

  confirmStudentOfficialCode(id: number, code: string, reason: string): Observable<ApiData<any>> {
    return this.http.patch<ApiData<any>>(`${this.apiURL}/students/${id}/official-code`, {code, reason});
  }

  createManualStudent(payload: Record<string, unknown>): Observable<ApiData<any>> {
    return this.http.post<ApiData<any>>(`${this.apiURL}/students/manual`, payload);
  }

  getRecordsSummary(callId: number): Observable<ApiData<DegreeRecordsSummary>> {
    return this.http.get<ApiData<DegreeRecordsSummary>>(`${this.apiURL}/records/summary`, {params: new HttpParams().set('call_id', String(callId))});
  }

  listRecords(filters: DegreeRecordListFilters): Observable<{
    data: DegreeRecord[];
    meta: {current_page: number; last_page: number; per_page: number; total: number};
  }> {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<any>(`${this.apiURL}/records`, {params});
  }

  createRecord(payload: DegreeRecordPayload): Observable<ApiData<{message: string; data: DegreeRecord}>> {
    return this.http.post<ApiData<{message: string; data: DegreeRecord}>>(`${this.apiURL}/records`, payload);
  }

  updateRecord(id: number, payload: DegreeRecordPayload): Observable<ApiData<{message: string; data: DegreeRecord}>> {
    return this.http.put<ApiData<{message: string; data: DegreeRecord}>>(`${this.apiURL}/records/${id}`, payload, this.tabHeaders);
  }

  annulRecord(id: number): Observable<ApiData<{message: string; data: DegreeRecord}>> {
    return this.http.delete<ApiData<{message: string; data: DegreeRecord}>>(`${this.apiURL}/records/${id}`, this.tabHeaders);
  }

  startBulkProcess(action: 'pdf' | 'ethnicity-email', recordIds: number[]): Observable<ApiData<DegreeBulkProcess>> {
    return this.http.post<ApiData<DegreeBulkProcess>>(`${this.apiURL}/records/bulk/${action}`, {record_ids: recordIds});
  }

  getBulkProcess(key: string): Observable<ApiData<DegreeBulkProcess>> {
    return this.http.get<ApiData<DegreeBulkProcess>>(`${this.apiURL}/records/bulk/status/${key}`);
  }

  downloadBulkPdf(key: string): Observable<Blob> {
    return this.http.get(`${this.apiURL}/records/bulk/download/${key}`, {responseType: 'blob'});
  }

  downloadDegreeRecordPdf(id: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiURL}/records/${id}/pdf`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  createEthnicityLink(id: number): Observable<ApiData<{url: string; expires_at: string}>> {
    return this.http.post<ApiData<any>>(`${this.apiURL}/records/${id}/ethnicity-link`, {});
  }

  getPublicEthnicityForm(token: string): Observable<{data: PublicEthnicityForm}> {
    return this.http.get<{data: PublicEthnicityForm}>(`${environment.apiUrl}/public/degrees-titles/ethnicity/${token}`);
  }

  submitPublicEthnicityForm(token: string, payload: Record<string, string | boolean | null>): Observable<ApiData<any>> {
    return this.http.post<ApiData<any>>(`${environment.apiUrl}/public/degrees-titles/ethnicity/${token}`, payload);
  }

  checkInstitutionalIdentity(id: number): Observable<ApiData<InstitutionalIdentityLookup>> {
    return this.http.get<ApiData<InstitutionalIdentityLookup>>(`${this.apiURL}/records/${id}/institutional-identity`);
  }

  confirmInstitutionalIdentity(id: number): Observable<ApiData<InstitutionalIdentityLookup>> {
    return this.http.post<ApiData<InstitutionalIdentityLookup>>(`${this.apiURL}/records/${id}/institutional-identity/confirm`, {});
  }

  sendEthnicityFormEmail(id: number): Observable<ApiData<{recipient: string; intended_recipient: string; test_mode: boolean; sent_at: string}>> {
    return this.http.post<ApiData<any>>(`${this.apiURL}/records/${id}/ethnicity-email`, {});
  }

  getGeneralData(): Observable<DegreeGeneralDataResponse> {
    return this.http.get<DegreeGeneralDataResponse>(`${this.apiURL}/general-data`);
  }

  searchStaffByDocument(number: string, roleKey: string): Observable<StaffSearchResponse> {
    return this.http.get<StaffSearchResponse>(`${this.apiURL}/general-data/staff`, {params: {number, role_key: roleKey}});
  }

  getGeneralAuthorityHistory(roleKey: string): Observable<{data: DegreeGeneralAuthority[]}> {
    return this.http.get<{data: DegreeGeneralAuthority[]}>(`${this.apiURL}/general-data/${roleKey}/history`);
  }

  getGeneralAuthorityAudits(roleKey: string, page = 1, perPage = 15): Observable<DegreeGeneralAuthorityAuditsResponse> {
    return this.http.get<DegreeGeneralAuthorityAuditsResponse>(`${this.apiURL}/general-data/${roleKey}/audits`, {
      params: {page, per_page: perPage},
    });
  }

  /** Compara la copia guardada con lo que CORE entrega hoy, sin modificar nada. */
  checkGeneralAuthority(roleKey: string): Observable<{data: CoreSnapshotCheck}> {
    return this.http.get<{data: CoreSnapshotCheck}>(`${this.apiURL}/general-data/${roleKey}/check`);
  }

  /** Actualiza la copia desde CORE (si nada cambió solo renueva la vigencia). */
  refreshGeneralAuthority(roleKey: string): Observable<{data: CoreSnapshotRefresh}> {
    return this.http.post<{data: CoreSnapshotRefresh}>(`${this.apiURL}/general-data/${roleKey}/refresh`, {});
  }

  /** Completa datos que no existen (ni en la designación ni en Core); exige motivo y se audita. */
  completeGeneralAuthorityData(roleKey: string, payload: DegreeGeneralAuthorityCompletePayload): Observable<{data: DegreeGeneralAuthority}> {
    return this.http.patch<{data: DegreeGeneralAuthority}>(`${this.apiURL}/general-data/${roleKey}`, payload);
  }

  designateGeneralAuthority(roleKey: string, payload: DegreeGeneralAuthorityDesignationPayload): Observable<{data: DegreeGeneralAuthority}> {
    return this.http.post<{data: DegreeGeneralAuthority}>(`${this.apiURL}/general-data/${roleKey}`, payload);
  }
}
