// Small stack so the Android hardware back button closes the top-most modal
// before it navigates away from the page.
const stack = [];

export function pushBackHandler(fn) {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

export function runBackHandler() {
  const fn = stack[stack.length - 1];
  if (!fn) return false;
  try { fn(); } catch { /* ignore */ }
  return true;
}
