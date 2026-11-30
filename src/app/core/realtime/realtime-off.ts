import { signal } from '@angular/core';
import { EMPTY } from 'rxjs';

import { RealtimeService } from './realtime.service';

/**
 * Para las pruebas de pantallas que se mantienen al día en vivo: sin servidor en vivo no abren canales ni revisan cada pocos segundos, así la prueba no queda esperando
 * un reloj. Hace falta porque el entorno de pruebas es el de desarrollo y trae la clave de Reverb local.
 */
export const realtimeOff = {
  provide: RealtimeService,
  useValue: { enabled: false, status: signal('off'), listen: () => () => undefined, connected: signal(false), reconnected$: EMPTY },
};
