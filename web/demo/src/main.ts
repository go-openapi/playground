import { mount } from 'svelte';
import App from './App.svelte';

// Replaced by mountAll from @go-openapi/playground/svelte once it exists.
for (const host of document.querySelectorAll<HTMLElement>('[data-echoplay]')) {
  mount(App, { target: host, props: { wasmUrl: new URL(host.dataset.wasm ?? 'echoplay.wasm', location.href).href } });
}
