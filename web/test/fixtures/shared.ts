import { contextPair } from '../../src/lib/svelte/context';

export const { provide, use } = contextPair<{ name: string }>('fixture');
