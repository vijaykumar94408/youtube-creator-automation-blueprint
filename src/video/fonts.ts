import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
// Inter, SIL Open Font License 1.1 (commercial use allowed). Bundled locally — no network needed.
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';

export const FONT_FAMILY = "'Inter', sans-serif";

/** Hold the render until the fonts are loaded, so no frame uses a fallback font. */
export function useFonts(): void {
  const [handle] = useState(() => delayRender('Loading Inter font'));
  useEffect(() => {
    Promise.all([document.fonts.load("800 100px 'Inter'"), document.fonts.load("600 60px 'Inter'")])
      .catch(() => undefined)
      .finally(() => continueRender(handle));
  }, [handle]);
}
