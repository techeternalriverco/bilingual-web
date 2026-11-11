import articleReadView from './x-article.html?raw';

/** Live read-view markup, captured in the Spec and copied without changes. */
export { articleReadView };

/** The same read view appears inside a post on status URLs and alone on article URLs. */
export function articlePage(form: 'status' | 'article') {
  return form === 'status'
    ? `<article data-testid="tweet"><div data-testid="User-Name">Dex Horthy @dexhorthy</div><a href="/dexhorthy/status/2080697380379427275"><time>Nov 11</time></a>${articleReadView}</article>`
    : articleReadView;
}
