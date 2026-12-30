export function connectPupitre() {
  const link = document.querySelector('#pupitre-globe');
  const dialog = document.querySelector('#pupitre-info');
  // Keep the new tab within the native link gesture, including on iOS.
  // The original tab retains the app preview and a direct link.
  link.addEventListener('click', () => {
    if (!dialog.open) dialog.showModal();
  });
  document.querySelector('#pupitre-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
