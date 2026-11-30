import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiData } from '../models/api/api-data.model';

export type DirectiveStatus = 'draft' | 'in_signature' | 'returned' | 'signed' | 'cancelled';
export type DirectiveFileKind = 'directive' | 'resolution' | 'signed';

/** Lo que Core autoriza a la persona con las directivas, y el nombre de cada oficina por la que puede pedirlas. */
export interface DirectiveAccess {
  can_request: boolean;
  request_units: string[];
  request_unit_names: Record<string, string>;
  /** La persona es administradora de Academical: elige entre todas las oficinas, no por un perfil de Core. */
  as_administrator?: boolean;
  can_sign: boolean;
  sign_units: string[];
}

export interface DirectiveFileInfo {
  name: string;
  size: number;
  pages: number | null;
}

/** Un tipo de documento (o un subtipo) con la clave del catálogo y el nombre que se ve. */
export interface DirectiveDocumentType {
  code: string;
  label: string;
}

/** Un tipo del catálogo con sus subtipos; solo «Documentos de gestión institucional» los tiene y entonces el subtipo es obligatorio. */
export interface DocumentTypeOption extends DirectiveDocumentType {
  subtypes: DirectiveDocumentType[];
}

export interface DirectiveSummary {
  id: number;
  title: string;
  document_type: DirectiveDocumentType;
  document_subtype: DirectiveDocumentType | null;
  origin: { code: string; name: string };
  is_quality: boolean;
  status: DirectiveStatus;
  status_label: string;
  version: number;
  created_by: { id: number; nick: string | null; name: string | null };
  created_at: string | null;
  updated_at: string | null;
  can_edit: boolean;
  files: { directive: DirectiveFileInfo; resolution: DirectiveFileInfo } | null;
  /** Cuántas oficinas firmaron y a cuál le toca; el API lo manda en los documentos enviados. */
  route_progress?: { signed: number; total: number; active_office: string | null } | null;
}

export interface DirectiveEvent {
  type: string;
  version: number | null;
  at: string | null;
  by: { id: number; nick: string | null; name: string | null; office: string | null } | null;
  data: Record<string, unknown>;
}

/** Cómo va una oficina de la ruta que ya se envió: firmó, le toca ahora, espera su turno o no firma. */
export type ProgressState = 'signed' | 'active' | 'waiting' | 'skipped' | 'rejected';

/** El rol de una oficina en la ruta: la de origen es la autora, las demás dan su visto bueno o aprueban. */
export type StepRole = 'author' | 'visto_bueno' | 'aprobacion';

export interface DirectiveProgressStep {
  key: string;
  label: string;
  person: string | null;
  title: string | null;
  condition?: string | null;
  /** Nulo en documentos enviados antes de que existieran los roles. */
  role?: StepRole | null;
  role_label?: string | null;
  state: ProgressState;
}

/** Lo que firma quien tiene el turno: su cargo, su rol y la condición con la que firma. */
export interface DirectiveMyStep {
  label: string;
  person: string | null;
  title: string | null;
  condition: string | null;
  position: number | null;
  role: StepRole | null;
  role_label: string | null;
  /** El DNI de quien firma, leído de Core: para decirle con qué certificado debe firmar. Nulo si Core no respondió. */
  document_number?: string | null;
}

/** Cómo firma el Firmador: con Firma Perú, con el simulador (solo desarrollo y staging) o dejando elegir en la ventana. */
export type DirectiveSigningMode = 'real' | 'choose' | 'simulated';

/** Quién consulta la directiva: la pide (origin), la rechazó, ya firmó o aún espera su turno; decide qué ve. */
export type DirectiveViewer = 'origin' | 'rejecter' | 'signed' | 'pending' | 'none';

/** Una versión de la directiva que quien consulta puede ver. */
export interface DirectiveVersionInfo {
  version: number;
  current: boolean;
  /** ¿Es la versión que firmaron todas las oficinas? Solo ella tiene documento firmado. */
  signed: boolean;
  created_at: string | null;
  directive: DirectiveFileInfo;
  resolution: DirectiveFileInfo;
}

/** Quién devolvió la directiva y cuándo; la persona y el motivo solo los ve quien tiene permiso. */
export interface DirectiveReturn {
  version: number;
  office: string | null;
  at: string | null;
  person: string | null;
  reason: string | null;
}

/** Quién anuló la directiva y cuándo; la persona y el motivo solo los ve quien tiene permiso. */
export interface DirectiveCancelled {
  version: number;
  office: string | null;
  at: string | null;
  person: string | null;
  reason: string | null;
}

/**
 * El documento firmado de una directiva completa. La clave y las firmas las ve quien consulta la directiva (la verificación pública es abierta);
 * el archivo, su huella y su tamaño solo quien puede leer los PDF de esa versión.
 */
export interface DirectiveSigned {
  version: number;
  code: string | null;
  signatures: number | null;
  verify_url: string | null;
  can_download: boolean;
  /** ¿Ya hay copia guardada en Academical? Si no, la descarga la pide al firmador en ese momento. */
  available: boolean;
  name: string | null;
  size: number | null;
  sha256: string | null;
}

export interface DirectiveDetail extends DirectiveSummary {
  sha256: { directive: string; resolution: string } | null;
  files_visible: boolean;
  versions: DirectiveVersionInfo[];
  returned: DirectiveReturn | null;
  viewer: DirectiveViewer;
  can_reject: boolean;
  can_resubmit: boolean;
  can_cancel: boolean;
  cancelled: DirectiveCancelled | null;
  signed: DirectiveSigned | null;
  events: DirectiveEvent[];
  /** La ruta enviada con el estado de cada oficina; vacía mientras es borrador. */
  progress: DirectiveProgressStep[];
  /** ¿Le toca firmar ahora a quien consulta? */
  can_sign: boolean;
  active_office: string | null;
  my_step?: DirectiveMyStep | null;
  /** Cómo firma hoy el Firmador, solo para quien tiene el turno: `real` (Firma Perú), `simulated` o `choose` (elige en la ventana). Ausente o null cuenta como `real`. */
  signing_mode?: DirectiveSigningMode | null;
  /** La hoja de firmas y el sellado; null o ausente si el servidor todavía no los configura. */
  seal?: DirectiveSeal | null;
}

/** Lo que el administrador decide sobre qué ve cada oficina de la ruta; aplica a todas las directivas. */
export interface DirectiveSettingsValues {
  pending_docs: 'yes' | 'no';
  signed_versions: 'own' | 'all';
  reason_visibility: 'origin' | 'route';
  notify_turn: 'yes' | 'no';
  notify_returned: 'yes' | 'no';
  notify_void: 'yes' | 'no';
  notify_completed: 'yes' | 'no';
  notify_cancelled: 'yes' | 'no';
  role_quality: 'visto_bueno' | 'aprobacion';
  role_legal: 'visto_bueno' | 'aprobacion';
  role_modernization: 'visto_bueno' | 'aprobacion';
  role_presidency: 'visto_bueno' | 'aprobacion';
}

export interface DirectiveSettingsChange {
  key: keyof DirectiveSettingsValues;
  old: string | null;
  new: string;
  by: string | null;
  at: string | null;
}

export type RouteOfficeRole = 'visto_bueno' | 'aprobacion';

/** Una oficina de la ruta de firmas, en el orden jerárquico de la hoja. Quién firma y de qué oficina depende lo dice Core. */
export interface DirectiveRouteOffice {
  key: string;
  unit: string;
  label: string;
  /** La oficina de la lista de la que depende según Core (un solo nivel); null si no depende de ninguna o Core no respondió. */
  parent: string | null;
  role: RouteOfficeRole;
  only_if_quality: boolean;
  /** La persona que Core tiene designada hoy; nunca su documento. */
  holder: { name: string; title: string | null; condition: string | null } | null;
}

/** Lo que se manda al guardar la lista: lo demás lo decide Core. */
export interface DirectiveRouteOfficeInput {
  unit: string;
  role: RouteOfficeRole;
  only_if_quality: boolean;
}

export interface DirectiveRouteOfficesChange {
  by: string | null;
  at: string | null;
  before: { unit: string; label: string }[];
  after: { unit: string; label: string }[];
}

/** Una oficina vigente de Core, para «Agregar oficina». */
export interface CoreUnit {
  code: string;
  acronym: string | null;
  name: string;
  unit_type: string | null;
  parent_code: string | null;
}

export interface DirectiveSettings {
  values: DirectiveSettingsValues;
  defaults: DirectiveSettingsValues;
  history: DirectiveSettingsChange[];
  offices?: DirectiveRouteOffice[];
  /** false cuando Core no respondió: la lista se ve sin personas y no se puede cambiar. */
  offices_core?: boolean;
  offices_max?: number;
  offices_history?: DirectiveRouteOfficesChange[];
}

/** Cómo se sella una página: sin sello, QR al costado o QR abajo (con o sin su línea). */
export type SealAction = 'none' | 'strip_left' | 'strip_right' | 'footer' | 'footer_plain';

/** Cómo se sellan las páginas que ninguna regla toma. */
export type SealLayout = 'footer' | 'strip' | 'none';

export type SheetPlace = 'end' | 'second' | 'custom' | 'replace';

/** Una regla del sello: qué páginas (`first`, `last:2`, `3`, `8-10`, `landscape`...) y cómo se sellan. La primera que coincide gana. */
export interface SealRule {
  pages: string;
  action: SealAction;
}

/** La hoja de firmas y las reglas del sello de un documento, como se envían al Firmador. */
export interface SealValues {
  layout: SealLayout;
  rules: SealRule[];
  /** Qué se puede quitar del texto del QR si no cabe en una página. */
  content_min: 'full' | 'compact' | 'minimal';
  page_text: boolean;
  sheet: boolean;
  sheet_pos: SheetPlace;
  sheet_page: number;
  sheet_title: string;
  sheet_numbering: 'position' | 'signing';
}

/** Lo que un documento puede ajustar para sí; lo demás sigue siendo lo de su tipo. */
export type SealAdjustment = Pick<SealValues, 'layout' | 'rules' | 'sheet' | 'sheet_pos' | 'sheet_page'>;

export interface SealChange {
  scope: string;
  scope_label: string;
  by: string | null;
  at: string | null;
  before: SealValues | null;
  after: SealValues | null;
}

/** La configuración que ve el administrador: los valores generales y cada tipo de documento, con los suyos o los generales. */
export interface SealSettings {
  /** false mientras la base de datos no tiene las tablas: no se puede guardar. */
  stored: boolean;
  general: SealValues;
  defaults: SealValues;
  types: { code: string; label: string; own: boolean; values: SealValues }[];
  max_rules: number;
  history: SealChange[];
}

/** Lo que usaría un documento nuevo de un tipo. */
export interface SealTypeValues {
  stored: boolean;
  type: string;
  own: boolean;
  values: SealValues;
  max_rules: number;
}

export interface DirectiveSeal {
  /** ¿Este documento tiene un ajuste propio? */
  adjusted: boolean;
  /** Lo que se enviaría hoy: lo de su tipo y su ajuste. */
  values: SealValues;
  /** Lo que se envió con la versión actual; null en un borrador. */
  sent: SealValues | null;
  /** En un borrador, la página del PDF que la hoja de firmas quitaría. */
  replaces_page: number | null;
  /** ¿Ya se confirmó esa página (o no se quita ninguna)? */
  confirmed: boolean;
}

/** Una directiva que espera la firma de la persona, con el lugar que ocupa su oficina en la ruta. */
export interface PendingDirective extends DirectiveSummary {
  step: { label: string; position: number; total: number; title?: string | null; role?: StepRole | null; role_label?: string | null };
  /** Cada oficina de la ruta con su estado, para dibujar el avance en la tarjeta. */
  progress?: DirectiveProgressStep[];
}

/** Lo que la página necesita para llamar al firmador local de Firma Perú; el servidor abre la sesión en el firmador. */
export interface SigningSession {
  session_id: string;
  expires_at: string | null;
  stamp_reason: string | null;
  office: string;
  document: string;
  firmaperu: { script_url: string; port: number; param: string };
}

/** Una fila de la hoja de firmas que entrega el firmador: la oficina, el rol y, si ya firmó, quién y cuándo. */
export interface SignatureSheetRow {
  ordinal: number;
  signer_id: string;
  office: string;
  role: string;
  status: string;
  holder_name: string | null;
  title: string | null;
  reason: string | null;
  signed_at: string | null;
}

/** Lo necesario para dibujar la hoja de firmas; la entrega el firmador (texto legal, dirección y clave, plantilla y filas). Es una vista referencial, no el documento. */
export interface SignatureSheetData {
  referential: boolean;
  test: boolean;
  page_mm: { width: number; height: number };
  document: { id: string; name: string };
  verification: { site: string; url: string; code: string };
  legal_text: string;
  institution: string;
  title: string;
  template_svg: string;
  layout: { first_row_top_mm: number; row_pitch_mm: number; rows_per_sheet: number; stamp_width_mm: number; stamp_height_mm: number };
  sheets: { number: number; rows: SignatureSheetRow[] }[];
}

/** La hoja y el firmante al que le toca a quien mira (nulo si no le toca). */
export interface SignatureSheetResponse {
  sheet: SignatureSheetData;
  mine: string | null;
}

/** Cómo terminó la sesión, visto desde la página: el firmador no lo puede ver por sí mismo, así que se le avisa. */
export type SessionEventType = 'started' | 'ok_reported' | 'cancelled' | 'timeout' | 'error';

/** The signing session the person already has open (in this or another tab or device): the signer allows only one per person. */
export interface OpenSigningSession {
  session_id: string;
  directive_id: number;
  document: string | null;
  office: string | null;
  expires_at: string | null;
  opened_at: string | null;
}

/** La persona que Core tiene designada hoy en una oficina, con el cargo ya escrito y su resolución. */
export interface RouteHolder {
  person_id: number;
  full_name: string;
  document_type: string | null;
  document_number: string | null;
  position: string | null;
  condition: 'titular' | 'encargado' | 'suplente' | null;
  title: string | null;
  starts_at: string | null;
  expires_at: string | null;
  note: string | null;
}

export interface RouteStep {
  key: string;
  label: string;
  unit: string;
  skipped: boolean;
  holder: RouteHolder | null;
  next: RouteHolder | null;
}

export interface DirectiveRoute {
  steps: RouteStep[];
  can_send: boolean;
  issues: { step: string; unit: string; reason: string }[];
}

/** Las directivas con firma digital: pedirlas, corregir el borrador y ver quién firma en cada oficina. Quién puede lo decide Core. */
@Injectable({ providedIn: 'root' })
export class DirectivesService {
  private readonly apiURL = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /** Los tipos de documento y sus subtipos, para el formulario. */
  types(): Observable<ApiData<DocumentTypeOption[]>> {
    return this.http.get<ApiData<DocumentTypeOption[]>>(`${this.apiURL}/directives/types`);
  }

  access(): Observable<ApiData<DirectiveAccess>> {
    return this.http.get<ApiData<DirectiveAccess>>(`${this.apiURL}/directives/access`);
  }

  list(status?: DirectiveStatus | null): Observable<ApiData<DirectiveSummary[]>> {
    const params = status ? new HttpParams().set('status', status) : undefined;

    return this.http.get<ApiData<DirectiveSummary[]>>(`${this.apiURL}/directives`, { params });
  }

  detail(id: number): Observable<ApiData<DirectiveDetail>> {
    return this.http.get<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}`);
  }

  create(body: FormData): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives`, body);
  }

  update(id: number, body: FormData): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}`, body);
  }

  /**
   * Envía el borrador al firmador con la ruta que Core tiene hoy; el servidor explica qué falta si no se puede. `confirmedPage` es la página que quien
   * envía confirma que la hoja de firmas puede reemplazar.
   */
  send(id: number, confirmedPage?: number | null): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}/send`, confirmedPage ? { confirm_sheet_page: confirmedPage } : {});
  }

  /** La hoja de firmas y el sellado: los valores generales y los de cada tipo (solo el administrador). */
  sealSettings(): Observable<ApiData<SealSettings>> {
    return this.http.get<ApiData<SealSettings>>(`${this.apiURL}/directives/settings/seal`);
  }

  /** Guarda los valores completos de un ámbito: `general` o un tipo de documento. */
  saveSeal(scope: string, values: SealValues): Observable<ApiData<SealSettings>> {
    return this.http.put<ApiData<SealSettings>>(`${this.apiURL}/directives/settings/seal/${encodeURIComponent(scope)}`, { values });
  }

  /** El tipo vuelve a usar los valores generales. */
  removeSeal(type: string): Observable<ApiData<SealSettings>> {
    return this.http.delete<ApiData<SealSettings>>(`${this.apiURL}/directives/settings/seal/${encodeURIComponent(type)}`);
  }

  /** Lo que usaría un documento nuevo de ese tipo. */
  sealForType(type: string): Observable<ApiData<SealTypeValues>> {
    return this.http.get<ApiData<SealTypeValues>>(`${this.apiURL}/directives/seal`, { params: new HttpParams().set('type', type) });
  }

  /** Las directivas ya enviadas en cuya ruta de firmas está la persona, para seguirlas aunque no las pida. */
  participating(): Observable<ApiData<DirectiveSummary[]>> {
    return this.http.get<ApiData<DirectiveSummary[]>>(`${this.apiURL}/directives/participating`);
  }

  /** Quien tiene el turno rechaza la directiva con su motivo: vuelve a la oficina de origen. */
  reject(id: number, reason: string): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}/reject`, { reason });
  }

  /** La oficina de origen anula una directiva en firma o devuelta, con el motivo: se cancela en el firmador y se avisa a la ruta. */
  cancel(id: number, reason: string): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}/cancel`, { reason });
  }

  /** La oficina de origen reenvía una directiva devuelta con la directiva corregida; la resolución se conserva si no se sube otra. */
  resubmit(id: number, body: FormData): Observable<ApiData<DirectiveDetail>> {
    return this.http.post<ApiData<DirectiveDetail>>(`${this.apiURL}/directives/${id}/resubmit`, body);
  }

  settings(): Observable<ApiData<DirectiveSettings>> {
    return this.http.get<ApiData<DirectiveSettings>>(`${this.apiURL}/directives/settings`);
  }

  /** Guarda las reglas y, si se manda, la lista entera de oficinas de la ruta (todo o nada). */
  updateSettings(values: Partial<DirectiveSettingsValues> & { offices?: DirectiveRouteOfficeInput[] }): Observable<ApiData<DirectiveSettings>> {
    return this.http.patch<ApiData<DirectiveSettings>>(`${this.apiURL}/directives/settings`, values);
  }

  /** Las oficinas vigentes de Core, con de cuál depende cada una (solo el administrador). */
  units(): Observable<ApiData<{ units: CoreUnit[]; max: number }>> {
    return this.http.get<ApiData<{ units: CoreUnit[]; max: number }>>(`${this.apiURL}/directives/settings/units`);
  }

  /** Lo que le toca firmar hoy a la persona; viene de la ruta que se envió, no del rol. */
  pending(): Observable<ApiData<PendingDirective[]>> {
    return this.http.get<ApiData<PendingDirective[]>>(`${this.apiURL}/directives/signing/pending`);
  }

  /** Abre la sesión de firma en el firmador (desde el servidor) y devuelve lo que Firma Perú necesita. */
  openSigningSession(id: number): Observable<ApiData<SigningSession>> {
    return this.http.post<ApiData<SigningSession>>(`${this.apiURL}/directives/${id}/signing-sessions`, {});
  }

  /** La hoja de firmas dibujada con los datos del firmador, para mostrarla antes de confirmar la firma. */
  signatureSheet(id: number): Observable<ApiData<SignatureSheetResponse>> {
    return this.http.get<ApiData<SignatureSheetResponse>>(`${this.apiURL}/directives/${id}/signature-sheet`);
  }

  /** Avisa cómo terminó la sesión; cancelar, tiempo agotado y error son obligatorios. `seq` crece en cada aviso de la sesión. */
  reportSigningEvent(id: number, sessionId: string, seq: number, type: SessionEventType, detail?: string): Observable<ApiData<unknown>> {
    return this.http.post<ApiData<unknown>>(`${this.apiURL}/directives/${id}/signing-sessions/${encodeURIComponent(sessionId)}/events`, { seq, type, ...(detail ? { detail } : {}) });
  }

  /**
   * The same notice when the tab is closing or reloading: a normal request is dropped when the page goes away, `keepalive` lets it finish.
   * It carries the session cookie like any other call (the API has no CSRF on `api/*`).
   */
  reportSigningEventOnExit(id: number, sessionId: string, seq: number, type: SessionEventType, detail?: string): void {
    if (typeof fetch !== 'function') return;
    fetch(`${this.apiURL}/directives/${id}/signing-sessions/${encodeURIComponent(sessionId)}/events`, {
      method: 'POST',
      keepalive: true,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ seq, type, ...(detail ? { detail } : {}) }),
    }).catch(() => undefined);
  }

  /** The signing session the person has open, or null. */
  openSigningSessionOfMine(): Observable<ApiData<OpenSigningSession | null>> {
    return this.http.get<ApiData<OpenSigningSession | null>>(`${this.apiURL}/directives/signing/open-session`);
  }

  /** Cancels the signing session the person has open, so they can open another one. */
  cancelOpenSigningSession(): Observable<ApiData<unknown>> {
    return this.http.post<ApiData<unknown>>(`${this.apiURL}/directives/signing/open-session/cancel`, {});
  }

  remove(id: number): Observable<ApiData<unknown>> {
    return this.http.delete<ApiData<unknown>>(`${this.apiURL}/directives/${id}`);
  }

  /** Quién firma en cada oficina de la ruta, según Core; sin nadie en una oficina la ruta no se puede enviar. */
  route(origin: string, quality: boolean): Observable<ApiData<DirectiveRoute>> {
    const params = new HttpParams().set('origin', origin).set('quality', quality ? 1 : 0);

    return this.http.get<ApiData<DirectiveRoute>>(`${this.apiURL}/directives/route`, { params });
  }

  file(id: number, kind: DirectiveFileKind, version?: number): Observable<Blob> {
    const params = version ? new HttpParams().set('version', version) : undefined;

    return this.http.get(`${this.apiURL}/directives/${id}/files/${kind}`, { params, responseType: 'blob' });
  }
}
