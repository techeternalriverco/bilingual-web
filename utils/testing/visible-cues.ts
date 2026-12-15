import { toBeVisible } from '@testing-library/jest-dom/matchers';

export function visibleCueText(root: ShadowRoot) {
  if (!toBeVisible(root.host).pass) return '';
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = '';
  while (nodes.nextNode()) {
    const parent = nodes.currentNode.parentElement;
    if (parent?.closest('style,[role=status]')) continue;
    if (parent && !toBeVisible(parent).pass) continue;
    text += nodes.currentNode.textContent;
  }
  return text;
}
