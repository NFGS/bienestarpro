import { useContext } from 'react';
import { ModulesContext } from './ModulesContext';
import type { ModulesContextValue } from './ModulesContext';

/** Módulos activos del centro de la sesión (ADR-0019). Solo dentro de `ModulesProvider`. */
export function useModules(): ModulesContextValue {
  const value = useContext(ModulesContext);
  if (value === null) {
    throw new Error('useModules debe usarse dentro de <ModulesProvider>.');
  }
  return value;
}
