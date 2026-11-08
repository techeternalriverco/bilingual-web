// Plain TypeScript only: the content script must not add a UI framework to host pages.
export default defineContentScript({
  // Page translation arrives in a later Spec, which widens these matches. Until then the
  // script only matches the existing OpenRouter host permission, so it adds no install warning.
  matches: ['https://openrouter.ai/*'],
  main() {},
});
