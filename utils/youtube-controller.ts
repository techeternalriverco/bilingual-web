import { type CaptionCue, parseCaptions } from './youtube-captions';
import { inspectionEvent, isCaptionMessage, send } from './youtube-channel';
import type { Track } from './youtube-interceptor';
import { watchVideo } from './youtube-navigation';

type Action = 'getCaptionState' | 'requestEnglishCaptions';
interface Inspection {
  track?: Track;
  payload?: unknown;
  hasBufferedPayload?: boolean;
  reason?: string;
}
export function createCaptionController(signal: AbortSignal, onReset?: () => void) {
  let track: Track | null = null;
  let cues: CaptionCue[] = [];
  const pending = new Set<() => void>();
  let generation = 0;
  function reset() {
    generation++;
    track = null;
    cues = [];
    for (const abort of pending) abort();
    onReset?.();
  }
  const videoId = watchVideo(signal, reset);
  function inspect(action: Action, id: string) {
    return new Promise<Inspection>((resolve) => {
      const token = crypto.randomUUID();
      let timer = setTimeout(() => finish({ reason: 'player-unavailable' }), 1000);
      function abort() {
        finish({ reason: 'aborted' });
      }
      pending.add(abort);
      function confirm(event: Event) {
        event.preventDefault();
      }
      window.addEventListener(inspectionEvent(token), confirm, { signal, once: true });
      function finish(result: Inspection) {
        pending.delete(abort);
        window.removeEventListener(inspectionEvent(token), confirm);
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        resolve(result);
      }
      function receive(event: MessageEvent) {
        if (
          !isCaptionMessage(event) ||
          event.data.kind !== 'inspection' ||
          event.data.token !== token ||
          event.data.id !== id
        )
          return;
        if (event.data.waiting) {
          clearTimeout(timer);
          timer = setTimeout(() => finish({ reason: 'timeout' }), 5500);
          return;
        }
        finish(event.data);
      }
      window.addEventListener('message', receive, { signal });
      send({ kind: 'inspect', action, token, id });
    });
  }
  async function getCaptionState() {
    const id = videoId();
    const version = generation;
    const info = id && !signal.aborted ? await inspect('getCaptionState', id) : null;
    const now = videoId();
    if (generation !== version) return { videoId: now, hasBufferedPayload: false, track, cues };
    return { videoId: id, hasBufferedPayload: info?.hasBufferedPayload === true, track, cues };
  }
  async function requestEnglishCaptions() {
    const id = videoId();
    if (signal.aborted) return { status: 'unavailable', videoId: id, reason: 'aborted' };
    if (!id) return { status: 'unavailable', videoId: id, reason: 'unsupported-page' };
    const version = generation;
    const info = await inspect('requestEnglishCaptions', id);
    if (videoId() !== id || generation !== version)
      return { status: 'unavailable', videoId: id, reason: 'aborted' };
    if (!info.track) return { status: 'unavailable', videoId: id, reason: info.reason };
    track = info.track;
    cues = parseCaptions(info.payload, track.kind);
    return { status: 'ready', videoId: id, track, cues };
  }
  if (window.top === window && location.origin === 'https://www.youtube.com') {
    function disconnect() {
      reset();
      send({ kind: 'disconnect' });
    }
    if (signal.aborted) disconnect();
    else signal.addEventListener('abort', disconnect, { once: true });
    window.addEventListener(
      'message',
      async (event) => {
        if (!isCaptionMessage(event)) return;
        const { kind, requestId, action } = event.data;
        if (
          kind !== 'request' ||
          typeof requestId !== 'string' ||
          (action !== 'getCaptionState' && action !== 'requestEnglishCaptions')
        )
          return;
        const result = await (action === 'getCaptionState'
          ? getCaptionState()
          : requestEnglishCaptions());
        send({ kind: 'response', requestId, action, result });
      },
      { signal },
    );
  }
  return { getCaptionState, requestEnglishCaptions };
}
