import { hasCaptionOwner } from '@/utils/youtube-channel';
import { startPlayerBridge } from '@/utils/youtube-player';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: false,
  main() {
    if (window.top !== window || location.origin !== 'https://www.youtube.com') return;
    if (document.readyState !== 'loading' && !hasCaptionOwner()) return;
    startPlayerBridge(new AbortController());
  },
});
