import { Routes } from '@angular/router';
import {PATHS} from './core/constants/app-paths.constants';
import {ROLE} from './core/constants/app-roles.constants';
import {AuthRoleGuard} from './guards/auth-role.guard';
import {AuthStudentGuard} from './guards/auth-student.guard';

export const routes: Routes = [
  {path: 'grados-titulos/variables-etnicas/:token', loadComponent: () => import('./degrees-titles/public-ethnicity-form.component').then(m => m.PublicEthnicityFormComponent)},
  {path: 'soporte/correo', loadComponent: () => import('./support/public-support-request.component').then(m => m.PublicSupportRequestComponent)},
  // Los primeros enlaces de citas eran /citas; siguen funcionando y llevan al módulo.
  {path: 'citas', redirectTo: PATHS.dbu.booking.link, pathMatch: 'full'},
  {path: 'citas/estado', redirectTo: PATHS.dbu.status.link, pathMatch: 'full'},
  {
    path: '',
    redirectTo: PATHS.login.staff,
    pathMatch: 'full'
  },
  {
    path: PATHS.login.student,
    loadComponent: () => import('./dashboard/student/login-student/login-student.component').then(m => m.LoginStudentComponent)
  },
  {
    path: PATHS.login.coreEntry,
    loadComponent: () => import('./dashboard/staff/core-sso/core-entry.component').then(m => m.CoreEntryComponent)
  },
  {
    path: PATHS.login.coreReturn,
    loadComponent: () => import('./dashboard/staff/core-sso/core-return.component').then(m => m.CoreReturnComponent)
  },
  {
    path: PATHS.login.staff,
    loadComponent: () => import('./dashboard/staff/login-staff/login-staff.component').then(m => m.LoginStaffComponent)
  },
  {
    path: PATHS.student.path,
    loadComponent: () => import('./dashboard/student/student-lay-out/student-lay-out.component').then(m => m.StudentLayOutComponent),
    canActivate: [AuthStudentGuard],
    children: [
      {
        path: PATHS.student.card.path,
        loadComponent: () => import('./dashboard/student/student-card-registration/student-card-registration.component').then(m => m.StudentCardRegistrationComponent),
      },
    ]
  },
  {
    // Páginas públicas del alumno (sin cuenta): reservar y consultar o cancelar una cita. El panel del personal vive en el marco único.
    path: PATHS.dbu.path,
    children: [
      {path: PATHS.dbu.booking.path, loadComponent: () => import('./dbu-public/dbu-booking.component').then(m => m.DbuBookingComponent)},
      {path: PATHS.dbu.status.path, loadComponent: () => import('./dbu-public/dbu-status.component').then(m => m.DbuStatusComponent)},
    ]
  },
  {
    // El marco único del personal: un solo menú (armado por el servidor con lo que la persona puede hacer) y un grupo de rutas por módulo, cada
    // uno con su guarda. Las direcciones son las de siempre; cambia que el marco no se vuelva a crear al pasar de un módulo a otro.
    path: '',
    loadComponent: () => import('./dashboard/staff-menu-base/staff-menu-base.component').then(m => m.StaffMenuBaseComponent),
    children: [
      {
        path: PATHS.admin.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin]},
        children: [
          {
            path: '',
            redirectTo: PATHS.admin.home.path,
            pathMatch: 'full'
          },
          {
            path: PATHS.admin.home.path,
            loadComponent: () => import('./dashboard/staff/staff-user/attendance-user/attendance-user.component').then(m => m.AttendanceUserComponent)
          },
          {path: PATHS.hr.staff.attendance.list.path, pathMatch: 'full', redirectTo: '/' + PATHS.hr.staff.attendance.list.link},
          {path: PATHS.hr.staff.attendance.register.path, pathMatch: 'full', redirectTo: '/' + PATHS.hr.staff.attendance.register.link},
          {path: PATHS.hr.staff.attendance.manual.path, pathMatch: 'full', redirectTo: '/' + PATHS.hr.staff.attendance.manual.link},
          {path: PATHS.hr.staff.attendance.reports.path, pathMatch: 'full', redirectTo: '/' + PATHS.hr.staff.attendance.reports.link},
          {path: PATHS.admin.academic.semesters.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.semesters.link},
          {path: PATHS.admin.academic.cardSettings.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.cardSettings.link},
          {path: PATHS.admin.academic.studentModules.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.studentModules.link},
          {path: PATHS.academic.student.card.panel.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.student.card.panel.link},
          {path: PATHS.academic.student.ranking.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.student.ranking.link},
          {path: PATHS.academic.student.approvedAverage.path, pathMatch: 'full', redirectTo: '/' + PATHS.academic.student.approvedAverage.link},
          {path: PATHS.admin.dbu.queue.path, pathMatch: 'full', redirectTo: '/' + PATHS.dbu.queue.link},
          {path: PATHS.admin.dbu.config.path, pathMatch: 'full', redirectTo: '/' + PATHS.dbu.config.link},
          {path: PATHS.admin.serviceOrders.path, pathMatch: 'full', redirectTo: '/' + PATHS.serviceOrders.list.link},
          {path: PATHS.admin.serviceOrders.newOrder.path, pathMatch: 'full', redirectTo: '/' + PATHS.serviceOrders.newOrder.link},
          {path: PATHS.admin.serviceOrders.config.path, pathMatch: 'full', redirectTo: '/' + PATHS.serviceOrders.config.link},
          {path: PATHS.admin.serviceOrders.detailPath, pathMatch: 'full', redirectTo: '/' + PATHS.serviceOrders.path + '/:id'},
          {path: PATHS.admin.components.path, pathMatch: 'full', redirectTo: '/' + PATHS.interface.components.link},
          {path: PATHS.admin.users.accounts.path, pathMatch: 'full', redirectTo: '/' + PATHS.userAdmin.accounts.link},
          {path: PATHS.admin.users.cases.path, pathMatch: 'full', redirectTo: '/' + PATHS.userAdmin.cases.link},
          {path: PATHS.admin.users.validation.path, pathMatch: 'full', redirectTo: '/' + PATHS.userAdmin.validation.link},
          {path: PATHS.admin.users.accounts.sheetPath, pathMatch: 'full', redirectTo: '/' + PATHS.userAdmin.accounts.link},
          {
            path: PATHS.admin.accounting.bank.incidents.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-incidents/bn-incidents.component').then(m => m.BnIncidentsComponent)
          },
          {
            path: PATHS.admin.accounting.bank.config.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-config/bn-config.component').then(m => m.BnConfigComponent)
          },
          {
            path: PATHS.admin.accounting.bank.traces.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-traces/bn-traces.component').then(m => m.BnTracesComponent)
          },
          {
            path: PATHS.admin.accounting.bank.files.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-files/bn-files.component').then(m => m.BnFilesComponent)
          },
          {path: PATHS.admin.degreesTitles.generalData.path, pathMatch: 'full', redirectTo: '/' + PATHS.degreesTitles.generalData.link},
          {path: PATHS.admin.degreesTitles.calls.path, pathMatch: 'full', redirectTo: '/' + PATHS.degreesTitles.calls.link},
          {path: PATHS.admin.degreesTitles.records.path, pathMatch: 'full', redirectTo: '/' + PATHS.degreesTitles.records.link},
          // The SUNEDU export lives in each call now: the old page address lands on Convocatorias.
          {path: PATHS.admin.degreesTitles.exports.path, pathMatch: 'full', redirectTo: '/' + PATHS.degreesTitles.calls.link},
          {path: PATHS.admin.support.requests.path, pathMatch: 'full', redirectTo: '/' + PATHS.support.requests.link},
        ]
      },
      {
        // The book of research projects: its own permission. It keeps its address but is not of the degrees and titles office, so it goes before that group.
        path: PATHS.degreesTitles.researchProjects.link,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['research_projects.manage']},
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () => import('./dashboard/staff/research-projects/research-projects-book.component').then(m => m.ResearchProjectsBookComponent),
          },
          {
            path: PATHS.degreesTitles.researchProjects.newPath,
            loadComponent: () => import('./dashboard/staff/research-projects/research-project-form.component').then(m => m.ResearchProjectFormComponent),
          },
          {
            path: ':id',
            loadComponent: () => import('./dashboard/staff/research-projects/research-project-form.component').then(m => m.ResearchProjectFormComponent),
          },
        ],
      },
      {
        path: PATHS.degreesTitles.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.degrees_titles, ROLE.admin], permissions: ['degrees_titles.manage'], banner: 'degrees-titles'},
        children: [
          {
            path: '',
            redirectTo: PATHS.degreesTitles.home.path,
            pathMatch: 'full',
          },
          {
            path: PATHS.degreesTitles.generalData.path,
            loadComponent: () => import('./dashboard/staff/degrees-titles/degree-general-data.component').then(m => m.DegreeGeneralDataComponent),
          },
          {
            path: PATHS.degreesTitles.calls.path,
            loadComponent: () => import('./dashboard/staff/degrees-titles/degree-calls.component').then(m => m.DegreeCallsComponent),
          },
          {
            path: PATHS.degreesTitles.records.path,
            loadComponent: () => import('./dashboard/staff/degrees-titles/degree-records.component').then(m => m.DegreeRecordsComponent),
          },
          // The SUNEDU export lives in each call now: the old page address lands on Convocatorias.
          {path: PATHS.degreesTitles.exports.path, pathMatch: 'full', redirectTo: PATHS.degreesTitles.calls.path},
        ],
      },
      {
        // Cuentas de servicio y depuración de usuarios: quien tiene el permiso entra aunque no sea administrador.
        path: PATHS.userAdmin.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['users.manage']},
        children: [
          {
            path: PATHS.userAdmin.accounts.path,
            pathMatch: 'full',
            loadComponent: () => import('./dashboard/staff/users/user-accounts/user-accounts.component').then(m => m.UserAccountsComponent)
          },
          // La ficha de una cuenta era la de su titular (cuentas funcionales, retiradas): su dirección lleva a la lista.
          {path: PATHS.userAdmin.accounts.sheetPath, pathMatch: 'full', redirectTo: PATHS.userAdmin.accounts.path},
          {
            path: PATHS.userAdmin.profilesCore.path,
            loadComponent: () => import('./dashboard/staff/users/profiles/profiles-core.component').then(m => m.ProfilesCoreComponent)
          },
          {
            path: PATHS.userAdmin.cases.path,
            loadComponent: () => import('./dashboard/staff/users/user-cases/user-cases.component').then(m => m.UserCasesComponent)
          },
          {
            path: PATHS.userAdmin.validation.path,
            loadComponent: () => import('./dashboard/staff/users/account-validation/account-validation.component').then(m => m.AccountValidationComponent)
          },
        ]
      },
      {
        // Solicitudes de soporte: quien tiene el permiso entra aunque no sea administrador.
        path: PATHS.support.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['support.manage']},
        children: [
          {
            path: PATHS.support.requests.path,
            loadComponent: () => import('./support/support-requests-admin.component').then(m => m.SupportRequestsAdminComponent),
          },
        ]
      },
      {
        // Órdenes de servicio: una sola dirección; quien tiene el permiso entra aunque no sea administrador (el API decide lo que ve).
        path: PATHS.serviceOrders.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['service_orders.manage']},
        children: [
          {
            path: PATHS.serviceOrders.list.path,
            pathMatch: 'full',
            loadComponent: () => import('./dashboard/staff/service-orders/service-orders-list/service-orders-list.component').then(m => m.ServiceOrdersListComponent)
          },
          {
            path: PATHS.serviceOrders.newOrder.path,
            loadComponent: () => import('./dashboard/staff/service-orders/service-order-form/service-order-form.component').then(m => m.ServiceOrderFormComponent)
          },
          {
            path: PATHS.serviceOrders.config.path,
            loadComponent: () => import('./dashboard/staff/service-orders/service-orders-config/service-orders-config.component').then(m => m.ServiceOrdersConfigComponent)
          },
          {
            path: PATHS.serviceOrders.detailPath,
            loadComponent: () => import('./dashboard/staff/service-orders/service-order-detail/service-order-detail.component').then(m => m.ServiceOrderDetailComponent)
          },
        ]
      },
      {
        // La integración con Core: solo el administrador (el API también lo exige).
        path: PATHS.coreIntegration.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['users.manage']},
        loadComponent: () => import('./dashboard/staff/users/core-integration/core-integration.component').then(m => m.CoreIntegrationComponent)
      },
      {
        // «Seguridad de sesión»: los tiempos de cierre automático de sesión; solo el administrador (el API también lo exige).
        path: PATHS.sessionSecurity.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['users.manage']},
        loadComponent: () => import('./dashboard/staff/users/session-security/session-security.component').then(m => m.SessionSecurityComponent)
      },
      {
        // Perfiles: una sola dirección para el administrador y Recursos humanos; el API decide qué ve y qué puede dar cada uno.
        path: PATHS.profiles.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin, ROLE.hr], permissions: ['users.manage', 'attendance.manage']},
        children: [
          {
            path: PATHS.profiles.list.path,
            loadComponent: () => import('./dashboard/staff/users/profiles/profiles.component').then(m => m.ProfilesComponent)
          },
          {
            path: PATHS.profiles.create.path,
            loadComponent: () => import('./dashboard/staff/users/profiles/profile-form.component').then(m => m.ProfileFormComponent)
          },
          {
            path: PATHS.profiles.edit.path,
            loadComponent: () => import('./dashboard/staff/users/profiles/profile-form.component').then(m => m.ProfileFormComponent)
          },
          {
            path: PATHS.profiles.view.path,
            loadComponent: () => import('./dashboard/staff/users/profiles/profile-form.component').then(m => m.ProfileFormComponent)
          },
        ]
      },
      {
        path: PATHS.hr.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.hr, ROLE.admin], permissions: ['attendance.manage']},
        children: [
          {
            path: PATHS.hr.home.path,
            loadComponent: () => import('./dashboard/staff/staff-user/attendance-user/attendance-user.component').then(m => m.AttendanceUserComponent)
          },
          {
            path: PATHS.hr.staff.attendance.list.path,
            loadComponent: () => import('./dashboard/staff/hr-admin/attendace-admin/attendance.component').then(m => m.AttendanceListComponent)
          },
          {
            path: PATHS.hr.staff.attendance.register.path,
            loadComponent: () => import('./dashboard/staff/hr-admin/attendance-register/attendance-register.component').then(m => m.AttendanceRegisterComponent)
          },
          {
            path: PATHS.hr.staff.attendance.manual.path,
            loadComponent: () => import('./dashboard/staff/hr-admin/attendance-manual-list/attendance-manual-list.component').then(m => m.AttendanceManualListComponent)
          },
          {
            path: PATHS.hr.staff.attendance.reports.path,
            loadComponent: () => import('./dashboard/staff/hr-admin/hr-report-attendance-component/hr-report-attendance-component.component').then(m => m.HrReportAttendanceComponentComponent)
          },
        ]
      },
      {
        path: PATHS.staff.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.professor, ROLE.administrative], permissions: ['attendance.view']},
        children: [
          {
            path: PATHS.staff.home.path,
            loadComponent: () => import('./dashboard/staff/staff-user/attendance-user/attendance-user.component').then(m => m.AttendanceUserComponent)
          },
        ]
      },
      {
        // «Dispositivos y sesiones»: where the person has Academical open, to close the sessions they do not recognize. Every staff role.
        path: PATHS.devices.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin, ROLE.administrative, ROLE.professor, ROLE.accounting, ROLE.academic, ROLE.degrees_titles, ROLE.hr, ROLE.dbu_admin, ROLE.dbu]},
        loadComponent: () => import('./dashboard/staff/devices/devices.component').then(m => m.DevicesComponent)
      },
      // Las direcciones de antes (`directivas/...`, de los correos y favoritos ya enviados) llevan a las de los documentos de gestión.
      {path: PATHS.directives.legacyPath, pathMatch: 'full', redirectTo: PATHS.directives.path},
      {path: `${PATHS.directives.legacyPath}/configuracion`, pathMatch: 'full', redirectTo: PATHS.directives.settingsPath},
      {path: `${PATHS.directives.legacyPath}/:id`, pathMatch: 'full', redirectTo: `${PATHS.directives.path}/:id`},
      {path: `${PATHS.directives.legacyPath}/:id/:action`, pathMatch: 'full', redirectTo: `${PATHS.directives.path}/:id/:action`},
      {
        // From «Pendientes» of the SGD, with an expediente: any member of staff may arrive; the screen says who may go on.
        path: PATHS.researchProjectFromSgd.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin, ROLE.administrative, ROLE.professor, ROLE.accounting, ROLE.academic, ROLE.degrees_titles, ROLE.hr, ROLE.dbu_admin, ROLE.dbu]},
        loadComponent: () => import('./dashboard/staff/research-projects/research-project-from-sgd.component').then(m => m.ResearchProjectFromSgdComponent),
      },
      {
        // Research project inscriptions to sign: any member of staff may open the tray; Core (through the API) decides who signs.
        path: PATHS.researchProjectSigning.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin, ROLE.administrative, ROLE.professor, ROLE.accounting, ROLE.academic, ROLE.degrees_titles, ROLE.hr, ROLE.dbu_admin, ROLE.dbu]},
        loadComponent: () => import('./dashboard/staff/research-projects/research-project-signing.component').then(m => m.ResearchProjectSigningComponent),
      },
      {
        // Documentos de gestión con firma digital: los ve quien Core autoriza (el menú y el API lo deciden); cualquier rol del personal puede entrar.
        path: PATHS.directives.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin, ROLE.administrative, ROLE.professor, ROLE.accounting, ROLE.academic, ROLE.degrees_titles, ROLE.hr, ROLE.dbu_admin, ROLE.dbu]},
        children: [
          {
            path: '',
            loadComponent: () => import('./dashboard/staff/directives/directives-list/directives-list.component').then(m => m.DirectivesListComponent)
          },
          {
            path: 'nueva',
            loadComponent: () => import('./dashboard/staff/directives/directive-form/directive-form.component').then(m => m.DirectiveFormComponent)
          },
          // La pantalla se llamaba «Visibilidad de documentos»: los favoritos de antes llevan a la configuración.
          {path: 'visibilidad', pathMatch: 'full', redirectTo: 'configuracion'},
          {
            // La configuración de los documentos (visibilidad, oficinas de la ruta, PDF): solo el administrador del sistema (el API también lo exige).
            path: 'configuracion',
            canActivate: [AuthRoleGuard],
            data: {roles: [ROLE.admin], permissions: ['directives.settings']},
            loadComponent: () => import('./dashboard/staff/directives/directive-settings/directive-settings.component').then(m => m.DirectiveSettingsComponent)
          },
          {
            path: ':id',
            loadComponent: () => import('./dashboard/staff/directives/directive-detail/directive-detail.component').then(m => m.DirectiveDetailComponent)
          },
          {
            path: ':id/corregir',
            loadComponent: () => import('./dashboard/staff/directives/directive-resubmit/directive-resubmit.component').then(m => m.DirectiveResubmitComponent)
          },
          {
            path: ':id/editar',
            loadComponent: () => import('./dashboard/staff/directives/directive-form/directive-form.component').then(m => m.DirectiveFormComponent)
          },
          {
            path: ':id/firmar',
            // Leaving with a signature in progress asks first and cancels it in the signer (see DirectiveSignComponent.canLeave).
            canDeactivate: [(component: {canLeave?: () => boolean | Promise<boolean>} | null) => component?.canLeave?.() ?? true],
            loadComponent: () => import('./dashboard/staff/directives/directive-sign/directive-sign.component').then(m => m.DirectiveSignComponent)
          },
        ]
      },
      {
        path: PATHS.dbu.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.dbu_admin, ROLE.dbu, ROLE.admin], permissions: ['welfare.attend']},
        children: [
          {
            path: '',
            redirectTo: PATHS.dbu.home.path,
            pathMatch: 'full'
          },
          {
            path: PATHS.dbu.queue.path,
            loadComponent: () => import('./dashboard/staff/dbu/dbu-queue/dbu-queue.component').then(m => m.DbuQueueComponent),
          },
          {
            path: PATHS.dbu.config.path,
            loadComponent: () => import('./dashboard/staff/dbu/dbu-config/dbu-config.component').then(m => m.DbuConfigComponent),
            canActivate: [AuthRoleGuard],
            data: {roles: [ROLE.dbu_admin, ROLE.admin], permissions: ['welfare.administer']},
          },
        ]
      },
      {
        path: PATHS.accounting.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.accounting, ROLE.admin], permissions: ['accounting.bank']},
        children: [
          {
            path: '',
            redirectTo: PATHS.accounting.home.path,
            pathMatch: 'full'
          },
          {
            path: PATHS.accounting.bank.incidents.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-incidents/bn-incidents.component').then(m => m.BnIncidentsComponent)
          },
          {
            path: PATHS.accounting.bank.traces.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-traces/bn-traces.component').then(m => m.BnTracesComponent)
          },
          {
            path: PATHS.accounting.bank.files.path,
            loadComponent: () => import('./dashboard/staff/accounting/bn-files/bn-files.component').then(m => m.BnFilesComponent)
          },
        ]
      },
      {
        path: PATHS.academic.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.academic, ROLE.admin], permissions: ['academic.semesters', 'student_card.manage']},
        children: [
          {
            path: PATHS.academic.home.path,
            loadComponent: () => import('./dashboard/staff/staff-user/attendance-user/attendance-user.component').then(m => m.AttendanceUserComponent)
          },
          {
            path: PATHS.academic.semesters.path,
            loadComponent: () => import('./dashboard/staff/academic/semesters/semesters.component').then(m => m.SemestersComponent)
          },
          {
            path: PATHS.academic.cardSettings.path,
            loadComponent: () => import('./dashboard/staff/academic/student-card-settings/student-card-settings.component').then(m => m.StudentCardSettingsComponent)
          },
          {
            path: PATHS.academic.student.card.panel.path,
            loadComponent: () => import('./dashboard/staff/academic/student-cards/student-cards.component').then(m => m.StudentCardsComponent)
          },
          {
            path: PATHS.academic.student.ranking.path,
            loadComponent: () => import('./dashboard/staff/academic/student-ranking/student-ranking.component').then(m => m.StudentRankingComponent)
          },
          {
            path: PATHS.academic.student.approvedAverage.path,
            loadComponent: () => import('./dashboard/staff/academic/approved-average/approved-average.component').then(m => m.ApprovedAverageComponent)
          },
        ]
      },
      {
        path: PATHS.academic.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['student_modules.manage']},
        children: [{
          path: PATHS.academic.studentModules.path,
          loadComponent: () => import('./dashboard/staff/academic/student-modules/student-modules.component').then(m => m.StudentModulesComponent)
        }]
      },
      {
        path: PATHS.interface.path,
        canActivate: [AuthRoleGuard],
        data: {roles: [ROLE.admin], permissions: ['interface.view']},
        children: [{
          path: PATHS.interface.components.path,
          loadComponent: () => import('./dashboard/staff/shared/components-catalog/components-catalog.component').then(m => m.ComponentsCatalogComponent)
        }]
      },
    ]
  },
  {
    path: '**', redirectTo: PATHS.login.staff
  }
];

