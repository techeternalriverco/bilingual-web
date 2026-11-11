import { describe, expect, it } from 'vitest';
import { siteContentRules } from './site-content';

describe('site content', () => {
  it.each(['x.com', 'twitter.com', 'mobile.x.com', 'www.twitter.com'])(
    'limits %s to post text',
    (hostname) => {
      expect(siteContentRules(hostname)).toMatchObject({
        selector: '[data-testid="tweetText"]',
        unitSelector: '[data-testid="tweetText"]',
        excludedSelector: '[data-testid="tweet-text-show-more-link"]',
        retranslateChangedText: true,
      });
    },
  );

  it.each(['notx.com', 'x.com.example.org', 'example.com', 'twitter.co'])(
    'leaves %s unrestricted',
    (hostname) => {
      expect(siteContentRules(hostname)).toBeUndefined();
    },
  );
});
