import { ApiData } from '../../../../models/api/api-data.model';
import { OrderCoreAccount, ServiceOrder, ServiceOrderDeliverable, ServiceOrderSummary } from '../../../../services/service-orders.service';

/** Respuesta correcta de Academical con estos datos. */
export function ok<T>(data: T, extra: Record<string, unknown> = {}): ApiData<T> {
  return { status: 'success', encoded: false, decoded: false, payload: { data, ...extra } } as unknown as ApiData<T>;
}

/** Aviso de Academical (no se pudo, con su mensaje). */
export function warning<T>(message: string): ApiData<T> {
  return { status: 'warning', encoded: false, decoded: false, payload: { title: 'No se pudo', message } } as unknown as ApiData<T>;
}

export function summary(overrides: Partial<ServiceOrderSummary> = {}): ServiceOrderSummary {
  return {
    id: 1, order_number: 12, year: 2027, denomination: 'Apoyo en autoevaluación de programas', contractor_name: 'Lucía Beatriz Huamán Ccori', ruc: '10456789124',
    office_code: 'ogc', office_acronym: 'OGC', deliverables_count: 3, finished_count: 2, cancelled: false, account_tag: 'active', account_label: 'Administrativo OGC 01',
    ...overrides,
  };
}

export function coreAccount(state: OrderCoreAccount['state'], overrides: Partial<NonNullable<OrderCoreAccount['account']>> | null = {}): OrderCoreAccount {
  return {
    state, sent_at: '2027-01-04T14:12:00.000Z', grace_days: 15,
    account: overrides === null ? null : {
      label: 'Administrativo OGC 01', status: 'active', ends_on: '2027-03-31', grace_ends_on: '2027-04-15', days_left: 86, suspended_at: null,
      delivered_to: 'ogc@unadqtc.edu.pe', order_label: 'OS N°12-2027', ...overrides,
    },
  };
}

export function order(overrides: Partial<ServiceOrder> = {}): ServiceOrder {
  const deliverable = (position: number, status: ServiceOrderDeliverable['status'], letter: number | null): ServiceOrderDeliverable =>
    ({ id: position, position, status, letter_number: letter } as unknown as ServiceOrderDeliverable);

  return {
    id: 1, ruc: '10456789124', contractor_name: 'Lucía Beatriz Huamán Ccori', contractor_document: '45678912', order_number: 12, year: 2027, notified_at: '2027-01-04',
    amount_per_deliverable: '2500.00', deliverables_count: 3, denomination: 'Apoyo en autoevaluación de programas', office_code: 'ogc', office_acronym: 'OGC',
    office_name: 'Oficina de Gestión de la Calidad', letter_suffix: 'LBHC-SI', next_letter_number: 3, ends_on: '2027-03-31', can_cancel: true, cancelled: null,
    deliverables: [deliverable(1, 'finished', 1), deliverable(2, 'finished', 2), deliverable(3, 'pending_letter', null)],
    ...overrides,
  };
}
