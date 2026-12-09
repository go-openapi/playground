import { mountAll } from '@go-openapi/playground/svelte';
import App from './App.svelte';

mountAll(App, { selector: '[data-echoplay]' });
