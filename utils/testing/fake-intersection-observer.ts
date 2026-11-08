import { vi } from 'vitest';

/**
 * A controllable stand-in for `IntersectionObserver`, which jsdom lacks. Install it with
 * `installFakeIntersectionObserver()`, then call `intersect(...)` to report elements as visible.
 */
export class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];

  readonly rootMargin: string;
  readonly observed = new Set<Element>();
  disconnected = false;

  constructor(
    private readonly callback: IntersectionObserverCallback,
    options: IntersectionObserverInit = {},
  ) {
    this.rootMargin = options.rootMargin ?? '0px';
    FakeIntersectionObserver.instances.push(this);
  }

  observe(element: Element) {
    this.observed.add(element);
  }

  unobserve(element: Element) {
    this.observed.delete(element);
  }

  disconnect() {
    this.observed.clear();
    this.disconnected = true;
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  /** Reports `elements` as entering the viewport; only currently observed ones are delivered. */
  report(elements: Element[], isIntersecting = true) {
    const entries = elements
      .filter((element) => this.observed.has(element))
      .map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry);
    if (entries.length > 0) this.callback(entries, this as unknown as IntersectionObserver);
  }
}

export function installFakeIntersectionObserver() {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
}

/** The most recently created observer that is still connected. */
export function currentObserver(): FakeIntersectionObserver | undefined {
  return FakeIntersectionObserver.instances.filter((o) => !o.disconnected).at(-1);
}

/** Reports `elements` as intersecting to every connected observer. */
export function intersect(...elements: Element[]) {
  for (const observer of FakeIntersectionObserver.instances) {
    if (!observer.disconnected) observer.report(elements);
  }
}
