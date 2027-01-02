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

  // A visible return-to-home control on every interior page, including phones.
  const logo = nav && nav.querySelector('.kma-logo');
  if (logo && !nav.querySelector('.kma-back-home') && location.pathname !== '/') {
    const brand = document.createElement('div');
    brand.className = 'kma-brand-home';
    const home = document.createElement('a');
    home.className = 'kma-back-home';
    home.href = '/';
    home.textContent = '← Home';
    home.setAttribute('aria-label', 'Back to homepage');
    logo.before(brand);
    brand.append(logo, home);
    const style = document.createElement('style');
    style.textContent = `
      #nav .kma-brand-home{display:flex;align-items:center;gap:8px;flex-shrink:0}
      #nav .kma-back-home{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:5px 8px;border:1px solid #d4d4d4;border-radius:5px;font:700 13px/1.2 var(--body);color:#151719;background:white;text-decoration:none;white-space:nowrap}
      #nav .kma-back-home:hover,#nav .kma-back-home:focus-visible{color:#c00;border-color:#c00;outline-offset:3px}
      @media(min-width:1281px) and (max-width:1500px){#nav .kma-brand-home .kma-logo{width:155px}}
      @media(min-width:1501px){#nav .kma-brand-home .kma-logo{width:195px}}
      @media(max-width:1280px){#nav .kma-brand-home .kma-logo{width:min(210px,42vw)}}
    `;
    document.head.append(style);
  }


  // Rank pages: readable names, belt labels and dates without modifying records.
  if (/^\/(?:ranks|roster)(?:\/|$)/.test(location.pathname)) {
    const rankStyle = document.createElement('style');
    rankStyle.textContent = `
      main section:is(.py-12,.py-16,.py-20,.py-24,.py-32){padding-block:30px!important}
      main section.relative.bg-night.overflow-hidden{padding-block:26px!important}
      main section.relative.bg-night.overflow-hidden h1{margin-bottom:8px!important;font-size:clamp(30px,3.7vw,46px)!important}
      main .rank-hub{padding-block:24px!important}
      main .rank-hub-card{min-height:100px!important;padding-block:14px!important}
      main .rank-hub-grid{gap:12px!important}
      main section.sticky{padding-block:12px!important;top:96px!important}
      main section.sticky>div,main section.py-12>div{max-width:1060px!important}
      main .rank-group-title{margin-top:16px;margin-bottom:9px}
      main article[data-name] button{padding:12px 15px!important}
      main section .bg-surface.p-4{padding:12px!important}
      main section .space-y-8>*+*{margin-top:22px!important}
      main .text-xs{font-size:15px!important;line-height:1.45!important}
      main .text-sm{font-size:17px!important;line-height:1.45!important}
      main p.font-display.font-bold.text-warm-dark,main p.font-display.font-semibold.text-warm-dark{font-size:19px!important;line-height:1.35!important;overflow-wrap:anywhere}
      main .rank-hub-card strong{font-size:23px!important}
      main .rank-hub-card small{font-size:17px!important;line-height:1.4}
      main .rank-filter button,main .rank-junior-link{font-size:16px!important}
      main .rank-order-note,main #count{font-size:16px!important}
      main article[data-name] h3{font-size:20px!important;line-height:1.3!important;white-space:normal!important;overflow-wrap:anywhere}
      main article[data-name] button p{font-size:17px!important;white-space:normal!important}
      main .rank-date{font-size:17px!important;line-height:1.35!important}
      main article[data-name] ul li{font-size:17px!important;line-height:1.5!important;flex-wrap:wrap}
      @media(max-width:600px){
        main section:is(.py-12,.py-16,.py-20,.py-24,.py-32){padding-block:20px!important}
        main section.sticky{top:78px!important;padding-block:9px!important}
        main article[data-name] button{gap:9px!important;flex-wrap:wrap!important}
        main article[data-name] button .belt-swatch{width:30px;flex-shrink:0}
        main article[data-name] button>div{flex-basis:calc(100% - 50px)}
        main .rank-date{max-width:none!important;white-space:normal!important;margin-left:39px}
        main .rank-hub-card strong{font-size:20px!important}
        main .rank-hub-card small{font-size:16px!important}
      }
    `;
    if (location.pathname.startsWith('/ranks/black-belt/')) {
      document.body.classList.add('kma-black-ranks');
      const orderNote = document.createElement('p');
      orderNote.className = 'rank-degree-order';
      orderNote.textContent = 'Highest degree first. Earliest recorded promotion first within each degree.';
      const firstList = document.querySelector('main section.py-20.bg-ink > div');
      if (firstList) {
        const groups = Array.from(firstList.children).filter(el => el.querySelector('h2') && /^(?:Black Belt|\d+(?:st|nd|rd|th) Degree)$/.test(el.querySelector('h2').textContent.trim()));
        const degree = el => parseInt(el.querySelector('h2').textContent, 10) || 0;
        groups.sort((a, b) => degree(b) - degree(a));
        groups.forEach((group, i) => {
          group.classList.toggle('mb-16', i < groups.length - 1);
          firstList.append(group);
        });
        firstList.prepend(orderNote);
      }
      rankStyle.textContent += `
        .kma-black-ranks .rank-degree-order{font-size:17px;font-weight:600;color:var(--text);margin:0 0 18px}
        .kma-black-ranks main .bg-surface.divide-y{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0}
        .kma-black-ranks main .bg-surface.divide-y>div{padding:12px 16px!important;border:1px solid var(--line)!important}
        .kma-black-ranks main .bg-surface.divide-y p{overflow-wrap:anywhere}
        @media(max-width:760px){.kma-black-ranks main .bg-surface.divide-y{grid-template-columns:1fr}}
      `;
    }
    // Match the established roster branding on every ranking page; keep the existing top menu.
    if (location.pathname.startsWith('/ranks/')) {
      const heading = document.querySelector('main h1');
      if (heading && !heading.closest('.rank-diamond-row')) {
        const brand = document.createElement('div');
        brand.className = 'rank-diamond-row';
        const left = document.createElement('img');
        left.src = '/images/kamphuis-fabricio-logo.jpg'; left.alt = 'Kamphuis–Fabricio Jiu-Jitsu Philippines';
        const right = document.createElement('img');
        right.src = '/images/fit-jiujitsu-logo.jpg'; right.alt = 'FIT Jiu-Jitsu';
        right.className = 'rank-diamond-fit';
        heading.before(brand); brand.append(left, heading, right);
      }
    }
    rankStyle.textContent += `
      .rank-diamond-row{display:grid;grid-template-columns:118px minmax(0,1fr) 118px;align-items:center;gap:14px;max-width:750px;margin:0 auto 8px;text-align:center}
      .rank-diamond-row img{width:118px;height:118px;object-fit:contain;background:transparent;border-radius:0;display:block;clip-path:polygon(50% 0%,100% 50%,50% 100%,0% 50%)}
      .rank-diamond-row img.rank-diamond-fit{object-fit:cover;object-position:center;clip-path:polygon(50% 7%,93% 50%,50% 93%,7% 50%);transform:scale(1.16)}
      .roster-brand-row{grid-template-columns:118px minmax(0,1fr) 136px!important}
      .roster-brand-logo{background:transparent!important;border-radius:0!important;clip-path:polygon(50% 0%,100% 50%,50% 100%,0% 50%)}
      .roster-brand-logo.fit-roster-logo{clip-path:polygon(50% 7%,93% 50%,50% 93%,7% 50%)}
      .rank-diamond-row h1{margin:0!important;min-width:0;line-height:1.08!important}
      .rank-hub .rank-hub-kicker,.rank-hub .rank-hub-lead{text-align:center;margin-inline:auto}
      .rank-hub-card:first-child .rank-hub-swatch i{width:15px!important;background:#c92325}
      .kma-black-ranks main section:first-child .bg-red-700{width:18px!important}
      .belt-swatch.black .stripe-zone{min-width:15px;padding:0 2px;background:#c92325;justify-content:center;box-sizing:border-box}
      .belt-swatch.black .stripe-zone span{flex-shrink:1}
      @media(max-width:600px){.roster-brand-row{grid-template-columns:66px minmax(0,1fr) 76px!important}.rank-diamond-row{grid-template-columns:66px minmax(0,1fr) 66px;gap:8px}.rank-diamond-row img{width:66px;height:66px}.rank-diamond-row h1{font-size:clamp(23px,6.4vw,32px)!important}}
    `;
    document.head.append(rankStyle);
  }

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
  // Keep FIT branding consistent on legacy-hosted pages as well.
  document.querySelectorAll('footer p').forEach(p => {
    if (p.textContent.includes('Part of the international Team Fabricio BJJ family.')) {
      p.textContent = p.textContent.replace('Part of the international Team Fabricio BJJ family.', 'Part of the Fabricio International Team (FIT) family.');
    }
  });
  document.querySelectorAll('footer p').forEach(p => {
    if (p.textContent.includes('Part of the Fabricio International Team (FIT) family.')) {
      p.textContent = p.textContent.replace("Makati's home for Brazilian Jiu Jitsu, Muay Thai, Judo and more. ", '').replace('Martial arts, fitness and wellness for kids, teens and adults in Makati and Mandaluyong. ', '');
    }
  });
  document.querySelectorAll('footer a.kma-logo').forEach(a => {
    a.classList.remove('kma-logo');
    a.setAttribute('aria-label','KMA Fitness Academy home');
    a.style.cssText='display:block;width:min(225px,100%);margin:0 0 12px';
    const fit = document.createElement('img');
    fit.src='/images/fit-logo.jpeg';
    fit.alt='Fabricio International Team (FIT) – BJJ FIT Association';
    fit.style.cssText='display:block;width:100%;height:auto';
    a.replaceChildren(fit);
  });
  document.querySelectorAll('footer.kma-footer a.fb').forEach(a => {
    a.href = 'https://www.facebook.com/100065592635537/';
  });

  // The coach menu is identical to the homepage (existing profiles only).
  for (const container of [links, menu]) {
    if (!container || container.querySelector('.coach-nav')) continue;
    const about = container.querySelector('a[href="/about/"]');
    if (!about) continue;
    const template = document.createElement('template');
    template.innerHTML = "<details class=\"coach-nav\"><summary>Coaches <span aria-hidden=\"true\">\u25be</span></summary><div class=\"coach-nav-panel\"><a href=\"/coaches/\">Meet the Coaches</a><a href=\"/coaches/stephen-kamphuis/\">Professor Stephen Kamphuis</a><a href=\"/coaches/ziggy-roces/\">Professor Ziggy Roces</a><a href=\"/coaches/brendo-pudan/\">Professor Brendo Pudan</a><a href=\"/coaches/ken-menia/\">Professor Ken Menia</a><a href=\"/coaches/godwin-langbayan/\">Professor Godwin Langbayan</a><a href=\"/coaches/estie-liwanen/\">Coach Estie Liwanen</a><a href=\"/coaches/mariane-mariano/\">Coach Mariane Mariano</a></div></details>";
    about.after(template.content);
  }
  const coachDropdowns = document.querySelectorAll('.coach-nav');
  document.addEventListener('click', event => {
    coachDropdowns.forEach(d => { if (d.open && !d.contains(event.target)) d.open = false; });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') coachDropdowns.forEach(d => {
      if (d.open) { d.open = false; d.querySelector('summary')?.focus(); }
    });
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
