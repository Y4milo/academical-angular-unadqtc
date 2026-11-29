import { Component, computed, input, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { AppLucideIconComponent } from '../../../../../core/components/lucide-icon/lucide-icon.component';
import { SealRulesEditorComponent } from '../../seal/seal-rules-editor.component';
import { SealThumbnailsComponent } from '../../seal/seal-thumbnails.component';
import { CONTENT_LEVEL_OPTIONS } from '../../seal/seal.util';
import { SealScopeComponent } from './seal-scope.component';
import { SealSettingsStore } from './seal-settings.store';

/** El PDF de ejemplo de las miniaturas: 28 páginas, 6 horizontales y carátulas al inicio y al final. */
export const SAMPLE_PDF = { pages: 28, landscape: [12, 18, 19, 20, 24, 25], covers: [1, 2, 4, 27, 28] };

/** La pestaña «Sellado del PDF»: las reglas del QR por página, cómo queda un PDF de ejemplo y el contenido que acompaña al QR. */
@Component({
  selector: 'app-seal-rules-tab',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, CardModule, MessageModule, SelectModule, TagModule, ToggleSwitchModule, SealRulesEditorComponent, SealScopeComponent, SealThumbnailsComponent],
  templateUrl: './seal-rules-tab.component.html',
  styleUrl: './seal-tab.css',
})
export class SealRulesTabComponent {
  readonly store = input.required<SealSettingsStore>();

  readonly editor = viewChild(SealRulesEditorComponent);
  readonly sample = SAMPLE_PDF;
  readonly levels = CONTENT_LEVEL_OPTIONS;
  readonly values = computed(() => this.store().current());
  readonly replacedPage = computed(() => {
    const values = this.values();

    return values && values.sheet && values.sheet_pos === 'replace' ? values.sheet_page : null;
  });
  readonly maxRules = computed(() => this.store().saved()?.max_rules ?? 20);
}
