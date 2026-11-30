import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A link to app.stewardry.co.uk shared in LinkedIn, Slack, a chat app and the
 * rest shows the large Stewardry card, not a bare URL. Crawlers do not run
 * the app, so the tags have to be in index.html itself.
 */
describe('share image', () => {
  const root = resolve(__dirname, '../..');
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const IMAGE = 'https://app.stewardry.co.uk/og-image.png';

  it('is published as a 1200x630 PNG', () => {
    const png = readFileSync(resolve(root, 'public/og-image.png'));

    expect(png.toString('hex', 0, 8)).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it('is named by the Open Graph and Twitter tags, with an absolute URL', () => {
    expect(html).toContain(`property="og:image" content="${IMAGE}"`);
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toMatch(/property="og:image:alt"\s+content="[^"]{20,}"/);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(`name="twitter:image" content="${IMAGE}"`);
  });

  it('gives the card a title, description and URL', () => {
    expect(html).toMatch(/property="og:title" content="[^"]+"/);
    expect(html).toMatch(/property="og:description"\s+content="[^"]{20,}"/);
    expect(html).toContain(
      'property="og:url" content="https://app.stewardry.co.uk/"',
    );
    expect(html).toContain('property="og:site_name" content="Stewardry"');
  });
});
