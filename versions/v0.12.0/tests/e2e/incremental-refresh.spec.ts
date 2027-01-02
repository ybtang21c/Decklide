import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { installFileDriver, liveState, updateLiveFile } from './helpers';

test.use({ serviceWorkers: 'block' });

interface SceneDiagnostics {
  prepared: number;
  fitRuns: number;
  cacheHits: number;
  cacheMisses: number;
}

interface RememberedSlide {
  id: string | null;
  title: string;
  element: Element;
}

interface IncrementalWindow extends Window {
  __decklideSceneDiagnostics?: SceneDiagnostics;
  __rememberedSlides?: RememberedSlide[];
  __typesetCalls?: number;
  MathJax?: {
    typesetPromise?: (elements?: Element[]) => Promise<unknown>;
  };
}

async function installSceneDiagnostics(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as IncrementalWindow;
    target.__decklideSceneDiagnostics = {
      prepared: 0,
      fitRuns: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
  });
}

async function readSceneDiagnostics(page: Page): Promise<SceneDiagnostics> {
  return page.evaluate(() => {
    const target = window as unknown as IncrementalWindow;
    const diagnostics = target.__decklideSceneDiagnostics;
    if (!diagnostics) throw new Error('Scene diagnostics are not installed.');
    return { ...diagnostics };
  });
}

async function installMathJaxCounter(page: Page): Promise<void> {
  const installed = await page.evaluate(() => {
    const target = window as unknown as IncrementalWindow;
    const api = target.MathJax;
    if (!api?.typesetPromise) return false;
    const original = api.typesetPromise.bind(api);
    target.__typesetCalls = 0;
    api.typesetPromise = (elements?: Element[]) => {
      target.__typesetCalls = (target.__typesetCalls ?? 0) + 1;
      return original(elements);
    };
    return true;
  });
  expect(installed).toBe(true);
}

async function rememberSlideElements(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as IncrementalWindow;
    target.__rememberedSlides = Array.from(
      document.querySelectorAll<HTMLElement>('.dp-grid-card .ds-slide'),
    ).map((element) => ({
      id: element.getAttribute('data-slide-id'),
      title:
        element.querySelector('.ds-markdown h1')?.textContent?.trim() ?? '',
      element,
    }));
  });
}

async function rememberedSlidePresence(page: Page): Promise<
  Array<{
    id: string | null;
    title: string;
    present: boolean;
    sameId: boolean;
  }>
> {
  return page.evaluate(() => {
    const target = window as unknown as IncrementalWindow;
    const current = new Set<Element>(
      Array.from(document.querySelectorAll('.dp-grid-card .ds-slide')),
    );
    return (target.__rememberedSlides ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      present: current.has(item.element),
      sameId:
        current.has(item.element) &&
        item.element.getAttribute('data-slide-id') === item.id,
    }));
  });
}

async function rememberElements(page: Page, selector: string): Promise<void> {
  await page.evaluate((targetSelector) => {
    const target = window as unknown as {
      __rememberedElements?: Element[];
    };
    target.__rememberedElements = Array.from(
      document.querySelectorAll(targetSelector),
    );
  }, selector);
}

async function rememberedElementsPresent(
  page: Page,
  selector: string,
): Promise<boolean[]> {
  return page.evaluate((targetSelector) => {
    const target = window as unknown as {
      __rememberedElements?: Element[];
    };
    const current = new Set<Element>(
      Array.from(document.querySelectorAll(targetSelector)),
    );
    return (target.__rememberedElements ?? []).map((element) =>
      current.has(element),
    );
  }, selector);
}

async function footnoteIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '.dp-grid-card .ds-slide [id^="fn"]',
      ),
    )
      .map((element) => element.id)
      .sort(),
  );
}

test('external save reuses unaffected prepared scenes and skips MathJax', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const source = `# Page One

Math $a^2 + b^2 = c^2$.

---

# Page Two

Original second page.

---

# Page Three

Math $x_1 + x_2 = y$.

---

# Page Four

Original fourth page.`;
  const edited = `# Page One

Math $a^2 + b^2 = c^2$.

---

# Page Two

Edited second page.

An extra line shifts the following slides.

---

# Page Three

Math $x_1 + x_2 = y$.

---

# Page Four

Original fourth page.`;

  await installFileDriver(page, source, 'incremental-local.md');
  await page.setViewportSize({ width: 1600, height: 2400 });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(4);
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(4, { timeout: 30_000 });

  await installSceneDiagnostics(page);
  await installMathJaxCounter(page);
  await rememberSlideElements(page);

  await updateLiveFile(page, edited);
  await expect(
    page.locator('.dp-grid-card .ds-markdown', {
      hasText: 'Edited second page.',
    }),
  ).toBeVisible();
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(4);

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(1);
  expect(diagnostics.fitRuns).toBe(1);
  expect(await page.evaluate(() => (window as unknown as IncrementalWindow).__typesetCalls)).toBe(0);

  const remembered = await rememberedSlidePresence(page);
  const byTitle = new Map(remembered.map((item) => [item.title, item]));
  for (const title of ['Page One', 'Page Three', 'Page Four']) {
    expect(byTitle.get(title)).toMatchObject({ present: true, sameId: true });
  }
  expect(byTitle.get('Page Two')?.present).toBe(false);

  const state = await liveState(page);
  expect(state.writes).toBe(0);
  expect(errors).toEqual([]);
});

test('insert/delete/reorder keeps stable scenes, anchors, footnote ids and updates labels', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const source = `slidenumbers: true
slidecount: true

# Alpha

Alpha text.

---

# Link

[Jump to destination](#dest).

---

# Target

<a name="dest"></a>

Target text.

---

# Notes

First footnote[^n].

---

# Notes Two

Second footnote[^m].

---

# Extra

Extra text.

---

# Definitions

[^n]: First note.

[^m]: Second note.`;
  const edited = `slidenumbers: true
slidecount: true

# New

New first page.

---

# Target

<a name="dest"></a>

Target text.

---

# Link

[Jump to destination](#dest).

---

# Notes

First footnote[^n].

---

# Notes Two

Second footnote[^m].

---

# Definitions

[^n]: First note.

[^m]: Second note.`;

  await installFileDriver(page, source, 'incremental-structure.md');
  await page.setViewportSize({ width: 1600, height: 2600 });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(7);
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(7, { timeout: 30_000 });

  await installSceneDiagnostics(page);
  await rememberSlideElements(page);
  const idsBefore = await footnoteIds(page);
  expect(idsBefore.length).toBeGreaterThan(0);
  expect(new Set(idsBefore).size).toBe(idsBefore.length);

  await updateLiveFile(page, edited);
  await expect(page.locator('.dp-grid-card')).toHaveCount(6);
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(6, { timeout: 30_000 });
  await expect(
    page.locator('.dp-grid-card .ds-markdown', { hasText: 'New first page.' }),
  ).toBeVisible();

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(1);
  expect(diagnostics.fitRuns).toBe(1);

  const remembered = await rememberedSlidePresence(page);
  const byTitle = new Map(remembered.map((item) => [item.title, item]));
  for (const title of ['Link', 'Target', 'Notes', 'Notes Two', 'Definitions']) {
    expect(byTitle.get(title)).toMatchObject({ present: true, sameId: true });
  }
  for (const title of ['Alpha', 'Extra']) {
    expect(byTitle.get(title)?.present).toBe(false);
  }

  const idsAfter = await footnoteIds(page);
  expect(idsAfter).toEqual(idsBefore);
  expect(new Set(idsAfter).size).toBe(idsAfter.length);

  const targetCard = page
    .locator('.dp-grid-card')
    .filter({ has: page.locator('.ds-markdown h1', { hasText: 'Target' }) });
  await expect(targetCard.locator('.ds-slide-number')).toHaveText('2 / 6');
  await expect(targetCard).toHaveAttribute('data-slide-index', '1');

  await page
    .locator('.dp-grid-card a.ds-anchor-link[data-ds-anchor-id="dest"]')
    .click();
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'data-slide-index',
    '1',
  );

  const state = await liveState(page);
  expect(state.writes).toBe(0);
  expect(errors).toEqual([]);
});

test('page number and document title settings update without scene preparation', async ({
  page,
}) => {
  const source = `title: Before title

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.`;
  const edited = `title: After title
slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.`;

  await installFileDriver(page, source, 'incremental-settings.md');
  await page.setViewportSize({ width: 1600, height: 2000 });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(3);
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator('.ds-slide-number')).toHaveCount(0);

  await installSceneDiagnostics(page);
  await rememberSlideElements(page);

  await updateLiveFile(page, edited);
  await expect(page).toHaveTitle(/After title/);
  await expect(page.locator('.ds-slide-number')).toHaveText([
    '1 / 3',
    '2 / 3',
    '3 / 3',
  ]);

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(0);
  expect(diagnostics.fitRuns).toBe(0);

  const remembered = await rememberedSlidePresence(page);
  expect(remembered).toHaveLength(3);
  expect(remembered.every((item) => item.present && item.sameId)).toBe(true);

  const state = await liveState(page);
  expect(state.writes).toBe(0);
  await expect(page.locator('.ds-slide')).toHaveCount(3);
});


test('single view current and neighbour scenes survive a source insert', async ({
  page,
}) => {
  const source = `slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.

---

# Page Four

Four.`;
  const edited = `slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.

---

# Page Four

Four.

---

# Page Five

Five.`;

  await installFileDriver(page, source, 'incremental-single.md');
  await page.setViewportSize({ width: 1600, height: 2000 });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(4);
  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect(
    page.locator('.dp-single-viewport .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(
    page.locator('.dp-scene-prefetch .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(
    page.locator('.dp-single-viewport .ds-slide-number'),
  ).toHaveText('1 / 4');

  await installSceneDiagnostics(page);
  await rememberElements(page, '.dp-single-viewport .ds-slide');

  await updateLiveFile(page, edited);
  await expect(
    page.locator('.dp-single-viewport .ds-slide-number'),
  ).toHaveText('1 / 5');

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(0);
  expect(diagnostics.fitRuns).toBe(0);
  expect(
    (await rememberedElementsPresent(page, '.dp-single-viewport .ds-slide')).every(Boolean),
  ).toBe(true);
  expect((await liveState(page)).writes).toBe(0);
});

test('presentation overlay current and neighbour scenes survive a source insert', async ({
  page,
}) => {
  const source = `slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.

---

# Page Four

Four.`;
  const edited = `slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.

---

# Page Four

Four.

---

# Page Five

Five.`;

  await installFileDriver(page, source, 'incremental-present.md');
  await page.setViewportSize({ width: 1600, height: 2000 });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(4);
  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect(
    page.locator('.dp-single-viewport .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(
    page.locator('.dp-scene-prefetch .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(
    page.locator('.present-overlay .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(
    page.locator('.dp-scene-prefetch .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('.present-counter')).toContainText('1 / 4');

  await installSceneDiagnostics(page);
  await rememberElements(page, '.present-overlay .ds-slide');

  await updateLiveFile(page, edited);
  await expect(page.locator('.present-counter')).toContainText('1 / 5');

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(0);
  expect(diagnostics.fitRuns).toBe(0);
  expect(
    (await rememberedElementsPresent(page, '.present-overlay .ds-slide')).every(Boolean),
  ).toBe(true);
  expect((await liveState(page)).writes).toBe(0);
});

test('presenter window current and next scenes survive a page-label source update', async ({
  page,
  context,
}) => {
  const source = `# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.`;
  const edited = `slidenumbers: true
slidecount: true

# Page One

One.

---

# Page Two

Two.

---

# Page Three

Three.`;

  await installFileDriver(page, source, 'incremental-presenter.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(3);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter.locator('.presenter-shell')).toBeVisible();
  await expect(
    presenter.locator('.presenter-current .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(
    presenter.locator('.presenter-next .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(1, { timeout: 30_000 });
  await expect(presenter.locator('.presenter-current .ds-slide-number')).toHaveCount(0);

  await installSceneDiagnostics(presenter);
  await rememberElements(
    presenter,
    '.presenter-current .ds-slide, .presenter-next .ds-slide',
  );

  await updateLiveFile(page, edited);
  await expect(
    presenter.locator('.presenter-current .ds-slide-number'),
  ).toHaveText('1 / 3');

  const diagnostics = await readSceneDiagnostics(presenter);
  expect(diagnostics.prepared).toBe(0);
  expect(diagnostics.fitRuns).toBe(0);
  expect(
    (
      await rememberedElementsPresent(
        presenter,
        '.presenter-current .ds-slide, .presenter-next .ds-slide',
      )
    ).every(Boolean),
  ).toBe(true);
  expect((await liveState(page)).writes).toBe(0);
});

test('100-slide deck reuses 99 prepared scenes after a local save', async ({ page }) => {
  const source = Array.from(
    { length: 100 },
    (_, index) => `# Slide ${index + 1}\n\nBody for slide ${index + 1}.`,
  ).join('\n\n---\n\n');
  const editedPages = source.split('\n\n---\n\n');
  editedPages[52] = '# Slide 53\n\nEdited page 53.\n\nExtra line.';
  const edited = editedPages.join('\n\n---\n\n');

  await installFileDriver(page, source, 'incremental-hundred.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(100);

  await page.evaluate(async () => {
    const cards = Array.from(document.querySelectorAll('.dp-grid-card'));
    for (const card of cards) {
      card.scrollIntoView({ block: 'center' });
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    cards[52]?.scrollIntoView({ block: 'center' });
  });
  await expect(page.locator('.dp-grid-card .ds-slide')).toHaveCount(100, {
    timeout: 60_000,
  });
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(100, { timeout: 60_000 });

  await installSceneDiagnostics(page);
  await rememberElements(page, '.dp-grid-card .ds-slide');

  await updateLiveFile(page, edited);
  await expect(
    page.locator('.dp-grid-card .ds-markdown', { hasText: 'Edited page 53.' }),
  ).toBeVisible();
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]'),
  ).toHaveCount(100, { timeout: 60_000 });

  const diagnostics = await readSceneDiagnostics(page);
  expect(diagnostics.prepared).toBe(1);
  expect(diagnostics.fitRuns).toBe(1);

  const remembered = await rememberedElementsPresent(
    page,
    '.dp-grid-card .ds-slide',
  );
  expect(remembered).toHaveLength(100);
  expect(remembered.filter(Boolean)).toHaveLength(99);
});
