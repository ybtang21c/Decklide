export function buildPresenterUrlFrom(href: string): string {
  const url = new URL(href);
  const desktop = url.searchParams.get('desktop');
  url.search = '';
  url.hash = '';
  url.searchParams.set('presenter', '1');
  // Presenter windows share the local server lifecycle in an installed build.
  // Keep only the desktop marker (other query state is intentionally reset).
  if (desktop === '1') url.searchParams.set('desktop', '1');
  return url.toString();
}
