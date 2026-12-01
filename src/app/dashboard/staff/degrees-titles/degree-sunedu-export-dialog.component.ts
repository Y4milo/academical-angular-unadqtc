import {Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {DataViewModule} from 'primeng/dataview';
import {DialogModule} from 'primeng/dialog';
import {MessageModule} from 'primeng/message';
import {SkeletonModule} from 'primeng/skeleton';
import {TimelineModule} from 'primeng/timeline';
import {TooltipModule} from 'primeng/tooltip';
import {NotificationService} from '../../../services/notification.service';
import {AppLucideIconComponent} from '../../../core/components/lucide-icon/lucide-icon.component';
import {DegreeSuneduExportCheck, DegreesTitlesService} from '../../../services/degrees-titles.service';

/** What the person asked to fix from the dialog: the record of that call, found by its document. */
export interface SuneduExportReviewRequest {
  callId: number;
  search: string;
}

/**
 * «Exportar a SUNEDU»: the same dialog from Convocatorias and from the Padrón. It reads the check from the API
 * (what blocks the export, who misses data with the diploma rules, earlier exports) and never downloads blindly.
 */
@Component({
  selector: 'app-degree-sunedu-export-dialog',
  imports: [AppLucideIconComponent, ButtonModule, CardModule, DataViewModule, DatePipe, DialogModule, MessageModule, SkeletonModule, TimelineModule, TooltipModule],
  templateUrl: './degree-sunedu-export-dialog.component.html',
  styleUrl: './degree-sunedu-export-dialog.component.css',
})
export class DegreeSuneduExportDialogComponent implements OnChanges {
  @Input() callId: number | null = null;
  @Input() visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  /** The person chose «Completar» on a record: the parent takes them to that record in the padrón. */
  @Output() review = new EventEmitter<SuneduExportReviewRequest>();
  /** A new Excel was generated: the call is now exported and its counter went up, so the parent refreshes its list. */
  @Output() exported = new EventEmitter<void>();

  readonly loading = signal(false);
  readonly error = signal(false);
  readonly check = signal<DegreeSuneduExportCheck | null>(null);
  readonly generating = signal(false);
  readonly downloadingId = signal<number | null>(null);

  constructor(private service: DegreesTitlesService, private notifications: NotificationService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['visible'] || changes['callId']) && this.visible && this.callId) {
      this.load();
    }
  }

  load(): void {
    if (!this.callId) return;
    this.loading.set(true);
    this.error.set(false);
    this.check.set(null);
    this.service.getSuneduExportCheck(this.callId).subscribe({
      next: response => {
        this.check.set(response.payload.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Generates a new file and downloads it right away; the history keeps it for later downloads. */
  generate(): void {
    if (!this.callId || this.generating()) return;
    this.generating.set(true);
    this.service.generateSuneduExport(this.callId).subscribe({
      next: response => {
        const data = response.payload.data;
        this.check.set(data);
        this.generating.set(false);
        this.notifications.notifyApiData(response);
        this.exported.emit();
        if (data.generated_export_id) this.download(data.generated_export_id);
      },
      error: error => {
        this.generating.set(false);
        this.notifications.notifyApiData(error);
        this.load();
      },
    });
  }

  download(exportId: number): void {
    const callId = this.callId;
    const file = this.check()?.exports.find(item => item.id === exportId);
    if (!callId || this.downloadingId() !== null) return;
    this.downloadingId.set(exportId);
    this.service.downloadSuneduExport(callId, exportId).subscribe({
      next: blob => {
        this.downloadingId.set(null);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = file?.file_name ?? `SUNEDU_${exportId}.xlsx`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.downloadingId.set(null);
        this.notifications.error('Archivo no disponible', 'No se pudo descargar el archivo. Genere una nueva exportación.');
        this.load();
      },
    });
  }

  close(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  completeRecord(record: DegreeSuneduExportCheck['incomplete'][number]): void {
    if (!this.callId) return;
    this.review.emit({callId: this.callId, search: record.document_number ?? record.full_name});
    this.close();
  }

  /** The reasons that block the export besides missing data, which the list below already shows. */
  otherReasons(check: DegreeSuneduExportCheck): string[] {
    return check.blocked_reasons.filter(reason => !reason.startsWith('Complete los datos'));
  }
}
