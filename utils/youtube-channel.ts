const source = 'bilingual-web-youtube-captions';
export function send(message: object) {
  window.postMessage({ source, ...message }, location.origin);
}
export function isCaptionMessage(event: MessageEvent) {
  return (
    event.source === window && event.origin === location.origin && event.data?.source === source
  );
}
