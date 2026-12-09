import { getContext, setContext } from 'svelte';

/**
 * contextPair returns a provide/use pair for one value shared through Svelte context. Call provide
 * in the root component, and use in any component below it. Each mounted app gets its own value,
 * so two playgrounds on one page do not share state.
 *
 *     export const { provide: providePlayground, use: usePlayground } = contextPair<Playground>('echoplay');
 *
 * use throws when no ancestor called provide.
 */
export function contextPair<T>(name: string): { provide(value: T): T; use(): T } {
  const key = Symbol(name);

  return {
    provide(value: T): T {
      setContext(key, value);

      return value;
    },
    use(): T {
      const value = getContext<T | undefined>(key);
      if (value === undefined) {
        throw new Error(`${name}: use() outside a provider; call provide() in the root component`);
      }

      return value;
    },
  };
}
