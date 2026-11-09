/** Built-in page content rules; not settings and never stored. */
const SITE_CONTENT = [
  { hosts: ['x.com', 'twitter.com'], selector: '[data-testid="tweetText"]' },
];

/** Returns the site's content selector, matching exact hosts and their subdomains only. */
export function siteContentSelector(hostname: string): string | undefined {
  return SITE_CONTENT.find(({ hosts }) => hosts.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  ))?.selector;
}
