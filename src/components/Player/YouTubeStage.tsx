import React, { forwardRef } from 'react';
import { StyleSheet, View } from 'react-native';
import YoutubePlayer, { type YoutubeIframeRef } from 'react-native-youtube-iframe';
import { color, radius } from '../../theme';

interface YouTubeStageProps {
  videoId: string;
  playing: boolean;
  width: number;
  onReady: () => void;
  onChangeState: (state: string) => void;
}

/**
 * The player itself. The audio is fetched by YouTube on each device — this app
 * only ever tells the player which video and where to be. Nothing is captured,
 * proxied, or re-streamed (PRD §2).
 */
export const YouTubeStage = forwardRef<YoutubeIframeRef, YouTubeStageProps>(function YouTubeStageInner(
  { videoId, playing, width, onReady, onChangeState },
  ref,
) {
  return (
    <View style={[styles.stage, { width, height: (width * 9) / 16 }]}>
      <YoutubePlayer
        ref={ref}
        height={(width * 9) / 16}
        width={width}
        videoId={videoId}
        play={playing}
        onReady={onReady}
        onChangeState={onChangeState}
        initialPlayerParams={{ controls: false, modestbranding: true, rel: false }}
        webViewProps={{
          allowsInlineMediaPlayback: true,
          // Without this, iOS refuses to start playback that the app initiated
          // rather than the user, so a joiner would sit silent until they tapped.
          mediaPlaybackRequiresUserAction: false,
        }}
      />

      {/*
        Swallows taps on the video. YouTube's own surface would otherwise
        pause playback on this device only — the server never hears it, so the
        room plays on and this listener silently falls out of sync. Playback is
        a room-level decision, so it belongs to the room's transport alone.
      */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-only" />
    </View>
  );
});

const styles = StyleSheet.create({
  stage: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: color.panel,
  },
});
