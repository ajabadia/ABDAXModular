export function attachNavbarOverflow({ navbarEl, rightSlot, items = [] } = {}) {
  if (!navbarEl || !rightSlot || !items.length) return () => {};

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'preview-action abdm-nav-more';
  moreBtn.textContent = '...';
  moreBtn.title = 'Herramientas';
  moreBtn.hidden = true;
  rightSlot.appendChild(moreBtn);

  let menu = null;
  const closeMenu = () => {
    if (!menu) return;
    menu.remove();
    menu = null;
    document.removeEventListener('pointerdown', onOut, true);
    document.removeEventListener('keydown', onEsc);
  };
  const onOut = (e) => { if (menu && !menu.contains(e.target) && e.target !== moreBtn) closeMenu(); };
  const onEsc = (e) => { if (e.key === 'Escape') closeMenu(); };

  const openMenu = () => {
    if (menu) { closeMenu(); return; }
    const hiddenItems = items.filter((b) => b.hidden);
    if (!hiddenItems.length) return;
    menu = document.createElement('div');
    menu.className = 'abdm-nav-overflow-menu';
    for (const srcBtn of hiddenItems) {
      const mi = document.createElement('button');
      mi.type = 'button';
      mi.className = 'abdm-nav-overflow-item';
      mi.textContent = srcBtn.textContent;
      if (srcBtn.classList.contains('is-active') || srcBtn.getAttribute('aria-pressed') === 'true') {
        mi.classList.add('is-active');
      }
      mi.addEventListener('click', () => { closeMenu(); srcBtn.click(); });
      menu.appendChild(mi);
    }
    document.body.appendChild(menu);
    const r = moreBtn.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(r.right - mr.width, window.innerWidth - mr.width - 8))}px`;
    menu.style.top = `${r.bottom + 4}px`;
    document.addEventListener('pointerdown', onOut, true);
    document.addEventListener('keydown', onEsc);
  };

  moreBtn.addEventListener('click', openMenu);

  const relayout = () => {
    closeMenu();
    for (const b of items) b.hidden = false;
    moreBtn.hidden = true;
    const nav = navbarEl.querySelector('.navbar') || navbarEl;
    const navLeft = nav.querySelector('.nav-left');
    const navRight = nav.querySelector('.nav-right') || rightSlot;
    const overflows = () => {
      if (rightSlot.scrollWidth > rightSlot.clientWidth + 1) return true;
      if (navRight.scrollWidth > navRight.clientWidth + 1) return true;
      if (nav.scrollWidth > nav.clientWidth + 2) return true;
      if (navLeft && rightSlot.firstElementChild) {
        const lRect = navLeft.getBoundingClientRect();
        const fRect = rightSlot.firstElementChild.getBoundingClientRect();
        if (fRect.width > 0 && fRect.left < lRect.right + 6) return true;
      }
      return false;
    };
    if (!overflows()) return;
    moreBtn.hidden = false;
    for (let i = items.length - 1; i >= 0; i--) {
      if (!overflows()) break;
      items[i].hidden = true;
    }
  };

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(relayout) : null;
  ro?.observe(navbarEl);
  ro?.observe(rightSlot);
  if (rightSlot.firstElementChild) ro?.observe(rightSlot.firstElementChild);
  const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => requestAnimationFrame(relayout)) : null;
  mo?.observe(rightSlot, { childList: true, subtree: true });
  window.addEventListener('resize', relayout);
  requestAnimationFrame(relayout);

  return () => {
    closeMenu();
    ro?.disconnect();
    mo?.disconnect();
    window.removeEventListener('resize', relayout);
  };
}
