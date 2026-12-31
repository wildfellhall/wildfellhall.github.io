export function connectProjectInfo() {
  for (const dialog of document.querySelectorAll('.project-info')) {
    const link = document.querySelector(`a[aria-controls="${dialog.id}"]`);
    // Preserve the native new-tab gesture, including on iOS. The original
    // tab retains the project description and a direct link.
    link.addEventListener('click', () => {
      if (!dialog.open) dialog.showModal();
    });
    dialog.querySelector('.project-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }
}
