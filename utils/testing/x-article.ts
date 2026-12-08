import articleReadView from './x-article.html?raw';

export { articleReadView };

export function articlePage(form: 'status' | 'article') {
  return form === 'status'
    ? `<article data-testid="tweet"><div data-testid="User-Name">Dex Horthy @dexhorthy</div><a href="/dexhorthy/status/2080697380379427275"><time>Nov 11</time></a>${articleReadView}</article>`
    : articleReadView;
}
