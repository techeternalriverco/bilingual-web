import { describe, expect, it } from 'vitest';
import { siteContentRules } from './site-content';

describe('site content', () => {
  it.each(['x.com', 'twitter.com', 'mobile.x.com', 'www.twitter.com'])(
    'limits %s to post text and article read-view units',
    (hostname) => {
      const rule = siteContentRules(hostname)!;
      expect(rule.retranslateChangedText).toBe(true);
      expect(rule.unitSelector).toBe(rule.selector);
      const selectors = rule.selector.split(', ');
      expect(selectors).toEqual(expect.arrayContaining([
        'article [dir="auto"][lang]',
        '[data-testid="tweetText"]',
        '[data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"]',
        '[data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
      ]));
      expect(rule.excludedSelector.split(', ')).toEqual(expect.arrayContaining([
        'article [dir="auto"][lang] button',
        '[data-testid="tweet-text-show-more-link"]',
      ]));
      for (const selector of [rule.selector, rule.unitSelector, rule.excludedSelector]) {
        expect(selector).not.toMatch(/\.|\[\s*class\b/i);
      }
    },
  );

  it.each(['notx.com', 'x.com.example.org', 'example.com', 'twitter.co'])(
    'leaves %s unrestricted',
    (hostname) => {
      expect(siteContentRules(hostname)).toBeUndefined();
    },
  );
});
