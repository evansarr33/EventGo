const nav = document.querySelector('[data-nav]');
const toggle = document.querySelector('[data-menu-toggle]');
const body = document.body;

if (toggle && nav) {
  const closeNav = () => {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    body.classList.remove('nav-open');
  };

  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    body.classList.toggle('nav-open', isOpen);
  });

  nav.addEventListener('click', (event) => {
    if (event.target.matches('[data-nav-link]')) {
      closeNav();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 992) {
      closeNav();
    }
  });
}

function normalizePath(path) {
  const normalized = path.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '');
  return normalized === '' ? '/' : normalized;
}

const currentPath = normalizePath(window.location.pathname);
const links = document.querySelectorAll('[data-nav-link]');
links.forEach((link) => {
  const href = link.getAttribute('href');
  if (!href) return;
  const normalized = normalizePath(href);
  const isActive = normalized === currentPath || (normalized !== '/' && currentPath.startsWith(normalized));
  if (isActive) {
    link.classList.add('is-active');
    link.setAttribute('aria-current', 'page');
  }
});
