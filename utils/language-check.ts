import { browser } from 'wxt/browser';

export interface DetectedLanguage {
  language: string;
  reliable: boolean;
}

export interface LanguageDetector {
  detect(text: string): Promise<DetectedLanguage>;
}

export const chromeLanguageDetector: LanguageDetector = {
  async detect(text) {
    const result = await browser.i18n.detectLanguage(text);
    const top = result.languages[0];
    return { language: top?.language ?? '', reliable: result.isReliable && top !== undefined };
  },
};

const CHINESE_MATCHES: Record<string, string[]> = {
  'zh-tw': ['zh-tw', 'zh-hant'],
  'zh-cn': ['zh', 'zh-cn', 'zh-hans'],
};

function primarySubtag(code: string): string {
  return code.split('-')[0] ?? '';
}

export function matchesTargetLanguage(detected: string, target: string): boolean {
  const d = detected.toLowerCase();
  const t = target.toLowerCase();
  const chinese = CHINESE_MATCHES[t];
  if (chinese) return chinese.includes(d);
  return primarySubtag(d) === primarySubtag(t);
}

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
