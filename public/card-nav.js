(() => {
  const initialized = new WeakSet();

  const initializeCardNav = (container, options = {}) => {
    if (!(container instanceof HTMLElement) || initialized.has(container)) return;
    const nav = container.querySelector('.card-nav');
    const toggle = container.querySelector('.card-nav-menu');
    const content = container.querySelector('.card-nav-content');
    const cards = Array.from(container.querySelectorAll('.card-nav-card'));
    if (!nav || !toggle || !content || !window.gsap) return;
    initialized.add(container);

    const settings = {
      ease: options.ease || container.dataset.ease || 'power3.out',
      baseColor: options.baseColor || container.dataset.baseColor || '#1b1e1b',
      menuColor: options.menuColor || container.dataset.menuColor || '#f1f3ec',
      buttonBgColor: options.buttonBgColor || container.dataset.buttonBgColor || '#b9e63f',
      buttonTextColor: options.buttonTextColor || container.dataset.buttonTextColor || '#171a12'
    };
    nav.style.setProperty('--card-nav-base', settings.baseColor);
    nav.style.setProperty('--card-nav-menu-color', settings.menuColor);
    nav.style.setProperty('--card-nav-button-bg', settings.buttonBgColor);
    nav.style.setProperty('--card-nav-button-text', settings.buttonTextColor);

    let expanded = false;
    let timeline;

    const calculateHeight = () => {
      const isMobile = window.matchMedia('(max-width: 900px)').matches;
      const previous = {
        visibility: content.style.visibility,
        pointerEvents: content.style.pointerEvents,
        position: content.style.position,
        height: content.style.height
      };
      content.style.visibility = 'visible';
      content.style.pointerEvents = 'auto';
      content.style.position = 'static';
      content.style.height = 'auto';
      const height = 56 + content.scrollHeight + (isMobile ? 16 : 8);
      Object.assign(content.style, previous);
      return Math.min(height, Math.max(220, window.innerHeight - 96));
    };

    const syncExpandedState = isExpanded => {
      expanded = isExpanded;
      nav.classList.toggle('open', expanded);
      toggle.classList.toggle('open', expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? 'Close quick access menu' : 'Open quick access menu');
      content.setAttribute('aria-hidden', String(!expanded));
      content.querySelectorAll('a').forEach(link => {
        if (expanded) link.removeAttribute('tabindex');
        else link.tabIndex = -1;
      });
    };

    const createTimeline = () => {
      const motionScale = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
      timeline?.kill();
      window.gsap.set(nav, { height: 56, overflow: 'hidden' });
      window.gsap.set(cards, { y: 22, opacity: 0 });
      timeline = window.gsap.timeline({ paused: true });
      timeline.to(nav, { height: calculateHeight, duration: 0.38 * motionScale, ease: settings.ease });
      timeline.to(cards, { y: 0, opacity: 1, duration: 0.32 * motionScale, ease: settings.ease, stagger: 0.06 * motionScale }, '-=0.08');
      return timeline;
    };

    const menuTimeline = createTimeline();
    const closeMenu = (restoreFocus = false) => {
      if (!expanded) return;
      const focusWasInside = container.contains(document.activeElement);
      syncExpandedState(false);
      menuTimeline.eventCallback('onReverseComplete', () => {
        content.querySelectorAll('a').forEach(link => { link.tabIndex = -1; });
      });
      menuTimeline.reverse();
      if (restoreFocus || focusWasInside) toggle.focus({ preventScroll: true });
    };

    toggle.addEventListener('click', () => {
      if (expanded) {
        closeMenu();
        return;
      }
      syncExpandedState(true);
      menuTimeline.eventCallback('onReverseComplete', null);
      menuTimeline.play(0);
    });

    nav.addEventListener('click', event => {
      const action = event.target.closest('[data-card-nav-tab]');
      if (!action) return;
      event.preventDefault();
      const tab = action.dataset.cardNavTab;
      if (tab && window.app?.switchTab) {
        window.app.switchTab(tab);
        document.querySelector(`.nav-tab[data-tab="${tab}"]`)?.focus({ preventScroll: true });
      }
      closeMenu();
    });

    document.addEventListener('click', event => {
      if (expanded && !container.contains(event.target)) closeMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeMenu(true);
    });
    window.addEventListener('resize', () => {
      if (expanded) {
        window.gsap.set(nav, { height: calculateHeight() });
      } else {
        window.gsap.set(nav, { height: 56 });
      }
    });
  };

  const CardNav = (container, options) => initializeCardNav(container, options);
  CardNav.init = (root = document) => {
    const containers = new Set(root.querySelectorAll('[data-card-nav]'));
    if (root.matches?.('[data-card-nav]')) containers.add(root);
    containers.forEach(container => initializeCardNav(container));
  };
  window.CardNav = CardNav;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CardNav.init());
  } else {
    CardNav.init();
  }
})();