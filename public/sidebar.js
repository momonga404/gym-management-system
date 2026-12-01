(() => {
  const initializeSidebar = nav => {
    if (!(nav instanceof HTMLElement) || nav.dataset.sidebarInitialized === 'true') return;
    const toggle = nav.querySelector('[data-nav-toggle]');
    const layout = nav.closest('.app-layout');
    if (!toggle || !layout) return;
    nav.dataset.sidebarInitialized = 'true';

    nav.querySelectorAll('.nav-tab').forEach(tab => {
      tab.setAttribute('aria-label', tab.querySelector('.nav-label')?.textContent.trim() || tab.textContent.trim());
      if (tab.classList.contains('active')) tab.setAttribute('aria-current', 'page');
    });

    const glyph = toggle.querySelector('span');
    const setCollapsed = collapsed => {
      layout.classList.toggle('app-layout--nav-collapsed', collapsed);
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');
      toggle.title = collapsed ? 'Expand navigation' : 'Collapse navigation';
      if (glyph) glyph.textContent = collapsed ? '›' : '‹';
      nav.querySelectorAll('.nav-tab').forEach(tab => {
        if (collapsed) tab.title = tab.getAttribute('aria-label');
        else tab.removeAttribute('title');
      });
      try {
        localStorage.setItem('gymnast-nav-collapsed', String(collapsed));
      } catch {}
    };

    let collapsed = false;
    try {
      collapsed = localStorage.getItem('gymnast-nav-collapsed') === 'true';
    } catch {}
    setCollapsed(collapsed);
    toggle.addEventListener('click', () => {
      setCollapsed(!layout.classList.contains('app-layout--nav-collapsed'));
    });
  };

  const initializeSidebars = (root = document) => {
    const sidebars = new Set(root.querySelectorAll('[data-sidebar]'));
    if (root.matches?.('[data-sidebar]')) sidebars.add(root);
    sidebars.forEach(initializeSidebar);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initializeSidebars());
  } else {
    initializeSidebars();
  }
})();