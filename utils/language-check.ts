import { browser } from 'wxt/browser';

export interface DetectedLanguage {
  /** BCP 47 code, or empty when nothing was detected. */
  language: string;
  reliable: boolean;
}

/** Detects a paragraph's language. Injected so tests never need the real API. */
export interface LanguageDetector {
  detect(text: string): Promise<DetectedLanguage>;
}

/** The default detector: `chrome.i18n.detectLanguage`, taking its top language. */
export const chromeLanguageDetector: LanguageDetector = {
  async detect(text) {
    const result = await browser.i18n.detectLanguage(text);
    const top = result.languages[0];
    return { language: top?.language ?? '', reliable: result.isReliable && top !== undefined };
  },
};

// Chinese compares by script, not the primary subtag. See docs/behavior.md.
const CHINESE_MATCHES: Record<string, string[]> = {
  'zh-tw': ['zh-tw', 'zh-hant'],
  'zh-cn': ['zh', 'zh-cn', 'zh-hans'],
};

function primarySubtag(code: string): string {
  return code.split('-')[0] ?? '';
}

/** Whether a detected language counts as the target language. */
export function matchesTargetLanguage(detected: string, target: string): boolean {
  const d = detected.toLowerCase();
  const t = target.toLowerCase();
  const chinese = CHINESE_MATCHES[t];
  if (chinese) return chinese.includes(d);
  return primarySubtag(d) === primarySubtag(t);
}

/** True only when detection is reliable and matches the target; otherwise the paragraph is translated. */
export async function isInTargetLanguage(
  detector: LanguageDetector,
  text: string,
  target: string,
): Promise<boolean> {
  try {
    const detected = await detector.detect(text);
    return detected.reliable && matchesTargetLanguage(detected.language, target);
  } catch {
    return false;
  }
}
