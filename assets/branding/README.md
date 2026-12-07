# Channel branding

Made from code (`src/video/Branding.tsx`) in the same colours and fonts as our Shorts (Inter, Noto Sans Devanagari, Noto Sans Telugu; all OFL 1.1). No stock or AI images are used, so there are no rights to track.

| File | Size | Use |
|---|---|---|
| `channel-banner.png` | 2560x1440, about 3.7 MB | YouTube banner image (max 6 MB). All text is inside the 1546x423 safe area that every device shows. |
| `watermark.png` | 300x300, transparent | Video watermark (YouTube asks for at least 150x150, max 1 MB). |

## Upload (the owner does this in YouTube Studio)

1. YouTube Studio → **Customization** → **Branding**.
2. **Banner image** → Upload → `channel-banner.png` → check the preview for TV/desktop/mobile → Done.
3. **Video watermark** → Upload → `watermark.png` → choose when it shows (e.g. "Entire video") → Done.
4. **Publish** (top right).

## Change the text and render again

Edit `DEFAULT_BRAND` in `src/video/Branding.tsx` (name, handle, tagline, topics, languages, monogram), then:

```powershell
npx.cmd remotion still src/video/index.ts ChannelBanner assets\branding\channel-banner.png
npx.cmd remotion still src/video/index.ts Watermark assets\branding\watermark.png --image-format=png
```
