(() => {
  const buttonOptions = new WeakMap();

  const initStarBorders = (root = document) => {
    const buttons = new Set(root.querySelectorAll('button'));
    if (root.matches?.('button')) buttons.add(root);

    buttons.forEach(button => {
      if (!(button instanceof HTMLElement)) return;
      const isDecorated = Array.from(button.children).some(child =>
        child.classList.contains('star-border-inner')
      );
      if (isDecorated) return;

      let options = buttonOptions.get(button);
      if (!options) {
        const computed = getComputedStyle(button);
        options = {
          padding: computed.padding,
          borderRadius: computed.borderRadius,
          thickness: Math.max(0, Number(button.dataset.starBorderThickness) || 1),
          color: button.dataset.starBorderColor || 'var(--primary)',
          speed: button.dataset.starBorderSpeed || '6s',
          backgroundColor: button.dataset.starBorderBackground || computed.backgroundColor,
          textColor: button.dataset.starBorderText || computed.color,
          borderColor: button.dataset.starBorderStatic || computed.borderTopColor
        };
        buttonOptions.set(button, options);
      }

      const content = document.createElement('span');
      content.className = 'star-border-inner';
      content.style.padding = options.padding;
      content.style.borderRadius = options.borderRadius;

      while (button.firstChild) content.appendChild(button.firstChild);

      const top = document.createElement('span');
      top.className = 'star-border-gradient star-border-gradient-top';
      top.setAttribute('aria-hidden', 'true');
      const bottom = document.createElement('span');
      bottom.className = 'star-border-gradient star-border-gradient-bottom';
      bottom.setAttribute('aria-hidden', 'true');

      button.classList.add('star-border-container');
      button.style.setProperty('--star-border-color', options.color);
      button.style.setProperty('--star-border-speed', options.speed);
      button.style.setProperty('--star-border-thickness', `${options.thickness}px`);
      button.style.setProperty('--star-border-background', options.backgroundColor);
      button.style.setProperty('--star-border-text', options.textColor);
      button.style.setProperty('--star-border-static', options.borderColor);
      button.style.padding = `${options.thickness}px 0`;
      button.replaceChildren(bottom, top, content);
    });
  };

  window.StarBorder = initStarBorders;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initStarBorders();
      observeButtons();
    });
  } else {
    initStarBorders();
    observeButtons();
  }

  function observeButtons() {
    const observer = new MutationObserver(records => {
      const changedButtons = new Set();
      records.forEach(record => {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (target?.matches('button')) changedButtons.add(target);
        record.addedNodes.forEach(node => {
          if (!(node instanceof Element)) return;
          if (node.matches('button')) changedButtons.add(node);
          node.querySelectorAll('button').forEach(button => changedButtons.add(button));
        });
      });
      changedButtons.forEach(button => initStarBorders(button));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();