import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { CoreUnit, DirectiveRouteOffice, DirectiveSettings, DirectivesService } from '../../../../services/directives.service';
import { NotificationService } from '../../../../services/notification.service';
import { ok, sealSettings, sealValues } from '../testing/directive-fixtures';
import { DirectiveSettingsComponent } from './directive-settings.component';
import { DirectiveRouteOfficesComponent } from './route-offices/directive-route-offices.component';

describe('DirectiveSettingsComponent', () => {
  let fixture: ComponentFixture<DirectiveSettingsComponent>;
  let service: jasmine.SpyObj<DirectivesService>;
  let notifications: jasmine.SpyObj<NotificationService>;

  const defaults = { pending_docs: 'yes', signed_versions: 'own', reason_visibility: 'origin', notify_turn: 'yes', notify_returned: 'yes', notify_void: 'yes', notify_completed: 'yes', notify_cancelled: 'yes', role_quality: 'visto_bueno', role_legal: 'visto_bueno', role_modernization: 'visto_bueno', role_presidency: 'visto_bueno' } as const;
  /** Lo que la pantalla manda al guardar: sin las claves `role_*` de antes (el rol va en la lista de oficinas). */
  const { role_quality: _q, role_legal: _l, role_modernization: _m, role_presidency: _p, ...sent } = defaults;
  /** Las oficinas de Core como las da el catálogo: PCO es la cabeza, UPME depende de OPP. */
  const catalog: CoreUnit[] = [
    { code: 'pco', acronym: 'PCO', name: 'Presidencia de la Comisión Organizadora', unit_type: 'alta_direccion', parent_code: null },
    { code: 'oaj', acronym: 'OAJ', name: 'Oficina de Asesoría Jurídica', unit_type: 'oficina', parent_code: 'pco' },
    { code: 'opp', acronym: 'OPP', name: 'Oficina de Planeamiento y Presupuesto', unit_type: 'oficina', parent_code: 'pco' },
    { code: 'upme', acronym: 'UPME', name: 'Unidad de Planeamiento, Modernización y Estadística', unit_type: 'unidad', parent_code: 'opp' },
    { code: 'ogc', acronym: 'OGC', name: 'Oficina de Gestión de la Calidad', unit_type: 'oficina', parent_code: 'pco' },
  ];
  const office = (unit: string, label: string, extra: Partial<DirectiveRouteOffice> = {}): DirectiveRouteOffice => ({ key: unit, unit, label, parent: null, role: 'visto_bueno', only_if_quality: false, holder: { name: 'Persona de ' + unit, title: 'Jefe de ' + label, condition: 'titular' }, ...extra });
  const route = (): DirectiveRouteOffice[] => [
    office('pco', 'Presidencia de la Comisión Organizadora', { role: 'aprobacion' }),
    office('opp', 'Oficina de Planeamiento y Presupuesto', { holder: null }),
    office('upme', 'Unidad de Planeamiento, Modernización y Estadística', { parent: 'opp', holder: { name: 'Persona de upme', title: 'Jefe encargado de la Unidad', condition: 'encargado' } }),
    office('ogc', 'Oficina de Gestión de la Calidad', { only_if_quality: true }),
  ];
  const settings = (overrides: Partial<DirectiveSettings> = {}): DirectiveSettings => ({ values: { ...defaults }, defaults: { ...defaults }, history: [], offices: route(), offices_core: true, offices_max: 11, offices_history: [], ...overrides });
  const html = () => fixture.nativeElement as HTMLElement;
  /** El registro de cambios vive en un cajón de PrimeNG que se pega al `body`: se busca en la pantalla y, si no está, en la página. */
  const find = (testId: string) => html().querySelector(`[data-testid="${testId}"]`) ?? document.body.querySelector(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent?.trim() ?? '';
  const saveButton = () => html().querySelector('[data-testid="save-settings"] button') as HTMLButtonElement;

  async function create() {
    fixture = TestBed.createComponent(DirectiveSettingsComponent);
    fixture.autoDetectChanges();
    // Las pruebas abren el cajón del registro de cambios para leerlo, como hace la persona con el botón.
    fixture.componentInstance.historyOpen.set(true);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<DirectivesService>('DirectivesService', ['settings', 'updateSettings', 'units', 'sealSettings', 'saveSeal', 'removeSeal']);
    service.sealSettings.and.returnValue(of(ok(sealSettings())));
    service.units.and.returnValue(of(ok({ units: catalog, max: 11 })));
    notifications = jasmine.createSpyObj<NotificationService>('NotificationService', ['notifyApiData', 'error']);
    service.settings.and.returnValue(of(ok(settings())));
    await TestBed.configureTestingModule({
      imports: [DirectiveSettingsComponent],
      providers: [{ provide: DirectivesService, useValue: service }, { provide: NotificationService, useValue: notifications }],
    }).compileComponents();
  });

  it('shows the shape of the screen while it loads', async () => {
    service.settings.and.returnValue(new Subject());
    await create();

    expect(html().querySelector('[data-testid="settings-skeleton"]')).not.toBeNull();
  });

  it('shows the three rules with their saved values and nothing to save', async () => {
    await create();

    expect(html().querySelectorAll('[data-testid^="rule-"]').length).toBe(3);
    expect(text('rule-pending_docs')).toContain('Pueden ver los PDF');
    expect(text('settings-state')).toBe('Sin cambios sin guardar.');
    expect(saveButton().disabled).toBeTrue();
    expect(text('history-empty')).toContain('valores predeterminados');
  });

  it('explains how an office without its turn would see it as the rules change', async () => {
    await create();
    expect(text('preview-text')).toContain('puede consultar los PDF');
    expect(text('preview-text')).toContain('no el motivo');

    fixture.componentInstance.choose('pending_docs', 'no');
    fixture.componentInstance.choose('reason_visibility', 'route');
    fixture.detectChanges();

    expect(text('preview-text')).toContain('no ve los PDF');
    expect(text('preview-text')).toContain('ve el motivo');
    expect(text('settings-state')).toBe('Hay cambios sin guardar.');
    expect(saveButton().disabled).toBeFalse();
  });

  it('saves only when something changed and shows the new history', async () => {
    const saved = settings({
      values: { ...defaults, pending_docs: 'no' },
      history: [{ key: 'pending_docs', old: 'yes', new: 'no', by: 'admin', at: '2026-11-16T09:30:00Z' }],
    });
    service.updateSettings.and.returnValue(of(ok(saved)));
    await create();

    fixture.componentInstance.save();
    expect(service.updateSettings).not.toHaveBeenCalled();

    fixture.componentInstance.choose('pending_docs', 'no');
    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(service.updateSettings).toHaveBeenCalledOnceWith({ ...sent, pending_docs: 'no' });
    expect(notifications.notifyApiData).toHaveBeenCalled();
    expect(text('settings-state')).toBe('Sin cambios sin guardar.');
    expect(text('history-row')).toContain('Documentos sin turno');
    expect(text('history-row')).toContain('Pueden ver los PDF → Solo el estado');
    expect(text('history-row')).toContain('admin');
  });

  it('shows the five kinds of notice, all on, and a change in one is a change to save', async () => {
    await create();

    expect(html().querySelectorAll('[data-testid^="notice-"]').length).toBe(5);
    expect(text('notice-notify_cancelled')).toContain('Documento anulado');
    expect(text('notice-notify_void')).toContain('Firma sin efecto');
    expect(fixture.componentInstance.dirty()).toBeFalse();

    fixture.componentInstance.toggleNotice('notify_void', false);
    fixture.detectChanges();

    expect(fixture.componentInstance.values()?.notify_void).toBe('no');
    expect(fixture.componentInstance.dirty()).toBeTrue();
    expect(saveButton().disabled).toBeFalse();
  });

  it('saves the notice switches with the rest and names them in the history', async () => {
    service.updateSettings.and.returnValue(of(ok(settings({
      values: { ...defaults, notify_turn: 'no' },
      history: [{ key: 'notify_turn', old: 'yes', new: 'no', by: 'admin', at: '2026-11-16T09:30:00Z' }],
    }))));
    await create();

    fixture.componentInstance.toggleNotice('notify_turn', false);
    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(service.updateSettings).toHaveBeenCalledOnceWith({ ...sent, notify_turn: 'no' });
    expect(text('history-row')).toContain('Aviso: le toca firmar');
    expect(text('history-row')).toContain('Encendido → Apagado');
  });

  it('goes back to the defaults without saving', async () => {
    service.settings.and.returnValue(of(ok(settings({ values: { ...defaults, signed_versions: 'all' } }))));
    await create();

    fixture.componentInstance.reset();

    expect(fixture.componentInstance.values()?.signed_versions).toBe('own');
    expect(fixture.componentInstance.dirty()).toBeTrue();
    expect(service.updateSettings).not.toHaveBeenCalled();
  });

  it('shows what the server said when it cannot save', async () => {
    service.updateSettings.and.returnValue(throwError(() => ({ status: 403, error: { payload: { message: 'No tiene permisos para acceder a este recurso.' } } })));
    await create();
    fixture.componentInstance.choose('signed_versions', 'all');

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(text('save-error')).toContain('No tiene permisos');
    expect(fixture.componentInstance.saving()).toBeFalse();
  });

  it('tells who is not an administrator and offers no form', async () => {
    service.settings.and.returnValue(throwError(() => ({ status: 403 })));
    await create();

    expect(text('load-error')).toContain('Solo el administrador del sistema');
    expect(html().querySelector('[data-testid="rule-pending_docs"]')).toBeNull();
  });

  it('puts the change log behind a button with the number of changes', async () => {
    service.settings.and.returnValue(of(ok(settings({ history: [{ key: 'pending_docs', old: 'yes', new: 'no', by: 'admin', at: '2026-11-16T09:30:00Z' }] }))));
    await create();
    fixture.componentInstance.historyOpen.set(false);
    fixture.detectChanges();

    expect(html().querySelector('[data-testid="history-button"]')!.textContent).toContain('Registro de cambios');
    expect(text('history-count')).toBe('1');
    expect(html().querySelector('section[data-testid="history-panel"]')).toBeNull();
  });

  describe('redesigned screen', () => {
    it('has breadcrumbs back to the list of documents and the vocabulary of the mockup', async () => {
      await create();

      expect(text('breadcrumb')).toContain('Documentos de gestión');
      expect(text('breadcrumb')).toContain('Configuración de documentos');
      expect(text('rule-pending_docs')).toContain('Oficinas que aún no les toca');
      expect(text('rule-reason_visibility')).toContain('Motivo de la devolución');
      expect(text('notice-notify_completed')).toContain('Documento firmado por todas');
    });

    it('keeps the preview card apart from the rules and the actions in a toolbar', async () => {
      await create();

      expect(html().querySelector('[data-testid="preview-panel"]')).not.toBeNull();
      expect(html().querySelector('[data-testid="action-bar"] [data-testid="save-settings"]')).not.toBeNull();
      expect(html().querySelector('[data-testid="action-bar"] [data-testid="discard-settings"]')).not.toBeNull();
      expect(text('settings-state')).toBe('Sin cambios sin guardar.');
    });

    it('discards what was chosen and goes back to the last saved values', async () => {
      await create();
      const component = fixture.componentInstance;
      component.choose('pending_docs', 'no');
      fixture.detectChanges();
      expect(component.dirty()).toBeTrue();
      expect(text('settings-state')).toBe('Hay cambios sin guardar.');

      component.discard();
      fixture.detectChanges();
      expect(component.dirty()).toBeFalse();
      expect(component.values()?.pending_docs).toBe('yes');
    });
  });

  describe('seal and sheet', () => {
    async function open(tab: 'stamp' | 'sheet' = 'stamp') {
      await create();
      fixture.componentInstance.tab.set(tab);
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('shows the general values, which can be changed, with the thumbnails of a sample PDF', async () => {
      await open();

      expect(find('seal-inherits')).toBeNull();
      expect(find('seal-editable')!.getAttribute('inert')).toBeNull();
      expect(html().querySelectorAll('[data-testid="seal-rule-row"]').length).toBe(1);
      expect(find('seal-thumbnails')!.children.length).toBe(28);
      expect(find('thumb-1')!.getAttribute('data-mark')).toBe('none');
      expect(find('thumb-2')!.getAttribute('data-mark')).toBe('strip_left');
    });

    it('a type without values of its own shows the general ones, switched off, until «Propios» is chosen', async () => {
      await open();
      const store = fixture.componentInstance.seal;

      store.scope.set('directivas');
      fixture.detectChanges();
      expect(text('seal-inherits')).toContain('usa los valores generales');
      expect(find('seal-editable')!.getAttribute('inert')).toBe('');
      store.patch({ layout: 'footer' });
      expect(store.dirty()).toBeFalse();

      store.setOwn(true);
      store.patch({ layout: 'footer' });
      fixture.detectChanges();
      expect(find('seal-inherits')).toBeNull();
      expect(store.scopeOptions().find(option => option.value === 'directivas')!.label).toBe('Directivas · propio');
      expect(saveButton().disabled).toBeFalse();
    });

    it('saves each changed scope, the general values first, without touching the rules of visibility', async () => {
      const calls: string[] = [];
      service.saveSeal.and.callFake((scope, values) => {
        calls.push(scope);

        return of(ok(sealSettings({ general: scope === 'general' ? values : sealValues({ sheet_pos: 'second' }) })));
      });
      service.removeSeal.and.callFake(scope => { calls.push('remove ' + scope); return of(ok(sealSettings())); });
      await open();
      const store = fixture.componentInstance.seal;

      store.scope.set('planes');
      store.setOwn(false);
      store.scope.set('general');
      store.patch({ sheet_pos: 'second' });
      fixture.componentInstance.save();
      fixture.detectChanges();

      expect(calls).toEqual(['general', 'remove planes']);
      expect(service.updateSettings).not.toHaveBeenCalled();
      expect(store.dirty()).toBeFalse();
      expect(notifications.notifyApiData).toHaveBeenCalledTimes(1);
    });

    it('says which scope failed and keeps it pending', async () => {
      service.saveSeal.and.returnValue(throwError(() => ({ status: 422, error: { payload: { message: 'La página va de 2 a 99.' } } })));
      await open('sheet');

      fixture.componentInstance.seal.patch({ sheet_pos: 'custom' });
      fixture.componentInstance.save();
      fixture.detectChanges();

      expect(text('save-error')).toContain('Todos los tipos (valores generales): La página va de 2 a 99.');
      expect(fixture.componentInstance.seal.dirty()).toBeTrue();
    });

    it('does not save a sheet without title', async () => {
      await open('sheet');

      fixture.componentInstance.seal.patch({ sheet_title: '  ' });
      fixture.componentInstance.save();
      fixture.detectChanges();

      expect(service.saveSeal).not.toHaveBeenCalled();
      expect(text('save-error')).toContain('título de la hoja');
    });

    it('warns that a replacing sheet removes a page and draws the sheet with the offices of the route', async () => {
      await open('sheet');

      fixture.componentInstance.seal.patch({ sheet_pos: 'replace' });
      fixture.detectChanges();
      await fixture.whenStable();

      expect(text('replace-warning')).toContain('La página 6 de cada documento se quita');
      expect(html().querySelectorAll('[data-testid="sheet-signer"]').length).toBe(5);
      expect(text('sheet-missing')).toContain('OPP');
    });

    it('goes back to the defaults of the scope shown and discards what was chosen', async () => {
      await open();
      const component = fixture.componentInstance;
      component.seal.patch({ layout: 'none' });
      component.reset();
      expect(component.seal.dirty()).toBeFalse();

      component.seal.patch({ layout: 'none' });
      component.discard();
      expect(component.seal.current()!.layout).toBe('strip');
      expect(component.values()).toEqual(jasmine.objectContaining({ pending_docs: 'yes' }));
    });

    it('says the database is missing when the server cannot store it yet', async () => {
      service.sealSettings.and.returnValue(of(ok(sealSettings({ stored: false }))));
      await open();

      expect(text('seal-not-stored')).toContain('Falta actualizar la base de datos');
    });

    it('offers to try again when it cannot be read', async () => {
      service.sealSettings.and.returnValue(throwError(() => ({ status: 500 })));
      await open();
      expect(text('seal-error')).toContain('No se pudo consultar');

      service.sealSettings.and.returnValue(of(ok(sealSettings())));
      fixture.componentInstance.loadSeal();
      fixture.detectChanges();
      expect(find('seal-scope')).not.toBeNull();
    });

    it('counts and tells the changes of the seal in the change log', async () => {
      service.sealSettings.and.returnValue(of(ok(sealSettings({ history: [{ scope: 'planes', scope_label: 'Planes', by: 'admin', at: '2026-11-29T10:00:00Z', before: null, after: sealValues({ sheet_pos: 'second' }) }] }))));
      await create();

      expect(fixture.componentInstance.historyCount()).toBe(1);
      expect(text('seal-history-row')).toContain('Pasó a tener valores propios');
    });
  });

  describe('offices and roles', () => {
    async function openOffices(): Promise<DirectiveRouteOfficesComponent> {
      await create();
      fixture.componentInstance.historyOpen.set(false);
      fixture.componentInstance.tab.set('offices');
      await fixture.whenStable();

      return fixture.debugElement.query(By.directive(DirectiveRouteOfficesComponent)).componentInstance;
    }

    it('shows the offices in the order of the sheet with who signs from Core, grouped as Core says, and the origin last', async () => {
      await openOffices();

      expect(text('tab-offices')).toContain('5');
      expect(text('office-pco')).toContain('PCO');
      expect(text('office-pco')).toContain('Persona de pco');
      expect(text('office-pco')).toContain('Titular');
      expect(text('office-upme')).toContain('Depende de OPP (según Core)');
      expect(text('office-upme')).toContain('Encargado');
      expect(text('office-opp')).toContain('Sin titular en Core');
      expect(text('office-origin')).toContain('Firma primero y sale al final de la hoja');
      expect(text('offices-count')).toBe('4 de 11 oficinas.');
      expect(text('sheet-order')).toContain('Oficina de origen');
      expect(fixture.componentInstance.dirty()).toBeFalse();
    });

    it('keeps the origin field inside its card when the column is narrower than its longest option', async () => {
      await openOffices();
      html().style.width = '240px';
      fixture.detectChanges();

      const body = html().querySelector('[data-testid="sheet-panel"] .card-body') as HTMLElement;
      const select = html().querySelector('[data-testid="origin-sim"]') as HTMLElement;

      expect(body.clientWidth).toBeGreaterThan(0);
      expect(select.getBoundingClientRect().right).toBeLessThanOrEqual(body.getBoundingClientRect().right + 1);
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
    });

    it('adds an office from the Core catalog at the end, marked as new, and saves the whole list without the old role keys', async () => {
      const offices = await openOffices();
      service.updateSettings.and.returnValue(of(ok(settings())));

      offices.openAdd();
      offices.addUnit.set('oaj');
      offices.addRole.set('aprobacion');
      fixture.detectChanges();
      expect(offices.dependency()).toContain('PCO (la cabeza de la institución)');
      expect(offices.unitOptions().find(option => option.code === 'pco')?.inRoute).toBeTrue();
      offices.confirmAdd();
      await fixture.whenStable();

      expect(fixture.componentInstance.offices().map(row => row.unit)).toEqual(['pco', 'opp', 'upme', 'ogc', 'oaj']);
      expect(text('office-oaj')).toContain('Nueva · sin guardar');
      expect(text('office-oaj')).toContain('Al guardar se lee de Core quién firma');
      expect(fixture.componentInstance.dirty()).toBeTrue();

      fixture.componentInstance.save();
      expect(service.updateSettings).toHaveBeenCalledOnceWith({
        ...sent,
        offices: [
          { unit: 'pco', role: 'aprobacion', only_if_quality: false },
          { unit: 'opp', role: 'visto_bueno', only_if_quality: false },
          { unit: 'upme', role: 'visto_bueno', only_if_quality: false },
          { unit: 'ogc', role: 'visto_bueno', only_if_quality: true },
          { unit: 'oaj', role: 'aprobacion', only_if_quality: false },
        ],
      });
    });

    it('puts a new office right under the one it depends on in Core', async () => {
      service.settings.and.returnValue(of(ok(settings({ offices: [office('pco', 'Presidencia'), office('upme', 'Unidad'), office('ogc', 'Calidad')] }))));
      const offices = await openOffices();

      offices.addUnit.set('opp');
      offices.confirmAdd();

      expect(fixture.componentInstance.offices().map(row => row.unit + (row.parent ? '<' + row.parent : ''))).toEqual(['pco', 'ogc', 'opp', 'upme<opp']);
    });

    it('removing an office lets the ones that depended on it stand on their own', async () => {
      const offices = await openOffices();

      offices.remove('opp');

      expect(fixture.componentInstance.offices().map(row => row.unit + (row.parent ? '<' + row.parent : ''))).toEqual(['pco', 'upme', 'ogc']);
      expect(fixture.componentInstance.dirty()).toBeTrue();
      fixture.componentInstance.discard();
      expect(fixture.componentInstance.offices().length).toBe(4);
    });

    it('changes the role and the quality switch of an office as a change to save', async () => {
      const offices = await openOffices();

      offices.setRole('opp', 'aprobacion');
      offices.setQuality('pco', true);

      expect(fixture.componentInstance.offices().find(row => row.unit === 'opp')?.role).toBe('aprobacion');
      expect(fixture.componentInstance.offices().find(row => row.unit === 'pco')?.only_if_quality).toBeTrue();
      expect(fixture.componentInstance.officesDirty()).toBeTrue();
    });

    it('does not offer to add when the route is full', async () => {
      const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'].map(unit => office(unit, 'Oficina ' + unit));
      service.settings.and.returnValue(of(ok(settings({ offices: many }))));
      await openOffices();

      expect(text('offices-full')).toContain('11 de 11');
      expect((html().querySelector('[data-testid="add-office"] button') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('when Core does not answer it shows the list as saved, without people, and nothing can change', async () => {
      service.units.and.returnValue(throwError(() => ({ status: 503 })));
      service.settings.and.returnValue(of(ok(settings({ offices_core: false, offices: route().map(item => ({ ...item, holder: null })) }))));
      await openOffices();

      expect(text('offices-core-down')).toContain('Core no responde');
      expect(text('office-pco')).toContain('Sin datos de Core');
      expect(html().querySelector('[data-testid="add-office"]')).toBeNull();
      expect((html().querySelector('[data-testid="remove-pco"] button') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('counts the changes of the list in the change log', async () => {
      service.settings.and.returnValue(of(ok(settings({ offices_history: [{ by: 'admin', at: '2026-11-29T09:00:00Z', before: [{ unit: 'pco', label: 'Presidencia' }], after: [{ unit: 'pco', label: 'Presidencia' }, { unit: 'oaj', label: 'Asesoría' }] }] }))));
      await create();

      expect(fixture.componentInstance.historyCount()).toBe(1);
      expect(text('offices-history-row')).toContain('PCO → PCO, OAJ');
    });
  });
});
