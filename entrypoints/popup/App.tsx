import { browser } from 'wxt/browser';
import { messages } from '@/utils/messages';

const optionsUrl = browser.runtime.getURL('/options.html');

export default function App() {
  return (
    <main>
      <a href={optionsUrl} target="_blank" rel="noreferrer">
        {messages.settingsLink}
      </a>
    </main>
  );
}
