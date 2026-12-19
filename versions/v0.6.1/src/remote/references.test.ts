import { describe, expect, it } from 'vitest';
import { parseDeck } from '../deck/parser';
import { collectRemoteMediaReferences } from './references';

describe('collectRemoteMediaReferences', () => {
  it('collects normalized remote images from bodies, footers and notes', () => {
    const deck = parseDeck(`---
footer: "![remote footer](https://example.com/footer.png)"
---
# One

![remote body](https://example.com/body.png#frag)

^ ![remote note](https://example.com/note.png)

---

# Two

![remote body again](//example.com/body.png)
`);
    expect(deck.slides).toHaveLength(2);
    const refs = collectRemoteMediaReferences(deck);
    const byUrl = new Map(refs.map((ref) => [`${ref.kind}:${ref.url}`, ref]));
    expect(byUrl.get('image:https://example.com/body.png')).toMatchObject({
      slides: [0, 1],
      surfaces: ['body'],
    });
    expect(byUrl.get('image:https://example.com/note.png')).toMatchObject({
      slides: [0],
      surfaces: ['notes'],
    });
    expect(byUrl.get('image:https://example.com/footer.png')).toMatchObject({
      slides: [0, 1],
      surfaces: ['footer'],
    });
    expect(refs.filter((ref) => ref.kind === 'image')).toHaveLength(3);
  });

  it('collects remote video references separately from images', () => {
    const deck = parseDeck('# Video\n\n![video](https://example.com/demo.mp4)\n');
    const refs = collectRemoteMediaReferences(deck);
    expect(refs).toEqual([
      {
        url: 'https://example.com/demo.mp4',
        kind: 'video',
        slides: [0],
        surfaces: ['body'],
      },
    ]);
  });

  it('collects the global background for every slide', () => {
    const deck = parseDeck(
      'background-image: https://example.com/global.png\n\n# One\n\n---\n\n# Two\n',
    );
    expect(deck.slides).toHaveLength(2);
    expect(collectRemoteMediaReferences(deck)).toEqual([
      {
        url: 'https://example.com/global.png',
        kind: 'image',
        slides: [0, 1],
        surfaces: ['body'],
      },
    ]);
  });
});
