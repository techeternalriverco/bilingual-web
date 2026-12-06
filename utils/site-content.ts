const X_POST = 'article [dir="auto"][lang]';
const X_POST_UNITS = `${X_POST}, [data-testid="tweetText"]`;
const X_ARTICLE_BODY = '[data-article-body-html]';
const X_ARTICLE_BLOCK = ':is(p,h1,h2,h3,h4,h5,h6,li,blockquote)';
const X_UNITS = [
  X_POST,
  // The captured read view groups its title and body as siblings, unlike a preview card.
  ':has(> [data-article-part="body"]) > [data-article-part="title"]',
  `${X_ARTICLE_BODY} ${X_ARTICLE_BLOCK}:not(${X_ARTICLE_BODY} ${X_ARTICLE_BLOCK} *)`,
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
    postSelector: X_POST_UNITS,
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
