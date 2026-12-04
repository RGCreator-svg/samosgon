const bindings = new WeakMap();

export function bindManagedListener(root, type, handler, key = type) {
  if (!root?.addEventListener || typeof handler !== "function") return () => {};
  let entries = bindings.get(root);
  if (!entries) {
    entries = new Map();
    bindings.set(root, entries);
  }
  const id = String(key);
  entries.get(id)?.();
  let active = true;
  const cleanup = () => {
    if (!active) return;
    active = false;
    root.removeEventListener(type, handler);
    if (entries.get(id) === cleanup) entries.delete(id);
    if (!entries.size) bindings.delete(root);
  };
  entries.set(id, cleanup);
  root.addEventListener(type, handler);
  const page = root.ownerDocument?.defaultView || globalThis;
  page.addEventListener?.("pagehide", cleanup, { once: true });
  return cleanup;
}
