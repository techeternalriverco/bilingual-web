const X_POST = 'article [dir="auto"][lang]';
const X_UNITS = [
  X_POST,
  '[data-testid="tweetText"]',
  '[data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"]',
  '[data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)',
].join(', ');

/** Built-in page content rules; not settings and never stored. */
const SITE_CONTENT = [
  {
    hosts: ['x.com', 'twitter.com'],
    selector: X_UNITS,
    unitSelector: X_UNITS,
    excludedSelector: `${X_POST} button, [data-testid="tweet-text-show-more-link"]`,
    retranslateChangedText: true,
  },
];

/** Returns the site's content rules, matching exact hosts and their subdomains only. */
export function siteContentRules(hostname: string) {
  return SITE_CONTENT.find(({ hosts }) => hosts.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  ));
}
