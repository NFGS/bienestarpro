import { createContext } from 'react';
import type { ModuleKey, MyModule } from '../lib/api';

/** Un `403 MODULE_DISABLED` que la pantalla todavía no resolvió con la lista recargada. */
export interface ModuleDisabledInfo {
  /** Clave del módulo inactivo. */
  key: string;
  /** Mensaje del servidor: «El módulo «<nombre>» no está activo para tu centro.» */
  message: string;
}

export interface ModulesContextValue {
  /** Centro de la sesión; `null` para quien no pertenece a ninguno (superadmin regional). */
  centerId: string | null;
  /** Módulos del centro tal como los respondió el servidor (vacío si falló la carga). */
  modules: readonly MyModule[];
  /** La lista se cargó bien (y la última carga no falló). */
  ready: boolean;
  /** Hay una carga en curso (la primera, un reintento o una recarga silenciosa). */
  loading: boolean;
  /** Mensaje en español si la última carga falló; con error solo queda el núcleo. */
  error: string | null;
  /** ¿Está activo el módulo para el centro? El núcleo siempre; con la carga fallida, nada más. */
  isEnabled: (key: ModuleKey) => boolean;
  /** Nombre del módulo en español, o `null` si no se conoce. */
  nameOf: (key: string) => string | null;
  /** Vuelve a pedir la lista al servidor (sin vaciar la pantalla). */
  reload: () => void;
  /** Último `MODULE_DISABLED` recibido que sigue sin resolverse (ver `ModulesProvider`). */
  disabledModule: ModuleDisabledInfo | null;
  dismissDisabledModule: () => void;
}

export const ModulesContext = createContext<ModulesContextValue | null>(null);
