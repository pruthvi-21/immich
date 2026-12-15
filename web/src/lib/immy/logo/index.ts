// Immy: our logo in place of Immich's, set once at start through @immich/ui's logoManager.
import type { LogoSet } from '@immich/ui';
import icon from './immy-icon.svg';
import inlineDark from './immy-inline-dark.svg';
import inlineLight from './immy-inline-light.svg';

const inline = { light: inlineLight, dark: inlineDark };

export const immyLogos: LogoSet = { stacked: inline, unstacked: inline, stacked_futo: inline, icon };
