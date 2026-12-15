import { hasCaptionOwner, inspectionEvent, isCaptionMessage, send } from './youtube-channel';
import { interceptCaptions } from './youtube-interceptor';
import { relayHistory } from './youtube-navigation';
import { type CaptionTrack, selectEnglishTrack } from './youtube-tracks';

interface Player extends HTMLElement {
  getVideoData?(): { video_id?: string };
  getOption?(module: string, key: string): CaptionTrack[] | undefined;
  loadModule?(name: string): void;
  setOption?(module: string, option: string, track: CaptionTrack): void;
  getPlayerResponse?(): {
    videoDetails?: { videoId?: string };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrack[] } };
  };
}

function readMetadata<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

export function startPlayerBridge(lifetime: AbortController) {
  if (lifetime.signal.aborted) return;
  try {
    installPlayerBridge(lifetime);
  } catch {
    lifetime.abort();
  }
}

function installPlayerBridge(lifetime: AbortController) {
  const { signal } = lifetime;
  const probe = 'bilingual-web-youtube-bridge-live';
  if (!window.dispatchEvent(new Event(probe, { cancelable: true }))) return;
  window.addEventListener(probe, (event) => event.preventDefault(), { signal });
  const waiting = new Map<string, { check: () => void; timer: ReturnType<typeof setTimeout> }>();
  function cancel(token: string) {
    clearTimeout(waiting.get(token)?.timer);
    waiting.delete(token);
  }
  relayHistory(signal);
  function clearWaits() {
    for (const token of waiting.keys()) cancel(token);
  }
  signal.addEventListener('abort', clearWaits);
  const buffer = interceptCaptions(
    signal,
    () => {
      for (const item of waiting.values()) item.check();
    },
    clearWaits,
  );
  window.addEventListener(
    'message',
    (event) => {
      if (!isCaptionMessage(event)) return;
      const { kind, token, id, action } = event.data;
      if (kind === 'disconnect' && !hasCaptionOwner()) return lifetime.abort();
      if (typeof token !== 'string' || kind !== 'inspect' || !id || id !== buffer.current()) return;
      if (window.dispatchEvent(new Event(inspectionEvent(token), { cancelable: true }))) return;
      function reply(result: object) {
        send({ kind: 'inspection', token, id, ...result });
      }
      if (action === 'getCaptionState') return reply({ hasBufferedPayload: buffer.hasPayload() });
      if (action !== 'requestEnglishCaptions') return;
      const player = document.getElementById('movie_player') as Player | null;
      try {
        const response = readMetadata(() => player?.getPlayerResponse?.());
        const current = readMetadata(() => player?.getVideoData?.()?.video_id);
        const responseId = response?.videoDetails?.videoId;
        if (!player || (current && current !== id) || (responseId && responseId !== id))
          return reply({ reason: 'player-unavailable' });
        const listed = response?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        let live: CaptionTrack[] | undefined;
        try {
          live = player.getOption?.('captions', 'tracklist');
        } catch {
          if (!Array.isArray(listed)) return reply({ reason: 'player-unavailable' });
        }
        if (!response && !Array.isArray(live)) return reply({ reason: 'player-unavailable' });
        const selection = selectEnglishTrack([
          ...(listed ?? []),
          ...(Array.isArray(live) ? live : []),
        ]);
        if (selection.kind === 'unavailable') return reply({ reason: 'no-english-track' });
        const track = { languageCode: selection.track.languageCode, kind: selection.kind };
        function deliver() {
          const payload = buffer.get(track);
          if (!payload) return false;
          cancel(token);
          reply({ track, payload });
          return true;
        }
        if (deliver()) return;
        if (!player?.setOption) return reply({ reason: 'player-unavailable' });
        cancel(token);
        waiting.set(token, {
          check: deliver,
          timer: setTimeout(() => {
            cancel(token);
            reply({ reason: 'timeout' });
          }, 5000),
        });
        reply({ waiting: true });
        player.loadModule?.('captions');
        player.setOption('captions', 'track', selection.track);
      } catch {
        cancel(token);
        reply({ reason: 'player-unavailable' });
      }
    },
    { signal },
  );
}
