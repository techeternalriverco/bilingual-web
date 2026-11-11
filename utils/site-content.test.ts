import { describe, expect, it } from 'vitest';
import { siteContentRules } from './site-content';

describe('site content', () => {
  it.each(['x.com', 'twitter.com', 'mobile.x.com', 'www.twitter.com'])(
    'limits %s to post text and article read-view units',
    (hostname) => {
      expect(siteContentRules(hostname)).toMatchObject({
        selector: '[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
        unitSelector: '[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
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
