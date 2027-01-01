// The welcome is independent of WebGL, so the still desk can greet visitors too.
async function welcome() {
  const plaque = document.querySelector('#study-welcome');
  const key = 'wildfellhall:welcomed';
  try {
    if (sessionStorage.getItem(key)) return;
  } catch { /* Storage can be unavailable in private browsing. */ }

  // Never cover a desk the visitor has already started using on a slow connection.
  const pending = new AbortController();
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, () => pending.abort(), { signal: pending.signal, passive: true });
  }
  try {
    await plaque.querySelector('img').decode();
    // A tab opened in the background should still have its greeting when viewed.
    await new Promise(requestAnimationFrame);
    if (pending.signal.aborted) return;
  } catch {
    return;
  } finally {
    pending.abort();
  }

  plaque.showModal();
  plaque.focus({ preventScroll: true });
  try { sessionStorage.setItem(key, '1'); } catch { /* The welcome still works without storage. */ }
  const close = () => plaque.close();
  plaque.addEventListener('click', close);
  plaque.addEventListener('keydown', event => {
    if (event.target === plaque && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      close();
    }
  });
  const timer = setTimeout(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return close();
    plaque.classList.add('leaving');
    Promise.allSettled(plaque.getAnimations().map(animation => animation.finished)).then(close);
  }, 5000);
  plaque.addEventListener('close', () => clearTimeout(timer), { once: true });
}

welcome();
