// The bar across the top of every page outside the table.
export function siteNav(active) {
  const el = document.querySelector('#site-nav');
  el.className = 'site-nav';
  el.innerHTML = `<a class="site-brand" href="/"><span class="brand-mark sm" aria-hidden="true"></span>Emberhold</a>
    <nav>${[['/', 'Play', 'play'], ['/characters', 'Characters', 'characters'], ['/classes', 'Classes', 'classes']].map(([href, label, key]) => `<a href="${href}" ${key === active ? 'class="on" aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <a class="btn primary site-cta" href="/characters#new">Create a character</a>`;
}
