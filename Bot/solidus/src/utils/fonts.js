import { fileURLToPath } from 'node:url';
import { GlobalFonts } from '@napi-rs/canvas';

const FONTS_DIR = fileURLToPath(new URL('../../assets/fonts/', import.meta.url));

// All canvas code asks for "Segoe UI" (Windows). On Linux it is missing and text would be invisible,
// so our copy of Inter (OFL) is registered under that name, one file per weight. Must run before anything is drawn.
if (!GlobalFonts.has('Segoe UI')) {
  for (const weight of ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black']) {
    GlobalFonts.registerFromPath(`${FONTS_DIR}Inter-${weight}.otf`, 'Segoe UI');
  }
  if (!GlobalFonts.has('Segoe UI')) {
    console.warn('[fonts] Nerastas nei Segoe UI, nei Inter – paveiksluose nesimatys teksto.');
  }
}

// Wide display font of the giveaway cards (OFL, licence inside the file).
GlobalFonts.registerFromPath(`${FONTS_DIR}Unbounded.ttf`, 'Unbounded');
