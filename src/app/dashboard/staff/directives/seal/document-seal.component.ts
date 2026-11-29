import { Component, computed, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { DocumentSealState } from './document-seal.state';
import { SealRulesEditorComponent } from './seal-rules-editor.component';
import { SealThumbnailsComponent } from './seal-thumbnails.component';
import { baseText, rulesCountText, SHEET_PLACE_OPTIONS, sheetPlaceText } from './seal.util';

let panels = 0;

/**
 * «Hoja de firmas y sellado» de un documento: viene de su tipo y se puede ajustar solo para este. Si la hoja reemplaza una página del PDF, aquí se
 * confirma. Lo usan el formulario del documento y «Corregir y reenviar».
 */
@Component({
  selector: 'app-document-seal',
  imports: [FormsModule, ButtonModule, CheckboxModule, InputNumberModule, MessageModule, SelectButtonModule, SkeletonModule, TagModule, ToggleSwitchModule, SealRulesEditorComponent, SealThumbnailsComponent],
  templateUrl: './document-seal.component.html',
  styleUrl: './document-seal.component.css',
})
export class DocumentSealComponent {
  readonly state = input.required<DocumentSealState>();
  /** Se intentó enviar sin confirmar la página. */
  readonly showError = input(false);

  readonly id = `document-seal-${panels++}`;
  readonly places = SHEET_PLACE_OPTIONS;
  readonly adjustOptions = [{ label: 'Como el tipo', value: false }, { label: 'Ajustar para este documento', value: true }];
  readonly summary = computed<string[]>(() => {
    const values = this.state().effective();

    return values ? [sheetPlaceText(values), `Demás páginas: ${baseText(values.layout)}`, rulesCountText(values.rules.length)] : [];
  });
}
