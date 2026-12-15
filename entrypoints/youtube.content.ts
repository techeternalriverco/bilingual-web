import { interceptCaptions } from '@/utils/youtube-interceptor';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: false,
  main() {
    interceptCaptions(new AbortController().signal);
  },
});
