import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
// All fonts: SIL Open Font License 1.1 (commercial use allowed). Bundled locally, so no network is needed.
// Inter for Latin; Noto Sans Devanagari (Hindi) and Noto Sans Telugu as per-glyph fallbacks (D-028, D-049).
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css'; // captions (fontWeight 900, D-066)
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/800.css';
import '@fontsource/noto-sans-devanagari/900.css';
import '@fontsource/noto-sans-telugu/600.css';
import '@fontsource/noto-sans-telugu/800.css';
import '@fontsource/noto-sans-telugu/900.css';

export const FONT_FAMILY = "'Inter', 'Noto Sans Devanagari', 'Noto Sans Telugu', sans-serif";

/** Hold the render until every font is loaded, so no frame uses a fallback font or shows empty boxes. */
export function useFonts(): void {
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    const loads = ['900', '800', '600'].flatMap((w) => [
      document.fonts.load(`${w} 60px 'Inter'`),
      document.fonts.load(`${w} 60px 'Noto Sans Devanagari'`, 'नमस्ते'),
      document.fonts.load(`${w} 60px 'Noto Sans Telugu'`, 'నమస్కారం'),
    ]);
    Promise.all(loads)
      .catch(() => undefined)
      .finally(() => continueRender(handle));
  }, [handle]);
}
