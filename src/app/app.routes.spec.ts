import {of} from 'rxjs';
import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {routes} from './app.routes';
import {LoginService} from './services/login.service';

/**
 * La tabla de rutas del personal: qué dirección lleva a qué grupo, quién entra a cada uno y qué pasa con lo que no existe. Se escribió con el
 * comportamiento ANTERIOR al marco único y debe seguir igual después: cambia cómo se agrupan las rutas, no a dónde llevan ni quién entra.
 */
describe('staff routes', () => {
  let router: Router;
  let user: {id: string; role: {value: string}; permissions?: string[]} | null = null;

  const ROLES = ['admin', 'hr', 'academic', 'accounting', 'degrees_titles', 'dbu_admin', 'dbu', 'administrative', 'professor'];

  /** Una dirección de cada grupo de rutas con los roles que entran a ella (los de su guarda). */
  const GROUPS: {url: string; allowed: string[]}[] = [
    {url: '/admin/home', allowed: ['admin']},
    {url: '/admin/accounting/bank/incidents', allowed: ['admin']},
    {url: '/users/accounts', allowed: ['admin']},
    {url: '/users/cases', allowed: ['admin']},
    {url: '/support/requests', allowed: ['admin']},
    {url: '/hr/home', allowed: ['hr', 'admin']},
    {url: '/hr/staff/attendance', allowed: ['hr', 'admin']},
    {url: '/academic/home', allowed: ['academic', 'admin']},
    {url: '/academic/semesters', allowed: ['academic', 'admin']},
    {url: '/accounting/bank/incidents', allowed: ['accounting', 'admin']},
    {url: '/degrees-titles/records', allowed: ['degrees_titles', 'admin']},
    {url: '/degrees-titles/research-projects', allowed: ['admin']},
    {url: '/degrees-titles/research-projects/nueva', allowed: ['admin']},
    {url: '/degrees-titles/research-projects/7', allowed: ['admin']},
    {url: '/dbu/cola', allowed: ['dbu_admin', 'dbu', 'admin']},
    {url: '/dbu/config', allowed: ['dbu_admin', 'admin']},
    {url: '/staff/home', allowed: ['professor', 'administrative']},
    {url: '/service-orders', allowed: ['admin']},
    {url: '/service-orders/config', allowed: ['admin']},
    {url: '/users/profiles', allowed: ['admin', 'hr']},
    {url: '/users/profiles/new', allowed: ['admin', 'hr']},
    {url: '/proyectos-de-investigacion/desde-sgd', allowed: ROLES},
    {url: '/documentos-de-gestion', allowed: ROLES},
    {url: '/documentos-de-gestion/configuracion', allowed: ['admin']},
  ];

  beforeEach(() => {
    user = null;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {provide: LoginService, useValue: {getUser: () => user, getStudent: () => null, isStudentLoggedIn: () => false, restore: () => of(false)}},
      ],
    });
    router = TestBed.inject(Router);
  });

  async function visit(url: string): Promise<string> {
    await router.navigateByUrl(url);

    return router.url.split('?')[0];
  }

  for (const group of GROUPS) {
    for (const role of ROLES) {
      const allowed = group.allowed.includes(role);

      it(`${role} ${allowed ? 'enters' : 'is sent to the login from'} ${group.url}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(group.url)).toBe(allowed ? group.url : '/login-admin');
      });
    }
  }

  it('sends somebody without a session to the login from every staff group', async () => {
    for (const group of GROUPS) {
      expect(await visit(group.url)).toBe('/login-admin');
    }
  });

  /** Una pantalla, una dirección: las de /admin que repetían una de Académico llevan a la del módulo, y los favoritos viejos siguen funcionando. */
  const ACADEMIC_ONE_URL: [string, string][] = [
    ['/admin/academic/semesters', '/academic/semesters'],
    ['/admin/academic/student-card', '/academic/student-card'],
    ['/admin/student/card/panel', '/academic/student/card/panel'],
    ['/admin/student/ranking', '/academic/student/ranking'],
    ['/admin/student/approved-average', '/academic/student/approved-average'],
  ];

  for (const [oldUrl, newUrl] of ACADEMIC_ONE_URL) {
    it(`sends the administrator from ${oldUrl} to ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'admin'}};

      expect(await visit(oldUrl)).toBe(newUrl);
    });

    it(`lets the academic role into ${newUrl}, and an old ${oldUrl} link lands there too`, async () => {
      user = {id: '1', role: {value: 'academic'}};

      expect(await visit(newUrl)).toBe(newUrl);
      expect(await visit(oldUrl)).toBe(newUrl);
    });

    it(`sends a session without a role to the login from ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'professor'}};

      expect(await visit(newUrl)).toBe('/login-admin');
    });
  }

  /** Cuentas, depuración y soporte: una dirección por pantalla; la de /admin lleva a la del módulo (la ficha de una cuenta ya no existe: lleva a la lista). */
  const USERS_SUPPORT_ONE_URL: [string, string, string][] = [
    ['/admin/users/accounts', '/users/accounts', 'users.manage'],
    ['/admin/users/accounts/7', '/users/accounts', 'users.manage'],
    ['/admin/users/cases', '/users/cases', 'users.manage'],
    ['/admin/support/requests', '/support/requests', 'support.manage'],
  ];

  for (const [oldUrl, newUrl, permission] of USERS_SUPPORT_ONE_URL) {
    for (const role of ROLES) {
      const enters = role === 'admin';

      it(`${role} ${enters ? 'lands on' : 'is sent to the login from'} ${newUrl} through ${oldUrl}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(oldUrl)).toBe(enters ? newUrl : '/login-admin');
      });
    }

    it(`lets in a professor whose session has ${permission} at ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'professor'}, permissions: ['general.consult', 'attendance.view', permission]};

      expect(await visit(newUrl)).toBe(newUrl);
    });

    it(`keeps out an administrator whose permissions do not include ${permission} at ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'admin'}, permissions: ['general.consult']};

      expect(await visit(newUrl)).toBe('/login-admin');
    });
  }

  it('keeps the profiles and the accounts apart even though they share the users prefix', async () => {
    user = {id: '1', role: {value: 'hr'}, permissions: ['attendance.manage']};

    expect(await visit('/users/profiles')).toBe('/users/profiles');
  });

  it('keeps human resources out of the accounts even though they share the users prefix with the profiles', async () => {
    user = {id: '1', role: {value: 'hr'}, permissions: ['attendance.manage']};

    expect(await visit('/users/accounts')).toBe('/login-admin');
  });

  it('lets a person with users.manage into both the accounts and the profiles', async () => {
    user = {id: '1', role: {value: 'admin'}, permissions: ['users.manage']};

    expect(await visit('/users/accounts')).toBe('/users/accounts');
    expect(await visit('/users/profiles')).toBe('/users/profiles');
  });

  /** Órdenes de servicio: una dirección por pantalla; la de /admin lleva a la del módulo (incluido el detalle de una orden). */
  const SERVICE_ORDERS_ONE_URL: [string, string][] = [
    ['/admin/service-orders', '/service-orders'],
    ['/admin/service-orders/nueva', '/service-orders/nueva'],
    ['/admin/service-orders/config', '/service-orders/config'],
    ['/admin/service-orders/42', '/service-orders/42'],
  ];

  for (const [oldUrl, newUrl] of SERVICE_ORDERS_ONE_URL) {
    for (const role of ROLES) {
      const enters = role === 'admin';

      it(`${role} ${enters ? 'lands on' : 'is sent to the login from'} ${newUrl} through ${oldUrl}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(oldUrl)).toBe(enters ? newUrl : '/login-admin');
      });
    }
  }

  it('lets in a person who is not an administrator when the session carries the service orders permission', async () => {
    user = {id: '1', role: {value: 'professor'}, permissions: ['general.consult', 'attendance.view', 'service_orders.manage']};

    expect(await visit('/service-orders')).toBe('/service-orders');
    expect(await visit('/service-orders/42')).toBe('/service-orders/42');
  });

  it('keeps out a person whose permissions do not include service orders, whatever the role', async () => {
    user = {id: '1', role: {value: 'admin'}, permissions: ['general.consult']};

    expect(await visit('/service-orders')).toBe('/login-admin');
  });

  /** Asistencia de RR. HH.: una dirección por pantalla; la de /admin lleva a la del módulo. */
  const HR_ONE_URL: [string, string][] = [
    ['/admin/staff/attendance', '/hr/staff/attendance'],
    ['/admin/staff/attendance/register', '/hr/staff/attendance/register'],
    ['/admin/staff/attendance/manual', '/hr/staff/attendance/manual'],
    ['/admin/staff/reports', '/hr/staff/reports'],
  ];

  for (const [oldUrl, newUrl] of HR_ONE_URL) {
    for (const role of ROLES) {
      const enters = ['admin', 'hr'].includes(role);

      it(`${role} ${enters ? 'lands on' : 'is sent to the login from'} ${newUrl} through ${oldUrl}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(oldUrl)).toBe(enters ? newUrl : '/login-admin');
      });
    }
  }

  /** Grados y títulos: una dirección por pantalla; la de /admin lleva a la del módulo. */
  const DEGREES_ONE_URL: [string, string][] = [
    ['/admin/degrees-titles/general-data', '/degrees-titles/general-data'],
    ['/admin/degrees-titles/calls', '/degrees-titles/calls'],
    ['/admin/degrees-titles/records', '/degrees-titles/records'],
    ['/admin/degrees-titles/exports', '/degrees-titles/exports'],
  ];

  for (const [oldUrl, newUrl] of DEGREES_ONE_URL) {
    for (const role of ROLES) {
      const enters = ['admin', 'degrees_titles'].includes(role);

      it(`${role} ${enters ? 'lands on' : 'is sent to the login from'} ${newUrl} through ${oldUrl}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(oldUrl)).toBe(enters ? newUrl : '/login-admin');
      });
    }
  }

  /** Bienestar: una dirección por pantalla; la de /admin lleva a la del módulo. */
  const WELFARE_ONE_URL: [string, string, string[]][] = [
    ['/admin/dbu/cola', '/dbu/cola', ['admin', 'dbu_admin', 'dbu']],
    ['/admin/dbu/config', '/dbu/config', ['admin', 'dbu_admin']],
  ];

  for (const [oldUrl, newUrl, allowed] of WELFARE_ONE_URL) {
    for (const role of ROLES) {
      const enters = allowed.includes(role);

      it(`${role} ${enters ? 'lands on' : 'is sent to the login from'} ${newUrl} through ${oldUrl}`, async () => {
        user = {id: '1', role: {value: role}};

        expect(await visit(oldUrl)).toBe(enters ? newUrl : '/login-admin');
      });
    }
  }

  for (const [oldUrl, newUrl] of [['/admin/academic/student-modules', '/academic/student-modules'], ['/admin/components', '/interface/components']]) {
    it(`sends the administrator from ${oldUrl} to ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'admin'}};

      expect(await visit(oldUrl)).toBe(newUrl);
    });

    it(`keeps every other role out of ${newUrl}`, async () => {
      user = {id: '1', role: {value: 'academic'}};

      expect(await visit(newUrl)).toBe('/login-admin');
    });
  }

  it('lets a person with the student modules permission in without being an administrator, and keeps out the administrator without it', async () => {
    user = {id: '1', role: {value: 'professor'}, permissions: ['student_modules.manage']};
    expect(await visit('/academic/student-modules')).toBe('/academic/student-modules');
    user = {id: '1', role: {value: 'professor'}, permissions: ['interface.view']};
    expect(await visit('/interface/components')).toBe('/interface/components');
  });

  it('keeps out an administrator session whose permissions lack the one asked', async () => {
    user = {id: '1', role: {value: 'admin'}, permissions: ['users.manage']};

    expect(await visit('/academic/student-modules')).toBe('/login-admin');
  });

  it('does not open the card settings to someone who only has the student modules permission', async () => {
    user = {id: '1', role: {value: 'professor'}, permissions: ['student_modules.manage']};

    expect(await visit('/academic/student-card')).toBe('/login-admin');
  });

  it('opens the Core publication of profiles to the administrator', async () => {
    user = {id: '1', role: {value: 'admin'}};

    expect(await visit('/users/profiles/core')).toBe('/users/profiles/core');
  });

  it('keeps Recursos humanos out of the Core publication while its list stays open', async () => {
    user = {id: '1', role: {value: 'hr'}};

    expect(await visit('/users/profiles/core')).toBe('/login-admin');
    expect(await visit('/users/profiles')).toBe('/users/profiles');
  });

  it('lets a person with users.manage publish profiles to Core without being an administrator', async () => {
    user = {id: '1', role: {value: 'professor'}, permissions: ['users.manage']};

    expect(await visit('/users/profiles/core')).toBe('/users/profiles/core');
  });

  it('keeps the redirects of the home of each group', async () => {
    user = {id: '1', role: {value: 'degrees_titles'}};
    expect(await visit('/degrees-titles')).toBe('/degrees-titles/calls');
    user = {id: '1', role: {value: 'accounting'}};
    expect(await visit('/accounting')).toBe('/accounting/bank/incidents');
    user = {id: '1', role: {value: 'admin'}};
    expect(await visit('/admin')).toBe('/admin/home');
  });

  it('keeps the public pages of Bienestar open and the old links working', async () => {
    expect(await visit('/dbu/citas')).toBe('/dbu/citas');
    expect(await visit('/dbu/citas/estado')).toBe('/dbu/citas/estado');
    expect(await visit('/citas')).toBe('/dbu/citas');
    expect(await visit('/citas/estado')).toBe('/dbu/citas/estado');
  });

  it('sends what does not exist to the login', async () => {
    user = {id: '1', role: {value: 'admin'}};

    expect(await visit('/no-existe/nada')).toBe('/login-admin');
  });

  it('lets a session that carries permissions in by what the person can do, not by role', async () => {
    user = {id: '1', role: {value: 'professor'}, permissions: ['attendance.manage']};

    expect(await visit('/hr/home')).toBe('/hr/home');
  });

  it('keeps out a session whose permissions do not include the one the group asks for, whatever its role', async () => {
    user = {id: '1', role: {value: 'hr'}, permissions: ['attendance.view']};

    expect(await visit('/hr/home')).toBe('/login-admin');
  });

  it('lets a person with two profiles into the modules of both', async () => {
    user = {id: '1', role: {value: 'accounting'}, permissions: ['accounting.bank', 'student_card.manage']};

    expect(await visit('/accounting/bank/incidents')).toBe('/accounting/bank/incidents');
    expect(await visit('/academic/student/card/panel')).toBe('/academic/student/card/panel');
  });

  it('keeps the old directivas addresses (e-mails and bookmarks already sent) working: they redirect to documentos-de-gestion', async () => {
    user = {id: '1', role: {value: 'admin'}};

    expect(await visit('/directivas')).toBe('/documentos-de-gestion');
    expect(await visit('/directivas/nueva')).toBe('/documentos-de-gestion/nueva');
    expect(await visit('/directivas/configuracion')).toBe('/documentos-de-gestion/configuracion');
    // The screen used to be «Visibilidad de documentos»: its old address leads to the configuration.
    expect(await visit('/documentos-de-gestion/visibilidad')).toBe('/documentos-de-gestion/configuracion');
    expect(await visit('/directivas/7')).toBe('/documentos-de-gestion/7');
    expect(await visit('/directivas/7/firmar')).toBe('/documentos-de-gestion/7/firmar');
    expect(await visit('/directivas/7/corregir')).toBe('/documentos-de-gestion/7/corregir');
  });
});
