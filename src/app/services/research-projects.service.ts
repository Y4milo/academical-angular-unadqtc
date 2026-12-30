import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiData } from '../models/api/api-data.model';

export type InscriptionStatus = 'draft' | 'in_signature' | 'returned' | 'pending_attachment' | 'signed';
export type HeadshipKey = 'arte' | 'educacion';

/** A student as Core has them, with the headship and the professional title that follow from the career. */
export interface ResearchStudent {
  code: string;
  document_number: string | null;
  name: string;
  gender: 'M' | 'F' | null;
  faculty: string | null;
  career: string | null;
  career_code: string | null;
  specialization: string | null;
  campus: string | null;
  active: boolean;
  headship: HeadshipKey | null;
  professional_title: string | null;
  /** The inscriptions this student already has, when the server looked for them: a warning, never a refusal. */
  inscriptions?: StudentInscription[];
}

/** Another inscription of a student: where it started and how far it got. */
export interface StudentInscription {
  id: number;
  status: InscriptionStatus;
  /** «expediente 6350-2026», or the title of the internal document. */
  origin: string;
  /** «062-2026» once it has a number. */
  document: string | null;
  headship_label: string | null;
}

/** An internal document of the SGD (one without an expediente number) that a headship received. */
export interface InternalDocument {
  /** The row of the document the headship received: how the SGD knows it. */
  id: number;
  /** «I-265973», as the SGD lists it. */
  registry: string;
  /** «INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA». */
  title: string;
  type: string | null;
  number: number | null;
  year: number | null;
  sender: { name: string; kind: 'office' | 'person' | null };
}

/** What an inscription starts from in the SGD: an expediente, or an internal document by one of its rows. */
export type SgdOrigin = { year: number; number: number } | { document: number };

/** A member of staff found by names, last names or document number. */
export interface ResearchStaffOption {
  document_number: string;
  name: string;
  profile_type?: string | null;
  position?: string | null;
  office?: string | null;
  prefix?: string | null;
}

export interface ResearchReport extends ResearchStaffOption {
  number: string | null;
  acronym: string | null;
}

/** An office a report may carry: the teacher's own, one they head, or any other of the institution. */
export interface AcronymOffice {
  code: string;
  name: string;
  /** The whole acronym Core gives it: «UNADQTC/PCO-VPA-DFA». */
  acronym: string;
  kind: 'own' | 'head' | 'other';
}

/** What the acronym of a teacher's report is made of. Without initials the person writes it. */
export interface ReportAcronym {
  institution: string;
  initials: string | null;
  offices: AcronymOffice[];
  other_offices: AcronymOffice[];
}

export interface ExpedienteFile {
  name: string;
  pages: number | null;
  main: boolean;
}

/** A file of the expediente as the SGD keeps it: it entered with it or an office added it on the way. */
export interface ExpedienteDocument {
  id: number;
  name: string;
  pages: number | null;
  extension: string;
  date: string | null;
  added_by: ExpedienteHolder;
}

export interface Expediente {
  /** Null, like the number, when it is an internal document. */
  year: number | null;
  number: number | null;
  internal?: InternalDocument | null;
  date: string | null;
  subject: string | null;
  document_type: string | null;
  applicant: { name: string | null; document_number: string | null };
  files: ExpedienteFile[];
  project_file: { name: string; pages: number | null } | null;
  /** Every file, the newest first. Empty while the SGD does not list them. */
  documents: ExpedienteDocument[];
}

/** Who holds the expediente: an office, or the person the headship assigned it to. */
export interface ExpedienteHolder {
  name: string;
  kind: 'office' | 'person';
}

export interface ExpedienteStep extends ExpedienteHolder {
  received: boolean;
  /** When it was received or, still waiting, when it was sent. */
  date: string | null;
}

/** Whether the headship, or the person it assigned it to, received the expediente in the SGD. */
export interface ExpedienteReception {
  state: 'received' | 'pending' | 'elsewhere' | 'not_arrived';
  route: ExpedienteStep[];
  /** Who gets the signed document. */
  destination: ExpedienteHolder;
  /** Why it goes there or, not received, what is missing to register it. */
  message: string;
}

export interface ResearchInscription {
  id: number;
  status: InscriptionStatus;
  expediente: { year: number | null; number: number | null; date: string | null; internal?: InternalDocument | null };
  /** What its students already have besides this one. Only where one inscription is read. */
  other_inscriptions?: (StudentInscription & { student: string })[];
  headship: HeadshipKey | null;
  headship_label: string | null;
  student: ResearchStudent | null;
  professional_title: string | null;
  /** The other students of the same project, each with their title. */
  co_students?: ResearchStudent[];
  project_title: string | null;
  project_file: string | null;
  project_pages: number | null;
  report: ResearchReport | null;
  advisers: ResearchStaffOption[];
  missing: string[];
  return_reason: string | null;
  /** The last signed document withdrawn to be corrected. The inscription keeps its numbers. */
  correction?: { reason: string; by: string | null; at: string; signed_at: string | null } | null;
  document: { number: number; year: number; code: string } | null;
  numeral: number | null;
  folio: number | null;
  signed_by: { name?: string; title?: string; verification_code?: string | null } | null;
  /** Who got the signed document in the SGD. */
  destination?: ExpedienteHolder | null;
  /** The report the SGD made with the signed document annexed; null when it joined the expediente. */
  sgd_report?: { office: string; state: 'por_firmar' | 'firmado' | 'anulado'; drafted_by?: string | null } | null;
  signing_prepared: boolean;
  sent_at: string | null;
  signed_at: string | null;
  updated_at: string | null;
}

export interface ExpedienteLookup {
  expediente: Expediente;
  /** Null while the SGD does not say it: then nothing is held back. */
  reception: ExpedienteReception | null;
  /** The SGD makes the report of the headship and annexes the signed document to it. */
  makes_report?: boolean;
  students: ResearchStudent[];
  students_searched_by: 'document' | 'name' | null;
  core_unavailable: boolean;
  inscription: ResearchInscription | null;
}

/** Where the signed document goes: the report of the headship or, without it, whoever holds the expediente. */
export interface SigningDestination {
  destination: ExpedienteHolder | null;
  makes_report?: boolean;
}

export interface HeadshipHead {
  headship: HeadshipKey;
  label: string;
  head: { person_id: number; name: string; title: string; condition: string | null } | null;
  core_unavailable: boolean;
}

/** What the office may change in a draft. People travel as their code or document; the API reads them again. */
export interface InscriptionInput {
  expediente_year?: number;
  expediente_number?: number;
  /** In place of the expediente: a row of the internal document, as the SGD sent it. */
  sgd_document?: number;
  student_code?: string | null;
  /** Only the administrator, and only when the student's career gives no headship. */
  headship?: HeadshipKey | null;
  professional_title?: string | null;
  co_students?: { code: string; professional_title: string | null }[];
  project_title?: string | null;
  project_file?: string | null;
  project_pages?: number | null;
  report?: { document_number: string; number: string | null; acronym: string | null } | null;
  advisers?: { document_number: string }[];
}

export interface SigningAccess {
  can_sign: boolean;
  headships: HeadshipKey[];
  core_unavailable: boolean;
}

/** The numbers a document will take if it is signed now. Nobody has them reserved yet. */
export interface NextNumbers {
  document: { number: number; year: number; code: string };
  numeral: number;
  folio: number;
  date: string;
}

export interface SigningReading {
  numbers: NextNumbers | null;
  /** The document came back from the signer with its QR: it is the one that will be signed. */
  sealed: boolean;
}

export interface ResearchSigningSession {
  session_id: string;
  expires_at: string | null;
  signing_mode: 'real' | 'simulated' | 'choose';
  document: { number: number; year: number; code: string };
  numeral: number;
  folio: number;
  firmaperu: { script_url: string; port: number; param: string };
}

export interface BookNumbers {
  numeral: number;
  folio: number;
}

/** The book of a headship in the year the SGD numbers. */
export interface BookNumbering {
  headship: HeadshipKey;
  label: string;
  code: string;
  /** Last numeral and folio; null when the book of the year was not started. */
  last: BookNumbers | null;
  /** The highest ones already given to an inscription (0 when none): nothing below them is accepted. */
  used: BookNumbers;
  last_document: number;
  /** A signature holds its numbers: the book cannot change until it ends. */
  signing: boolean;
}

export interface ResearchNumbering {
  year: number;
  books: BookNumbering[];
  changes: { label: string; from: BookNumbers | null; to: BookNumbers; reason: string | null; actor: string; at: string }[];
}

export interface NumberingInput {
  year: number;
  reason: string | null;
  books: (BookNumbers & { headship: HeadshipKey; previous: BookNumbers | null })[];
}

/** Inscription of research projects: the office's screens (who has the module's permission) and the tray of the head who signs. */
@Injectable({ providedIn: 'root' })
export class ResearchProjectsService {
  private readonly office = `${environment.apiUrl}/degrees-titles/research-projects`;
  private readonly tray = `${environment.apiUrl}/research-projects/signing`;

  constructor(private http: HttpClient) {}

  /** Besides the inscriptions, the payload says in `headships` whose books this person keeps: only those come. */
  list(filters: { headship?: HeadshipKey | null; status?: InscriptionStatus | null } = {}): Observable<ApiData<ResearchInscription[]>> {
    let params = new HttpParams();
    if (filters.headship) params = params.set('headship', filters.headship);
    if (filters.status) params = params.set('status', filters.status);

    return this.http.get<ApiData<ResearchInscription[]>>(this.office, { params });
  }

  get(id: number): Observable<ApiData<ResearchInscription>> {
    return this.http.get<ApiData<ResearchInscription>>(`${this.office}/${id}`);
  }

  expediente(origin: SgdOrigin): Observable<ApiData<ExpedienteLookup>> {
    return this.http.get<ApiData<ExpedienteLookup>>(`${this.office}/expediente`, { params: new HttpParams({ fromObject: origin }) });
  }

  expedienteFile(origin: SgdOrigin, id: number): Observable<Blob> {
    return this.http.get(`${this.office}/expediente/file`, { params: new HttpParams({ fromObject: { ...origin, id } }), responseType: 'blob' });
  }

  students(term: string): Observable<ApiData<ResearchStudent[]>> {
    return this.http.get<ApiData<ResearchStudent[]>>(`${this.office}/students`, { params: new HttpParams().set('q', term) });
  }

  staff(term: string): Observable<ApiData<ResearchStaffOption[]>> {
    return this.http.get<ApiData<ResearchStaffOption[]>>(`${this.office}/staff`, { params: new HttpParams().set('q', term) });
  }

  /** By POST: the identity document stays out of the address. */
  reportAcronym(documentNumber: string): Observable<ApiData<ReportAcronym>> {
    return this.http.post<ApiData<ReportAcronym>>(`${this.office}/report-acronym`, { document_number: documentNumber });
  }

  heads(): Observable<ApiData<HeadshipHead[]>> {
    return this.http.get<ApiData<HeadshipHead[]>>(`${this.office}/heads`);
  }

  create(body: InscriptionInput): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(this.office, body);
  }

  update(id: number, body: InscriptionInput): Observable<ApiData<ResearchInscription>> {
    return this.http.put<ApiData<ResearchInscription>>(`${this.office}/${id}`, body);
  }

  send(id: number): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.office}/${id}/send`, {});
  }

  remove(id: number): Observable<ApiData<{ deleted: boolean }>> {
    return this.http.delete<ApiData<{ deleted: boolean }>>(`${this.office}/${id}`);
  }

  /** The document as it stands: preview without numbers, the one being signed, or the signed one. */
  /** The document as the form stands, before saving: the PDF the head will sign, without numbers. */
  preview(input: InscriptionInput & { inscription_id?: number | null; expediente_date?: string | null }): Observable<Blob> {
    return this.http.post(`${this.office}/preview`, input, { responseType: 'blob' });
  }

  pdf(id: number): Observable<Blob> {
    return this.http.get(`${this.office}/${id}/pdf`, { responseType: 'blob' });
  }

  /** Retries what is left after the signature: handing the signed PDF to the SGD. */
  attach(id: number): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.office}/${id}/attach`, {});
  }

  /** Takes a signed document back to correct it: it leaves the SGD and the inscription keeps its numbers. */
  correct(id: number, reason: string): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.office}/${id}/correct`, { reason });
  }

  numbering(): Observable<ApiData<ResearchNumbering>> {
    return this.http.get<ApiData<ResearchNumbering>>(`${this.office}/numbering`);
  }

  saveNumbering(body: NumberingInput): Observable<ApiData<ResearchNumbering>> {
    return this.http.put<ApiData<ResearchNumbering>>(`${this.office}/numbering`, body);
  }

  signingAccess(): Observable<ApiData<SigningAccess>> {
    return this.http.get<ApiData<SigningAccess>>(`${this.tray}/access`);
  }

  pendingSignature(): Observable<ApiData<ResearchInscription[]>> {
    return this.http.get<ApiData<ResearchInscription[]>>(`${this.tray}/pending`);
  }

  signingPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.tray}/${id}/pdf`, { responseType: 'blob' });
  }

  /** The office or person that will get the signed document. */
  signingDestination(id: number): Observable<ApiData<SigningDestination>> {
    return this.http.get<ApiData<SigningDestination>>(`${this.tray}/${id}/destination`);
  }

  /** What the document of `signingPdf` says: ask after it. No numbers when they are already reserved or the SGD does not say. */
  signingNumbers(id: number): Observable<ApiData<SigningReading>> {
    return this.http.get<ApiData<SigningReading>>(`${this.tray}/${id}/numbers`);
  }

  /** `seen`: the numbers she read; the server refuses to sign with others. */
  openSigning(id: number, seen: NextNumbers | null): Observable<ApiData<ResearchSigningSession>> {
    const body = seen ? { seen: { number: seen.document.number, numeral: seen.numeral, folio: seen.folio, date: seen.date } } : {};

    return this.http.post<ApiData<ResearchSigningSession>>(`${this.tray}/${id}/open`, body);
  }

  cancelSigning(id: number): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.tray}/${id}/cancel`, {});
  }

  returnToOffice(id: number, reason: string): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.tray}/${id}/return`, { reason });
  }

  completeSigning(id: number): Observable<ApiData<ResearchInscription>> {
    return this.http.post<ApiData<ResearchInscription>>(`${this.tray}/${id}/complete`, {});
  }
}
