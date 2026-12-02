// ============================================================================
// REJESTR MODUŁÓW PRZEDMIOTOWYCH (MODULE REGISTRY)
// Aby dodać nowy dział (np. Geometria, Przyroda, Język angielski),
// utwórz plik w js/modules/ i dopisz go do tablicy MODULES poniżej.
// ============================================================================

import { clockModule } from './clock.js';
import { mathModule } from './math.js';
import { orthographyModule } from './orthography.js';
import { flagsLogosModule } from './flagsLogos.js';
import { mixModule } from './mix.js';

export const MODULES = [
  clockModule,
  mathModule,
  orthographyModule,
  flagsLogosModule
];

// If mix.js is imported before registry.js (cyclic ESM dependency), mixModule
// is still in TDZ during registry.js evaluation; defer push until microtask.
try {
  MODULES.push(mixModule);
} catch {
  queueMicrotask(() => {
    if (!MODULES.includes(mixModule)) {
      MODULES.push(mixModule);
    }
  });
}

export function getModuleById(id) {
  return MODULES.find(m => m.id === id) || MODULES[0];
}
