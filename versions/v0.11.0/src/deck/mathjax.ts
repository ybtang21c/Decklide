interface MathJaxApi {
  startup?: {
    promise?: Promise<unknown>;
  };
  typesetPromise?: (elements?: Element[]) => Promise<unknown>;
  typesetClear?: (elements?: Element[]) => void;
}

declare global {
  interface Window {
    MathJax?: MathJaxApi;
  }
}

let loadPromise: Promise<void> | null = null;
let loaded = false;

const MATHJAX_CONFIG = {
  loader: {
    load: ['ui/safe'],
  },
  tex: {
    inlineMath: [['\\(', '\\)']],
    displayMath: [['\\[', '\\]']],
    processEscapes: true,
  },
  chtml: {
    mtextInheritFont: true,
  },
  options: {
    enableMenu: true,
    safeOptions: {
      allow: {
        URLs: 'none',
        classes: 'safe',
        cssIDs: 'safe',
        styles: 'safe',
      },
      safeProtocols: {
        http: false,
        https: false,
        file: false,
        javascript: false,
        data: false,
      },
    },
  },
  startup: {
    typeset: false,
  },
};

function scriptUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return new URL(`${base}mathjax/tex-chtml.js`, window.location.href).toString();
}

export function loadMathJax(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<void>((resolve, reject) => {
    const base = import.meta.env.BASE_URL || '/';
    window.MathJax = {
      ...MATHJAX_CONFIG,
      output: {
        font: 'mathjax-newcm',
        fontPath: `${base}mathjax/output/fonts/%%FONT%%`,
      },
    } as MathJaxApi;

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-ds-mathjax]',
    );
    const script = existing ?? document.createElement('script');
    script.dataset.dsMathjax = 'true';
    script.async = true;

    const finish = async (): Promise<void> => {
      try {
        const mathJax = window.MathJax;
        if (!mathJax) throw new Error('MathJax 未初始化');
        if (mathJax.startup?.promise) await mathJax.startup.promise;
        if (typeof mathJax.typesetPromise !== 'function') {
          throw new Error('MathJax typesetPromise 不可用');
        }
        loaded = true;
        resolve();
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    };

    if (existing) {
      void finish();
      return;
    }

    script.src = scriptUrl();
    script.onload = () => {
      void finish();
    };
    script.onerror = () => {
      reject(new Error('MathJax 本地资源加载失败'));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    loadPromise = null;
    loaded = false;
    throw error;
  });

  return loadPromise;
}

let typesettingQueue: Promise<void> = Promise.resolve();

export function typesetMath(root: ParentNode): Promise<boolean> {
  const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-ds-math]'));
  if (elements.length === 0) return Promise.resolve(true);

  return loadMathJax()
    .then(
      () =>
        new Promise<boolean>((resolve) => {
          typesettingQueue = typesettingQueue
            .catch(() => undefined)
            .then(async () => {
              try {
                const mathJax = window.MathJax;
                if (!mathJax?.typesetPromise) {
                  resolve(false);
                  return;
                }
                // The elements may have been detached while waiting in the queue.
                if (elements.every((element) => !element.isConnected)) {
                  resolve(true);
                  return;
                }
                await mathJax.typesetPromise(elements);
                resolve(true);
              } catch (error) {
                console.warn('MathJax typeset failed', error);
                resolve(false);
              }
            });
        }),
    )
    .catch((error) => {
      console.warn('MathJax load failed', error);
      return false;
    });
}
