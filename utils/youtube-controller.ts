import { type CaptionCue, parseCaptions } from './youtube-captions';
import { isCaptionMessage, send } from './youtube-channel';
import { type Track, videoId } from './youtube-interceptor';

type Action = 'getCaptionState' | 'requestEnglishCaptions';
interface Inspection {
  track?: Track;
  payload?: unknown;
  hasBufferedPayload?: boolean;
  reason?: string;
}
export function createCaptionController(signal: AbortSignal) {
  let track: Track | null = null;
  let cues: CaptionCue[] = [];
  function inspect(action: Action, id: string) {
    return new Promise<Inspection>((resolve) => {
      const token = crypto.randomUUID();
      let timer = setTimeout(() => finish({ reason: 'player-unavailable' }), 1000);
      function finish(result: Inspection) {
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
    const info = id ? await inspect('getCaptionState', id) : null;
    return { videoId: id, hasBufferedPayload: info?.hasBufferedPayload === true, track, cues };
  }
  async function requestEnglishCaptions() {
    const id = videoId();
    if (!id) return { status: 'unavailable', videoId: id, reason: 'unsupported-page' };
    const info = await inspect('requestEnglishCaptions', id);
    if (!info.track) return { status: 'unavailable', videoId: id, reason: info.reason };
    track = info.track;
    cues = parseCaptions(info.payload, track.kind);
    return { status: 'ready', videoId: id, track, cues };
  }
  if (window.top === window && location.origin === 'https://www.youtube.com') {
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
