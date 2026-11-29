import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MenuItem, PrimeTemplate } from 'primeng/api';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TimelineModule } from 'primeng/timeline';
import { ToolbarModule } from 'primeng/toolbar';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { CoreUnit, DirectiveSettings, DirectiveSettingsValues, DirectivesService } from '../../../../services/directives.service';
import { NotificationService } from '../../../../services/notification.service';
import { DirectiveLogDrawerComponent } from '../directive-tracking/directive-log-drawer.component';
import { AppLucideIconComponent } from '../../../../core/components/lucide-icon/lucide-icon.component';
import { DirectiveRouteOfficesComponent } from './route-offices/directive-route-offices.component';
import { MAX_ROUTE_OFFICES, regroup, RouteOfficeRow, rowsFrom, sameRoute, toInput } from './route-offices/route-offices.util';

type Option<T extends string> = { label: string; value: T };
export type SettingsTab = 'visibility' | 'offices' | 'pdf';

/** Las tres reglas de visibilidad con su texto; la clave es la del servidor. */
export const SETTING_RULES: { key: keyof DirectiveSettingsValues; title: string; hint: string; options: Option<string>[] }[] = [
  {
    key: 'pending_docs',
    title: 'Oficinas que aún no les toca',
    hint: 'Por ejemplo, Presidencia mientras el documento está en Asesoría Jurídica.',
    options: [{ label: 'Pueden ver los PDF', value: 'yes' }, { label: 'Solo el estado, sin PDF', value: 'no' }],
  },
  {
    key: 'signed_versions',
    title: 'Versiones para oficinas que ya firmaron',
    hint: 'Cuando el documento se devuelve y hay una versión nueva.',
    options: [{ label: 'Solo la que firmaron', value: 'own' }, { label: 'Todas las versiones', value: 'all' }],
  },
  {
    key: 'reason_visibility',
    title: 'Motivo de la devolución',
    hint: 'Quién puede leer lo que escribió quien devolvió.',
    options: [{ label: 'Origen y quien devolvió', value: 'origin' }, { label: 'Toda la ruta', value: 'route' }],
  },
];

/** Los avisos por correo que el administrador puede apagar; todos vienen encendidos. */
export const NOTICE_RULES: { key: keyof DirectiveSettingsValues; title: string; hint: string }[] = [
  { key: 'notify_turn', title: 'Le toca firmar', hint: 'A la persona designada de la oficina a la que llega el turno.' },
  { key: 'notify_returned', title: 'Documento devuelto', hint: 'A quien lo envió, con el motivo.' },
  { key: 'notify_void', title: 'Firma sin efecto', hint: 'A las oficinas que ya habían firmado la versión devuelta, sin motivo.' },
  { key: 'notify_completed', title: 'Documento firmado por todas', hint: 'A quien lo envió, con el código de verificación.' },
  { key: 'notify_cancelled', title: 'Documento anulado', hint: 'A la persona con el turno y a las oficinas que ya firmaron; a quien lo envió si otra persona lo anuló.' },
];

/** Las claves que la pantalla guarda. Los roles de cada oficina van ahora en la lista de oficinas, no en las claves `role_*` de antes. */
const SAVED_KEYS: (keyof DirectiveSettingsValues)[] = [...SETTING_RULES.map(rule => rule.key), ...NOTICE_RULES.map(rule => rule.key)];

const KEY_LABELS: Record<string, string> = {
  pending_docs: 'Documentos sin turno', signed_versions: 'Versiones de quien firmó', reason_visibility: 'Motivo de la devolución',
  role_quality: 'Rol de Calidad', role_legal: 'Rol de Asesoría jurídica', role_modernization: 'Rol de Modernización', role_presidency: 'Rol de Presidencia',
  notify_turn: 'Aviso: le toca firmar', notify_returned: 'Aviso: documento devuelto', notify_void: 'Aviso: firma sin efecto', notify_completed: 'Aviso: firmaron todas', notify_cancelled: 'Aviso: documento anulado',
};
const VALUE_LABELS: Record<string, string> = { yes: 'Pueden ver los PDF', no: 'Solo el estado', own: 'Solo la que firmaron', all: 'Todas las versiones', origin: 'Origen y quien devolvió', route: 'Toda la ruta', visto_bueno: 'Visto bueno', aprobacion: 'Aprueba' };

/**
 * La configuración de los documentos de gestión, solo para el administrador, en tres pestañas: la visibilidad (qué ve cada oficina de la ruta y
 * los avisos por correo; aplica también a los documentos en curso), las oficinas de la ruta con su rol (aplica a los que se envíen desde ahora) y
 * el PDF y la hoja de firmas (se configuran en el Firmador). Una sola barra guarda todo; cada cambio queda registrado con quién y cuándo.
 */
@Component({
  selector: 'app-directive-settings',
  imports: [AppLucideIconComponent, DatePipe, FormsModule, PrimeTemplate, BreadcrumbModule, ButtonModule, CardModule, ToolbarModule, MessageModule, SelectButtonModule, SkeletonModule, TabsModule, TagModule, TimelineModule, ToggleSwitchModule, DirectiveLogDrawerComponent, DirectiveRouteOfficesComponent],
  templateUrl: './directive-settings.component.html',
  styleUrl: './directive-settings.component.css',
})
export class DirectiveSettingsComponent implements OnInit {
  /** Las migas: la lista de documentos y esta pantalla. */
  readonly crumbs: MenuItem[] = [{ label: 'Documentos de gestión', command: () => this.router.navigateByUrl(PATHS.directives.link) }, { label: 'Configuración de documentos' }];
  readonly rules = SETTING_RULES;
  readonly notices = NOTICE_RULES;
  readonly tab = signal<SettingsTab>('visibility');
  /** El cajón del registro de cambios (botón de la cabecera). */
  readonly historyOpen = signal(false);
  readonly saved = signal<DirectiveSettings | null>(null);
  readonly values = signal<DirectiveSettingsValues | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');

  /** Las oficinas de la ruta mientras se editan, y las guardadas para saber si cambiaron. */
  readonly offices = signal<RouteOfficeRow[]>([]);
  readonly savedOffices = signal<RouteOfficeRow[]>([]);
  /** Las oficinas vigentes de Core; null si no llegaron. */
  readonly catalog = signal<CoreUnit[] | null>(null);
  readonly catalogFailed = signal(false);
  /** Sin Core no se sabe quién firma ni qué oficinas existen: la lista no se puede cambiar. */
  readonly coreDown = computed(() => this.saved()?.offices_core === false || this.catalogFailed());
  readonly officesMax = computed(() => this.saved()?.offices_max ?? MAX_ROUTE_OFFICES);

  readonly valuesDirty = computed(() => {
    const saved = this.saved()?.values;
    const current = this.values();

    return !!saved && !!current && SAVED_KEYS.some(key => saved[key] !== current[key]);
  });
  readonly officesDirty = computed(() => !sameRoute(this.offices(), this.savedOffices()));
  readonly dirty = computed(() => this.valuesDirty() || this.officesDirty());
  /** Cuántos cambios hay en el registro: los de las reglas y los de la lista de oficinas. */
  readonly historyCount = computed(() => (this.saved()?.history?.length ?? 0) + (this.saved()?.offices_history?.length ?? 0));
  readonly preview = computed(() => {
    const current = this.values();
    if (!current) return null;

    return {
      documents: current.pending_docs === 'yes',
      reason: current.reason_visibility === 'route',
    };
  });

  constructor(
    private service: DirectivesService,
    private notificationService: NotificationService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');

    this.service.settings().subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status === STATUS.success) {
          this.apply(response.payload.data);
          this.loadCatalog();
        } else {
          this.loadError.set(response.payload?.message || 'No se pudo consultar la configuración.');
        }
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(error?.status === 403 ? 'Solo el administrador del sistema puede cambiar esta configuración.' : 'No se pudo consultar la configuración. Inténtalo nuevamente.');
      },
    });
  }

  /** El catálogo de Core da la sigla de cada oficina, de cuál depende y las que se pueden agregar. */
  loadCatalog(): void {
    this.catalogFailed.set(false);
    this.service.units().subscribe({
      next: response => {
        if (response.status === STATUS.success) {
          this.catalog.set(response.payload.data.units);
          const saved = this.saved();
          if (saved) this.applyOffices(saved, !this.officesDirty());
        } else {
          this.catalogFailed.set(true);
        }
      },
      error: () => this.catalogFailed.set(true),
    });
  }

  /** «Reintentar» cuando Core no respondió: vuelve a leer todo. */
  retryCore(): void {
    this.load();
  }

  private apply(settings: DirectiveSettings): void {
    this.saved.set(settings);
    this.values.set({ ...settings.values });
    this.applyOffices(settings, true);
  }

  private applyOffices(settings: DirectiveSettings, replaceCurrent: boolean): void {
    const rows = regroup(rowsFrom(settings.offices ?? [], this.catalog()), this.catalog());
    this.savedOffices.set(rows);
    if (replaceCurrent) this.offices.set(rows);
  }

  toggleNotice(key: keyof DirectiveSettingsValues, on: boolean): void {
    this.choose(key, on ? 'yes' : 'no');
  }

  choose(key: keyof DirectiveSettingsValues, value: string | null): void {
    if (value === null) return;
    this.values.update(current => (current ? ({ ...current, [key]: value } as DirectiveSettingsValues) : current));
  }

  /** Descarta lo elegido y vuelve a lo último que se guardó, también la lista de oficinas. */
  discard(): void {
    const saved = this.saved();
    if (saved) this.values.set({ ...saved.values });
    this.offices.set(this.savedOffices());
    this.saveError.set('');
  }

  /** Vuelve las reglas y los avisos a sus valores predeterminados; la lista de oficinas no tiene uno. */
  reset(): void {
    const defaults = this.saved()?.defaults;
    if (defaults) this.values.update(current => (current ? ({ ...current, ...Object.fromEntries(SAVED_KEYS.map(key => [key, defaults[key]])) } as DirectiveSettingsValues) : current));
  }

  save(): void {
    const current = this.values();
    if (!current || !this.dirty() || this.saving()) return;

    const body: Partial<DirectiveSettingsValues> & { offices?: ReturnType<typeof toInput> } = Object.fromEntries(SAVED_KEYS.map(key => [key, current[key]]));
    if (this.officesDirty()) body.offices = toInput(this.offices());

    this.saving.set(true);
    this.saveError.set('');
    this.service.updateSettings(body).subscribe({
      next: response => {
        this.saving.set(false);
        if (response.status === STATUS.success) {
          this.apply(response.payload.data);
          this.notificationService.notifyApiData(response);
        } else {
          this.saveError.set(response.payload?.message || 'No se pudo guardar la configuración.');
        }
      },
      error: error => {
        this.saving.set(false);
        this.saveError.set(error?.error?.payload?.message || 'No se pudo guardar la configuración. Inténtalo nuevamente.');
      },
    });
  }

  keyLabel(key: string): string {
    return KEY_LABELS[key] ?? key;
  }

  valueLabel(value: string | null, key?: string): string {
    if (value === null) return '—';
    if (key?.startsWith('notify_')) return value === 'yes' ? 'Encendido' : 'Apagado';

    return VALUE_LABELS[value] ?? value;
  }

  /** Las oficinas de una lista del registro, por su sigla si Core la conoce. */
  officeList(list: { unit: string; label: string }[]): string {
    if (!list.length) return 'ninguna';

    return list.map(item => this.catalog()?.find(unit => unit.code === item.unit)?.acronym ?? item.label).join(', ');
  }
}
