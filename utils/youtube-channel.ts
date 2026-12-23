const source = 'bilingual-web-youtube-captions';
export const ownerEvent = `${source}:owner`;
export function hasCaptionOwner() {
  return !window.dispatchEvent(new Event(ownerEvent, { cancelable: true }));
}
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
