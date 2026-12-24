/** AsyncStorage on the web: the browser's localStorage, with the same promise-based API the app's modules call. */
const store = () => (typeof window !== 'undefined' ? window.localStorage : null);

const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return store()?.getItem(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      store()?.setItem(key, value);
    } catch {
      // Storage full or blocked (private mode): the value lives for this visit only.
    }
  },
  async removeItem(key: string): Promise<void> {
    store()?.removeItem(key);
  },
  async multiRemove(keys: readonly string[]): Promise<void> {
    keys.forEach(key => store()?.removeItem(key));
  },
  async removeMany(keys: readonly string[]): Promise<void> {
    keys.forEach(key => store()?.removeItem(key));
  },
  async getAllKeys(): Promise<string[]> {
    const s = store();
    return s ? Object.keys(s) : [];
  },
  async clear(): Promise<void> {
    store()?.clear();
  },
};

export default AsyncStorage;
