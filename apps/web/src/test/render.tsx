import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import ModulesProvider from '../modules/ModulesProvider';

/** Pinta `ui` dentro de `ModulesProvider`, como en la aplicación (con sesión salvo que `token` sea `null`). */
export function renderWithModules(ui: ReactElement, token: string | null = 'token') {
  return render(<ModulesProvider token={token}>{ui}</ModulesProvider>);
}
