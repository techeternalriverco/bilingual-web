// Plain TypeScript only: the content script must not add a UI framework to host pages.
export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  main() {},
});
