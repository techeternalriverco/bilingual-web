import { startPlayerBridge } from '@/utils/youtube-player';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: false,
  main() {
    startPlayerBridge(new AbortController());
  },
});
