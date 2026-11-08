import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { messages } from '@/utils/messages';
import App from './App';

document.title = messages.extensionName;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
