import type { ConductorKind } from './types';

export interface ConductorStyle {
  name: string;
  short: string;
  color: string;
  /** Andra färgen för randig ledare (gul/grön skyddsjord). */
  stripe?: string;
}

/** Färgkodning enligt SS-EN 60446 / svensk praxis. */
export const CONDUCTORS: Record<ConductorKind, ConductorStyle> = {
  L: { name: 'Fas (L)', short: 'L', color: '#8b5a2b' },
  N: { name: 'Nolla (N)', short: 'N', color: '#1f6feb' },
  PE: { name: 'Skyddsjord (PE)', short: 'PE', color: '#e5c100', stripe: '#1e9e48' },
  SW: { name: 'Tändtråd', short: 'Tt', color: '#111111' },
};

export const CONDUCTOR_ORDER: ConductorKind[] = ['L', 'N', 'PE', 'SW'];
