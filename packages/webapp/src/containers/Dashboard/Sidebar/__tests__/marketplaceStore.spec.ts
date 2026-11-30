// @ts-nocheck
import { deepdash } from '@/utils/deep';
import { resolveMarketplaceStore } from '../marketplaceStore';

const menu = () => [
  {
    text: 'System',
    type: 'GROUP',
    children: [
      { text: 'Apps', type: 'LINK', href: '/marketplace/installed' },
      { text: 'Browse apps', type: 'LINK', href: '', marketplaceStore: true },
    ],
  },
];

const texts = (items) =>
  deepdash.reduceDeep(items, (all, item) => [...all, item.text], [], {
    childrenPath: 'children',
  });

describe('resolveMarketplaceStore', () => {
  it('passes a null menu through, as filterDeep gives for an emptied section', () => {
    // This was the blank page: a null here was read as an item.
    expect(resolveMarketplaceStore(null, null)).toBeNull();
    expect(
      resolveMarketplaceStore(null, 'https://marketplace.example/'),
    ).toBeNull();
  });

  it('really is given null by filterDeep when a filter leaves nothing', () => {
    const emptied = deepdash.filterDeep([{ text: 'Gone' }], () => false, {
      childrenPath: 'children',
    });

    expect(emptied).toBeNull();
    expect(() => resolveMarketplaceStore(emptied, null)).not.toThrow();
  });

  it('hides "Browse apps" when no store is configured', () => {
    expect(texts(resolveMarketplaceStore(menu(), null))).toEqual([
      'System',
      'Apps',
    ]);
  });

  it('points "Browse apps" at the configured store', () => {
    const resolved = resolveMarketplaceStore(
      menu(),
      'https://marketplace.example/',
    );
    const browse = resolved[0].children.find((item) => item.marketplaceStore);

    expect(browse.href).toBe('https://marketplace.example/');
    expect(resolved[0].children[0].href).toBe('/marketplace/installed');
  });
});
