import { contextPair } from '../../src/lib/svelte/context.js';

export const { provide, use } = contextPair<{ name: string }>('fixture');
