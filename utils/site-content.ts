/** Built-in page content rules; not settings and never stored. */
const SITE_CONTENT = [
  {
    hosts: ['x.com', 'twitter.com'],
    selector: '[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
    unitSelector: '[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
    excludedSelector: '[data-testid="tweet-text-show-more-link"]',
    retranslateChangedText: true,
  },
];

/** Returns the site's content rules, matching exact hosts and their subdomains only. */
export function siteContentRules(hostname: string) {
  return SITE_CONTENT.find(({ hosts }) => hosts.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  ));
}
