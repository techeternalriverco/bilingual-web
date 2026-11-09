import { describe, expect, it } from 'vitest';
import { siteContentSelector } from './site-content';

describe('site content', () => {
  it.each(['x.com', 'twitter.com', 'mobile.x.com', 'www.twitter.com'])(
    'limits %s to post text',
    (hostname) => {
      expect(siteContentSelector(hostname)).toBe('[data-testid="tweetText"]');
    },
  );

  it.each(['notx.com', 'x.com.example.org', 'example.com', 'twitter.co'])(
    'leaves %s unrestricted',
    (hostname) => {
      expect(siteContentSelector(hostname)).toBeUndefined();
    },
  );
});
