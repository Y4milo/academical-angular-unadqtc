import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiData } from '../models/api/api-data.model';

/** Una cuenta es de una persona o de servicio (técnica, de otro sistema). Las funcionales de oficina se retiraron. */
export type AccountKind = 'person' | 'service';

export interface AccountRow {
  id: number;
  nick: string;
  kind: AccountKind;
  display_name: string | null;
  role: string | null;
  /** Los perfiles vigentes (el de su rol y los asignados), con su nombre. */
  profiles?: string[];
  status: string | null;
  created_at: string | null;
  last_login_at: string | null;
}

/** Cuentas de servicio: las técnicas de otros sistemas, que no son de una persona. Solo administrador. */
@Injectable({ providedIn: 'root' })
export class UserAccountsService {
  private readonly apiURL = `${environment.apiUrl}/users/accounts`;

  constructor(private http: HttpClient) {}

  list(): Observable<ApiData<AccountRow[]>> {
    return this.http.get<ApiData<AccountRow[]>>(this.apiURL);
  }
}
