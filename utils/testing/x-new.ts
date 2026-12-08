import newXArticleStatus from './x-new-article.html?raw';
import newXParagraphs from './x-new-paragraphs.html?raw';

export { default as newXStatus } from './x-new-status.html?raw';
export { default as newXTimeline } from './x-new-timeline.html?raw';

/** Loads the captured post, restoring the whitespace style stripped from the live fixture. */
export function loadNewXParagraphs(): HTMLElement {
  document.body.innerHTML = newXParagraphs;
  const post = document.querySelector<HTMLElement>('article [dir="auto"][lang]')!;
  post.style.whiteSpace = 'pre-wrap';
  return post;
}

/** Reuses the captured read view without its enclosing post for the standalone URL. */
export function newXArticlePage(form: 'status' | 'article') {
  if (form === 'status') return newXArticleStatus;
  const template = document.createElement('template');
  template.innerHTML = newXArticleStatus;
  const readView = template.content.querySelector('[data-article-part="body"]')!.parentElement!;
  return `<main>${readView.outerHTML}</main>`;
}
