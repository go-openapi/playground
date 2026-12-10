// @vitest-environment happy-dom
import { unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Consumer from '../../../test/fixtures/Consumer.svelte';
import Probe from '../../../test/fixtures/Probe.svelte';
import Provider from '../../../test/fixtures/Provider.svelte';
import { mount } from 'svelte';
import { mountAll } from './mount.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('mountAll', () => {
  it('mounts on every matching element, with its data-wasm and dataset', () => {
    document.body.innerHTML = `
      <div data-echoplay data-wasm="/pg/echoplay.wasm" data-example="anchors"></div>
      <div data-echoplay></div>
      <div data-other></div>`;

    const apps = mountAll(Probe, { selector: '[data-echoplay]' });

    expect(apps).toHaveLength(2);
    expect([...document.querySelectorAll('.probe')].map((p) => p.textContent)).toEqual([
      `${new URL('/pg/echoplay.wasm', location.href).href}|anchors`,
      'none|',
    ]);
    apps.forEach((app) => unmount(app));
  });

  it('mounts an element once', () => {
    document.body.innerHTML = '<div data-echoplay></div>';

    const first = mountAll(Probe, { selector: '[data-echoplay]' });
    const second = mountAll(Probe, { selector: '[data-echoplay]' });

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(0);
    expect(document.querySelectorAll('.probe')).toHaveLength(1);
    unmount(first[0]);
  });
});

describe('contextPair', () => {
  it('gives each mounted app its own value', () => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';

    const a = mount(Provider, { target: document.getElementById('a')!, props: { name: 'first' } });
    const b = mount(Provider, { target: document.getElementById('b')!, props: { name: 'second' } });

    expect([...document.querySelectorAll('.consumer')].map((c) => c.textContent)).toEqual(['first', 'second']);
    unmount(a);
    unmount(b);
  });

  it('throws from use() without a provider', () => {
    document.body.innerHTML = '<div id="a"></div>';

    expect(() => mount(Consumer, { target: document.getElementById('a')! })).toThrow(/use\(\) outside a provider/);
  });
});
