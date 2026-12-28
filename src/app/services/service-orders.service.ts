import { Injectable } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiData } from '../models/api/api-data.model';

export type DeliverableStatus = 'locked' | 'pending_letter' | 'pending_conformity' | 'finished';
export type DocumentKind = 'letter' | 'conformity';
export type DocumentFormat = 'docx' | 'pdf';

/** La etiqueta de la cuenta de Core en la lista: `pending` = Core todavía no tiene la orden; `unknown` = Core no responde. */
export type OrderAccountTag = 'none' | 'active' | 'renewal' | 'ended' | 'not_admitted' | 'cancelled' | 'pending' | 'unknown';

/** El estado de la cuenta de Core de una orden: los de Core, más `pending` (no enviada) y `unavailable` (Core no responde). */
export type OrderAccountState = 'none' | 'renewal' | 'active' | 'grace' | 'ended' | 'renewed' | 'not_admitted' | 'cancelled' | 'pending' | 'unavailable';

/** La cuenta de un puesto («Administrativo OGC 01»): nunca lleva el usuario ni datos de una persona. */
export interface OrderCoreAccount {
  state: OrderAccountState;
  sent_at: string | null;
  grace_days: number | null;
  account: {
    label: string;
    status: string;
    ends_on: string | null;
    grace_ends_on: string | null;
    days_left: number | null;
    suspended_at: string | null;
    delivered_to: string | null;
    order_label: string | null;
  } | null;
}

export interface ServiceOrderSummary {
  ruc: string;
  office_code: string | null;
  cancelled: boolean;
  account_tag: OrderAccountTag;
  account_label: string | null;
  id: number;
  order_number: number;
  year: number;
  denomination: string;
  contractor_name: string;
  office_acronym: string | null;
  deliverables_count: number;
  finished_count: number;
}

/** Un entregable con lo que ya se emitió y lo que el sistema sugiere para el siguiente paso. */
/** Quién firmó digitalmente un documento; `holder_matches` es null cuando no había un titular esperado. */
export interface DocumentSigner {
  name: string;
  certificate_kind: string;
  holder_matches: boolean | null;
  reason: string;
  signed_at: string;
}

/** Una firma anulada para corregir el documento: queda en el historial con su motivo. */
export interface DocumentVoid {
  id: number;
  signers: DocumentSigner[];
  reason: string;
  detail: string;
  voided_by: string | null;
  voided_at: string | null;
}

export type VoidReason = 'typing' | 'missing' | 'other';

export interface DocumentSignature {
  signed: boolean;
  signers: DocumentSigner[];
}

export interface SignatureStatus extends DocumentSignature {
  last_error: string | null;
}

export interface SigningConfig {
  configured: boolean;
  reasons: string[];
  script_url: string;
  port: number;
}

/** Redacción del plazo en la conformidad: `at` = «A los N días», `until` = «Hasta los N días». */
export type DeadlineMode = 'at' | 'until';

export const DEADLINE_LABELS: Record<DeadlineMode, string> = { until: 'Hasta los', at: 'A los' };

const ORDINALS = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo', 'Duodécimo'];

/** «Primer», «Segundo»…; cuando la orden tiene un solo entregable se le llama «Único». */
export function deliverableOrdinal(position: number, total: number): string {
  return total === 1 ? 'Único' : ORDINALS[position - 1] ?? `${position}.º`;
}

/** Documento que la carta dice adjuntar: fijo (`key`) o propio de esa carta (`custom`). */
export interface LetterAttachment {
  key: string | null;
  label: string;
  included: boolean;
  custom: boolean;
}

export interface ServiceOrderDeliverable {
  id: number;
  position: number;
  status: DeliverableStatus;
  activity: string | null;
  due_date: string;
  deadline_mode: DeadlineMode;
  working_date: string;
  non_working_reason: string | null;
  suggested_letter_date: string;
  suggested_observation: string;
  letter_number: number | null;
  letter_year: number | null;
  letter_date: string | null;
  report_number: number | null;
  report_year: number | null;
  report_date: string | null;
  conformity_date: string | null;
  record_number: string | null;
  record_year: number | null;
  penalty: string;
  delay_days: string;
  observation: string | null;
  letter_signed: boolean;
  letter_attachments: LetterAttachment[];
  letter_signature: DocumentSignature;
  conformity_signature: DocumentSignature;
  letter_history: DocumentVoid[];
  conformity_history: DocumentVoid[];
  /** Autoridades guardadas al emitir cada documento; null en los emitidos antes de leerlas de Core. */
  letter_authorities: Record<string, string> | null;
  conformity_authorities: Record<string, string> | null;
}

export interface ServiceOrder {
  id: number;
  ruc: string;
  contractor_name: string;
  contractor_document: string | null;
  order_number: number;
  year: number;
  notified_at: string;
  amount_per_deliverable: string;
  deliverables_count: number;
  denomination: string;
  office_code: string | null;
  office_acronym: string | null;
  office_name: string | null;
  /** Sigla de las cartas del contratista («YAPL-SI») y el número que tomaría su próxima carta. */
  letter_suffix: string;
  next_letter_number: number;
  /** Último vencimiento de sus entregables. */
  ends_on: string | null;
  /** Se puede anular: no está anulada y le queda algún entregable sin conformidad. */
  can_cancel: boolean;
  cancelled: { at: string; reason: string | null; by: string | null } | null;
  deliverables: ServiceOrderDeliverable[];
}

/** Oficina de Core que puede dar una conformidad, con el sufijo que llevaría su informe. */
export interface ServiceOrderOffice {
  code: string;
  acronym: string | null;
  name: string;
  report_suffix: string;
}

export interface ServiceOrderOffices {
  is_admin: boolean;
  /** La oficina fija de quien no es administrador. */
  office_code: string | null;
  offices: ServiceOrderOffice[];
}

/** Una autoridad tal como Core la tiene hoy; `condition` distingue al titular del encargado. */
export interface ServiceOrderAuthority {
  name: string;
  title: string;
  condition: string | null;
  expires_at: string | null;
  note: string | null;
}

/** Lo que Core dice hoy de una oficina; `stale` avisa que Core no respondió y es la última lectura. */
export interface ServiceOrderAuthorities {
  office: { code: string; acronym: string | null; name: string };
  report_suffix: string;
  head: ServiceOrderAuthority | null;
  administration: ServiceOrderAuthority | null;
  president: ServiceOrderAuthority | null;
  read_at: string;
  stale: boolean;
}

/** Iniciales del contratista para la sigla de sus cartas: «Yamil Alberto Peña Loayza» → «YAPL». */
export function contractorInitials(name: string): string {
  return name.replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).filter(Boolean).map(word => word.charAt(0).toUpperCase()).join('').slice(0, 8);
}

export interface ServiceOrderCreate {
  ruc: string;
  contractor_name: string;
  order_number: number;
  notified_at: string;
  amount_per_deliverable: number;
  deliverables_count: number;
  denomination: string;
  office_code: string | null;
  letter_acronym: string;
  letter_acronym_second: string | null;
  deliverables: { due_date: string; deadline_mode: DeadlineMode; activity: string | null }[];
}

export interface Taxpayer {
  ruc: string;
  business_name: string;
  status: string | null;
  condition: string | null;
  document_number: string | null;
  /** Qué hará Core con la orden: `ok` podrá tener cuenta, `company` no es RUC 10, `inactive` de baja o no habido. Ninguno impide guardar. */
  account_notice: 'ok' | 'company' | 'inactive';
}

export interface LetterBody {
  letter_date: string | null;
  letter_number: number | null;
  activity: string | null;
  include_signature: boolean;
}

export type LetterUpdate = { letter_date: string | null; letter_number: number; activity: string | null };

export interface ConformityBody {
  conformity_date: string | null;
  report_date: string | null;
  report_number: number | null;
  record_number: string;
  record_year: number | null;
  penalty: string | null;
  delay_days: string | null;
  observation: string | null;
}

export interface ServiceOrdersConfig {
  settings: Record<string, string>;
  year: number;
  /** Presidencia y Administración según Core; null si no se pudieron leer. */
  authorities: Pick<ServiceOrderAuthorities, 'president' | 'administration' | 'read_at' | 'stale'> | null;
  /** Numeración de las cartas, una por sigla de contratista. */
  letter_sequences: { suffix: string; kind: string; next_number: number }[];
  next_report_number: number;
  has_signature: boolean;
  has_fingerprint: boolean;
  signing: SigningConfig;
}

export type SignatureKind = 'signature' | 'fingerprint';

export interface ConfigUpdate {
  settings?: Record<string, string>;
  sequences?: { kind: string; year: number; last_number: number }[];
}

/** Fecha local como AAAA-MM-DD, sin pasar por UTC (que corre el día en la noche de Perú). */
export function toIsoDate(date: Date | null): string | null {
  if (!date) {
    return null;
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromIsoDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** La fecha que cae `days` días calendario después de `from` (a los 30 días de la notificación = fin del primer entregable). */
export function addDays(from: Date, days: number): Date {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
}

/** Días calendario entre dos fechas locales. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);
}

@Injectable({ providedIn: 'root' })
export class ServiceOrdersService {
  private readonly apiURL = environment.apiUrl;

  constructor(private http: HttpClient) {}

  list(): Observable<ApiData<ServiceOrderSummary[]>> {
    return this.http.get<ApiData<ServiceOrderSummary[]>>(`${this.apiURL}/service-orders`);
  }

  show(id: number): Observable<ApiData<ServiceOrder>> {
    return this.http.get<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/${id}`);
  }

  /** Anula la orden: queda en la lista, conserva lo emitido y Core da de baja su cuenta ese día. */
  cancel(id: number, reason: string): Observable<ApiData<ServiceOrder>> {
    return this.http.post<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/${id}/cancel`, { reason });
  }

  /** La cuenta de Core que responde a la orden; `fresh` vuelve a preguntar a Core. */
  coreAccount(id: number, fresh = false): Observable<ApiData<OrderCoreAccount>> {
    return this.http.get<ApiData<OrderCoreAccount>>(`${this.apiURL}/service-orders/${id}/core-account${fresh ? '?fresh=1' : ''}`);
  }

  /** «Enviar ahora»: publica las órdenes a Core cuando no respondió al guardar. */
  sendToCore(id: number): Observable<ApiData<OrderCoreAccount>> {
    return this.http.post<ApiData<OrderCoreAccount>>(`${this.apiURL}/service-orders/${id}/core-account/send`, {});
  }

  taxpayer(ruc: string): Observable<ApiData<Taxpayer>> {
    return this.http.get<ApiData<Taxpayer>>(`${this.apiURL}/service-orders/taxpayer/${ruc}`);
  }

  /** Oficinas entre las que se elige al crear la orden (una sola para quien no es administrador). */
  offices(): Observable<ApiData<ServiceOrderOffices>> {
    return this.http.get<ApiData<ServiceOrderOffices>>(`${this.apiURL}/service-orders/offices`);
  }

  authorities(officeCode: string): Observable<ApiData<ServiceOrderAuthorities>> {
    return this.http.get<ApiData<ServiceOrderAuthorities>>(`${this.apiURL}/service-orders/authorities/${encodeURIComponent(officeCode)}`);
  }

  /** Vuelve a leer de Core las autoridades de un documento emitido y sin firma digital. */
  refreshAuthorities(deliverableId: number, kind: DocumentKind): Observable<ApiData<ServiceOrder>> {
    return this.http.post<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/authorities`, {});
  }

  create(body: ServiceOrderCreate): Observable<ApiData<ServiceOrder>> {
    return this.http.post<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders`, body);
  }

  issueLetter(deliverableId: number, body: LetterBody): Observable<ApiData<ServiceOrder>> {
    return this.http.post<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/letter`, body);
  }

  issueConformity(deliverableId: number, body: ConformityBody): Observable<ApiData<ServiceOrder>> {
    return this.http.post<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/conformity`, body);
  }

  download(deliverableId: number, kind: DocumentKind, format: DocumentFormat): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/${format}`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  config(): Observable<ApiData<ServiceOrdersConfig>> {
    return this.http.get<ApiData<ServiceOrdersConfig>>(`${this.apiURL}/service-orders/config`);
  }

  updateConfig(body: ConfigUpdate): Observable<ApiData<ServiceOrdersConfig>> {
    return this.http.patch<ApiData<ServiceOrdersConfig>>(`${this.apiURL}/service-orders/config`, body);
  }

  signatureImage(kind: SignatureKind): Observable<Blob> {
    return this.http.get(`${this.apiURL}/service-orders/config/signature-images/${kind}`, { responseType: 'blob' });
  }

  uploadSignatureImage(kind: SignatureKind, file: File): Observable<ApiData<ServiceOrdersConfig>> {
    const body = new FormData();
    body.append('image', file);
    return this.http.post<ApiData<ServiceOrdersConfig>>(`${this.apiURL}/service-orders/config/signature-images/${kind}`, body);
  }

  deleteSignatureImage(kind: SignatureKind): Observable<ApiData<ServiceOrdersConfig>> {
    return this.http.delete<ApiData<ServiceOrdersConfig>>(`${this.apiURL}/service-orders/config/signature-images/${kind}`);
  }

  prepareSignature(deliverableId: number, kind: DocumentKind, reason: string): Observable<ApiData<{ param: string; port: number }>> {
    return this.http.post<ApiData<{ param: string; port: number }>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/signature/prepare`, { reason });
  }

  signatureStatus(deliverableId: number, kind: DocumentKind): Observable<ApiData<SignatureStatus>> {
    return this.http.get<ApiData<SignatureStatus>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/signature`);
  }

  /** Guarda qué adjuntos lista la carta; los fijos van por `key` y los propios por `label`. */
  updateLetterAttachments(deliverableId: number, attachments: { key: string | null; label: string | null; included: boolean }[]): Observable<ApiData<ServiceOrder>> {
    return this.http.patch<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/letter/attachments`, { attachments });
  }

  updateLetter(deliverableId: number, body: LetterUpdate): Observable<ApiData<ServiceOrder>> {
    return this.http.patch<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/letter`, body);
  }

  updateConformity(deliverableId: number, body: ConformityBody & { report_number: number }): Observable<ApiData<ServiceOrder>> {
    return this.http.patch<ApiData<ServiceOrder>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/conformity`, body);
  }

  voidSignature(deliverableId: number, kind: DocumentKind, body: { reason_type: VoidReason; detail: string }): Observable<ApiData<{ voided: boolean }>> {
    return this.http.post<ApiData<{ voided: boolean }>>(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/signature/void`, body);
  }

  downloadVoid(deliverableId: number, kind: DocumentKind, voidId: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiURL}/service-orders/deliverables/${deliverableId}/${kind}/voids/${voidId}`, { observe: 'response', responseType: 'blob' });
  }
}

/** El dígito verificador del RUC (pesos 5,4,3,2,7,6,5,4,3,2; 11 menos el resto de dividir entre 11; 10 es 0 y 11 es 1). */
export function isValidRuc(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) {
    return false;
  }
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((total, weight, index) => total + Number(ruc[index]) * weight, 0);
  const digit = 11 - (sum % 11);
  return (digit === 10 ? 0 : digit === 11 ? 1 : digit) === Number(ruc[10]);
}

/** Cómo se muestra la etiqueta de la cuenta en la lista de órdenes. */
export const ORDER_ACCOUNT_TAGS: Record<Exclude<OrderAccountTag, 'unknown'>, { label: string; severity: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' }> = {
  none: { label: 'Sin cuenta', severity: 'secondary' },
  active: { label: 'Cuenta vigente', severity: 'success' },
  renewal: { label: 'Cuenta por renovar', severity: 'warn' },
  ended: { label: 'Cuenta terminada', severity: 'contrast' },
  not_admitted: { label: 'No admite cuenta', severity: 'secondary' },
  cancelled: { label: 'Anulada', severity: 'danger' },
  pending: { label: 'Pendiente de enviar', severity: 'warn' },
};
