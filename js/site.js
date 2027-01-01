// Shared behaviour for all pages except the homepage: solid nav on scroll,
// mobile menu, fade-up reveal.
(() => {
  const nav = document.getElementById('nav');
  if (nav) {
    const solid = () => nav.classList.toggle('solid', scrollY > 40);
    addEventListener('scroll', solid, { passive: true });
    solid();
  }

  const menu = document.getElementById('mobile-menu');

  // Keep every page's navigation and footer aligned with the KMA homepage.
  function ensureNavLink(container, href, label, before, mobile) {
    if (!container || container.querySelector('a[href="' + href + '"]')) return;
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (mobile) a.className = 'm';
    const target = container.querySelector(before);
    container.insertBefore(a, target || null);
  }
  const links = nav && nav.querySelector('.kma-links');
  ensureNavLink(links, '/#programs', 'Programmes', 'a', false);
  ensureNavLink(menu, '/#programs', 'Programmes', 'a.m', true);
  // Student Rankings, KMA Wack Wack and Affiliated Gyms are consistent on every page.
  for (const [container, mobile] of [[links, false], [menu, true]]) {
    if (!container) continue;
    const rank = container.querySelector('a[href="/ranks/"]');
    if (rank) rank.textContent = 'Student Rankings';
    const branch = container.querySelector('a[href="/locations/wack-wack/"]');
    ensureNavLink(container, '/affiliates/', 'Affiliated Gyms', mobile ? 'a[href="/start/"]' : '.unused', mobile);
    const affiliate = container.querySelector('a[href="/affiliates/"]');
    if (branch) { branch.textContent = 'KMA Wack Wack'; if (affiliate) branch.after(affiliate); }
  }
  if (links) {
    if (location.pathname.startsWith('/programs/')) links.querySelector('a[href="/#programs"]')?.setAttribute('aria-current', 'page');
    if (location.pathname.startsWith('/affiliates/')) links.querySelector('a[href="/affiliates/"]')?.setAttribute('aria-current', 'page');
  }
  if (location.pathname.startsWith('/rates/')) document.body.classList.add('kma-rates');
  document.querySelectorAll('footer.kma-footer li').forEach(li => {
    if (li.textContent.trim() === 'Sun: 8am–5pm') li.textContent = 'Sun & Holidays: 8am–5pm';
  });
  document.querySelectorAll('footer.kma-footer a.fb').forEach(a => {
    a.href = 'https://www.facebook.com/100065592635537/';
  });

  const open = document.getElementById('menu-toggle');
  const close = document.getElementById('menu-close');
  if (menu && open && close) {
    const setMenu = on => {
      menu.classList.toggle('open', on);
      menu.setAttribute('aria-hidden', String(!on));
      document.body.style.overflow = on ? 'hidden' : '';
    };
    open.addEventListener('click', () => setMenu(true));
    close.addEventListener('click', () => setMenu(false));
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  }

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.fade-up').forEach(el => io.observe(el));
})();
