const source = 'bilingual-web-youtube-captions';
export function inspectionEvent(token: string) {
  return `${source}:pending:${token}`;
}
export function send(message: object) {
  window.postMessage({ source, ...message }, location.origin);
}
export function isCaptionMessage(event: MessageEvent) {
  return (
    event.source === window && event.origin === location.origin && event.data?.source === source
  );
}
