import React from 'react';
import { AbsoluteFill, Composition, Sequence } from 'remotion';
import type { Theme, Timeline, TimelineScene, TimelineShot } from '../core/timeline';
import { Background, Captions, DEFAULT_THEME, ProgressBar, SceneImage, SceneTitle, SpotlightVignette, SpotlightZoom, StepBar } from './components';
import { FONT_FAMILY, useFonts } from './fonts';
import { BounceLoop } from './BounceLoop';
import { ChannelBanner, DEFAULT_BRAND, Watermark } from './Branding';
import { DEFAULT_BOUNCE } from '../core/bounce';

export type ShortProps = { timeline: Timeline };

/** Planned shots, or (for timelines made before D-072) the pictures cut evenly. */
function shotsOf(scene: TimelineScene): TimelineShot[] {
  if (scene.shots?.length) return scene.shots;
  const files = scene.images ?? (scene.image ? [scene.image] : []);
  return files.map((file, k) => {
    const from = Math.round((k * scene.durationInFrames) / files.length);
    const to = Math.round(((k + 1) * scene.durationInFrames) / files.length);
    return { file, from, durationInFrames: to - from, move: scene.index * 4 + k, zoom: 1, originX: 50, originY: 50 };
  });
}
export type PosterProps = { title: string; subtitle: string; image?: string; theme?: Theme };

/**
 * Vertical Short: themed background, a moving picture per scene (when the storyboard has one), per-scene
 * titles, burned-in captions and a progress bar. Audio is muxed later by FFmpeg.
 */
export const ShortVideo: React.FC<ShortProps> = ({ timeline }) => {
  useFonts();
  const theme = timeline.theme ?? DEFAULT_THEME;
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, backgroundColor: theme.bg1 }}>
      <Background theme={theme} />
      {timeline.scenes.map((scene) => (
        <Sequence key={scene.id} name={scene.id} from={scene.startFrame} durationInFrames={scene.durationInFrames}>
          <SpotlightZoom spot={scene.spotlight}>
            {shotsOf(scene).map((shot, k) => (
              <Sequence key={k} from={shot.from} durationInFrames={shot.durationInFrames}>
                <SceneImage
                  file={shot.file}
                  index={shot.move}
                  durationInFrames={shot.durationInFrames}
                  hook={scene.index === 0 && k === 0}
                  zoom={shot.zoom}
                  originX={shot.originX}
                  originY={shot.originY}
                  // Planned shots (D-072): hard cuts inside a scene, a short fade only at the scene change.
                  cut={scene.shots?.length && k > 0 ? 'hard' : 'fade'}
                />
              </Sequence>
            ))}
          </SpotlightZoom>
          {scene.spotlight ? <SpotlightVignette spot={scene.spotlight} /> : null}
          <SceneTitle text={scene.onScreenText} durationInFrames={scene.durationInFrames} withImage={!!scene.image} accent={theme.accent} />
        </Sequence>
      ))}
      {timeline.steps ? <StepBar steps={timeline.steps} accent={theme.accent} /> : null}
      <Captions cues={timeline.cues} accent={theme.accent} />
      <ProgressBar color={theme.accent} />
    </AbsoluteFill>
  );
};

/** Cover/poster still for review (Shorts covers are not reliably settable through the API). */
export const Poster: React.FC<PosterProps> = ({ title, subtitle, image, theme }) => {
  useFonts();
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      <Background theme={theme} />
      {image ? <SceneImage file={image} index={0} durationInFrames={1} hook={false} /> : null}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: 90 }}>
        <div style={{ color: 'white', fontWeight: 800, fontSize: 124, lineHeight: 1.05, textAlign: 'center', textShadow: '0 10px 40px rgba(0,0,0,0.5)' }}>
          {title}
        </div>
        {subtitle ? <div style={{ marginTop: 40, color: theme?.accent ?? '#fde047', fontWeight: 600, fontSize: 60, textAlign: 'center' }}>{subtitle}</div> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const DEMO: Timeline = {
  contentId: 'demo',
  format: 'short',
  title: 'Demo',
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 90,
  durationMs: 3000,
  scenes: [{ id: 'demo', index: 0, startFrame: 0, durationInFrames: 90, onScreenText: 'Studio preview' }],
  cues: [],
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Short"
      component={ShortVideo}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={90}
      defaultProps={{ timeline: DEMO }}
      calculateMetadata={({ props }) => ({
        durationInFrames: props.timeline.durationInFrames,
        fps: props.timeline.fps,
        width: props.timeline.width,
        height: props.timeline.height,
      })}
    />
    <Composition
      id="BounceLoop"
      component={BounceLoop}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={DEFAULT_BOUNCE.fps * DEFAULT_BOUNCE.durationSec}
      defaultProps={{ params: DEFAULT_BOUNCE, hook: 'Will it fill the circle?', finish: 'It filled the circle!', hueStart: 200 }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.params.fps * props.params.durationSec), fps: props.params.fps })}
    />
    <Composition id="Poster" component={Poster} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ title: 'Title', subtitle: '' }} />
    <Composition id="ChannelBanner" component={ChannelBanner} width={2560} height={1440} fps={30} durationInFrames={1} defaultProps={DEFAULT_BRAND} />
    <Composition id="Watermark" component={Watermark} width={300} height={300} fps={30} durationInFrames={1} defaultProps={DEFAULT_BRAND} />
  </>
);
