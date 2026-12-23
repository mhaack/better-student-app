/** An in-memory localStorage or sessionStorage. */
export function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

/** The window an account is remembered in, for the modules that read storage. */
export function memoryWindow(initial = {}) {
  return { localStorage: memoryStorage({ "schulblick.token": "t", ...initial }), sessionStorage: memoryStorage() };
}
