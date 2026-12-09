import { mount, type Component } from 'svelte';

/** The props mountAll passes to the app. */
export type MountProps = {
  /** The data-wasm attribute of the host element, resolved against the page URL. */
  wasmUrl?: string;
  /** The host element's data attributes, for options of the app's own. */
  dataset: DOMStringMap;
};

const marker = 'pgMounted';

/**
 * mountAll mounts App on every element matching selector, and returns the mounted components. The
 * page owns each element, its size and its place:
 *
 *     <div data-echoplay data-wasm="/playground/echoplay.wasm"></div>
 *
 *     mountAll(App, { selector: '[data-echoplay]' });
 *
 * An element is mounted once: a second call skips it.
 */
export function mountAll(
  App: Component<MountProps>,
  options: { selector: string; root?: ParentNode },
): ReturnType<typeof mount>[] {
  const root = options.root ?? document;
  const mounted: ReturnType<typeof mount>[] = [];

  for (const host of root.querySelectorAll<HTMLElement>(options.selector)) {
    if (host.dataset[marker]) {
      continue;
    }
    host.dataset[marker] = 'true';

    const named = host.dataset.wasm;
    mounted.push(mount(App, {
      target: host,
      props: { wasmUrl: named ? new URL(named, location.href).href : undefined, dataset: host.dataset },
    }));
  }

  return mounted;
}
