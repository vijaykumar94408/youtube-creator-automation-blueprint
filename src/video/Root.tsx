import React from 'react';
import { AbsoluteFill, Composition, Sequence } from 'remotion';
import type { Timeline } from '../core/timeline';
import { Background, Captions, ProgressBar, SceneTitle } from './components';
import { FONT_FAMILY, useFonts } from './fonts';

export type ShortProps = { timeline: Timeline };
export type PosterProps = { title: string; subtitle: string };

/** Vertical Short: background, per-scene titles, burned-in captions, progress bar. Audio is muxed later by FFmpeg. */
export const ShortVideo: React.FC<ShortProps> = ({ timeline }) => {
  useFonts();
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, backgroundColor: '#0b1120' }}>
      <Background />
      {timeline.scenes.map((scene) => (
        <Sequence key={scene.id} name={scene.id} from={scene.startFrame} durationInFrames={scene.durationInFrames}>
          <SceneTitle text={scene.onScreenText} durationInFrames={scene.durationInFrames} />
        </Sequence>
      ))}
      <Captions cues={timeline.cues} />
      <ProgressBar />
    </AbsoluteFill>
  );
};

/** Cover/poster still for review (Shorts covers are not reliably settable through the API). */
export const Poster: React.FC<PosterProps> = ({ title, subtitle }) => {
  useFonts();
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      <Background />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', padding: 90 }}>
        <div style={{ color: 'white', fontWeight: 800, fontSize: 124, lineHeight: 1.05, textAlign: 'center', textShadow: '0 10px 40px rgba(0,0,0,0.5)' }}>
          {title}
        </div>
        {subtitle ? <div style={{ marginTop: 40, color: '#fde047', fontWeight: 600, fontSize: 60, textAlign: 'center' }}>{subtitle}</div> : null}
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
    <Composition id="Poster" component={Poster} width={1080} height={1920} fps={30} durationInFrames={1} defaultProps={{ title: 'Title', subtitle: '' }} />
  </>
);
