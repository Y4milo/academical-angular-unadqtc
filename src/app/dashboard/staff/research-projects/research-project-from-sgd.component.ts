import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageModule } from 'primeng/message';
import { PageHeaderComponent } from '../../../core/components/page-header.component';
import { PATHS } from '../../../core/constants/app-paths.constants';
import { LoginService } from '../../../services/login.service';
import { canManageInscriptions } from './research-project-permissions';

/**
 * Where the SGD sends the office from «Pendientes», with the number and the year of an expediente or, for an internal document, with the row of it
 * (`documento`). Its address is a contract with the SGD: the screens
 * behind it may move. Whoever may register goes on to the new inscription; anyone else is told why, instead of landing on their start screen.
 */
@Component({
  selector: 'app-research-project-from-sgd',
  imports: [MessageModule, PageHeaderComponent],
  template: `
    @if (refused()) {
      <app-page-header title="Generar inscripción" [subtitle]="document ? 'Documento interno del SGD' : expediente ? 'Expediente ' + expediente + '-' + year + ' del SGD' : ''" />
      <p-message severity="warn">Tu cuenta no puede registrar inscripciones. Pide el permiso a la Oficina de Tecnologías de la Información (OTI).</p-message>
    }
  `,
})
export class ResearchProjectFromSgdComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly loginService = inject(LoginService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;

  readonly expediente = this.query.get('expediente');
  readonly year = this.query.get('anio');
  readonly document = this.query.get('documento');
  readonly refused = signal(false);

  ngOnInit(): void {
    if (!canManageInscriptions(this.loginService.getUser())) {
      this.refused.set(true);

      return;
    }
    const { path, researchProjects } = PATHS.degreesTitles;
    this.router.navigate(['/', path, researchProjects.path, researchProjects.newPath], { queryParams: this.document ? { documento: this.document } : { expediente: this.expediente, anio: this.year }, replaceUrl: true });
  }
}
