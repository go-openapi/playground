import '@go-openapi/playground/styles/tokens.css';
import '@go-openapi/playground/styles/base.css';
import '@go-openapi/playground/styles/page.css';
import { mountAll } from '@go-openapi/playground/svelte';
import App from './App.svelte';

mountAll(App, { selector: '[data-echoplay]' });
