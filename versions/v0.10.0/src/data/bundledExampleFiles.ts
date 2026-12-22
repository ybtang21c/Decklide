/** The workspace shown by the app's built-in example entry. */
export const BUNDLED_EXAMPLE_ROOT_NAME = 'Decklide 入门示例';
export const BUNDLED_EXAMPLE_DEFAULT_FILE = '01-快速开始.md';

/**
 * Files fetched from the versioned public example. This list intentionally
 * excludes the example README: only the slides workspace is exposed as an
 * in-app Markdown workspace. Keep it in sync with
 * public/examples/decklide-tour/slides (covered by a unit test).
 */
export const BUNDLED_EXAMPLE_FILES = [
  '01-快速开始.md',
  '02-命令与版式地图.md',
  'media/filter-source.svg',
  'media/layout-horizon.svg',
  'media/layout-panorama.svg',
  'media/layout-portrait.svg',
  'media/layout-square.svg',
  'media/loop.gif',
  'media/motion.mp4',
  'media/pattern-ivory.svg',
  'media/pdf-sample.pdf',
  'media/screenshots/01-start.png',
  'media/screenshots/02-workspace.png',
  'media/screenshots/03-grid.png',
  'media/screenshots/04-single.png',
  'media/screenshots/05-theme-tray.png',
  'media/screenshots/06-theme-studio.png',
  'media/screenshots/07-presenter.png',
  'media/screenshots/08-settings.png',
  'media/screenshots/09-preflight.png',
  'media/screenshots/10-export.png',
] as const;
