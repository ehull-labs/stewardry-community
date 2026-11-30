// @ts-nocheck — no @types/jest in this workspace, so describe/it/expect are
// unknown to tsc. Every other spec here does the same; installing @types/jest
// as a dev dependency would be the better answer and is a change to the
// lockfile and the Docker build, so it is left as its own piece of work.
import React from 'react';
import { linkedSentence } from '@/utils/linkedSentence';

/**
 * That the terms and privacy links are real links.
 *
 * They were `<Link to={'#'}>` — and worse, they were passed as React elements
 * to a formatter that produces a string, so the renderers never ran at all.
 * What shipped was two anchors from the translated text with no destination,
 * on a form asking people to agree to documents they could not open.
 */
describe('composing a sentence with links in it', () => {
  const TERMS = '⟦terms⟧';
  const PRIVACY = '⟦privacy⟧';

  const link = (href: string) => <a href={href}>x</a>;

  it('replaces each sentinel with its element', () => {
    const parts = linkedSentence(`Agree to ${TERMS} and ${PRIVACY}.`, {
      [TERMS]: link('/terms'),
      [PRIVACY]: link('/privacy'),
    });

    const elements = parts.filter(React.isValidElement);
    expect(elements).toHaveLength(2);
    expect((elements[0] as any).props.children.props.href).toBe('/terms');
    expect((elements[1] as any).props.children.props.href).toBe('/privacy');
  });

  it('keeps the words around them, in the order the sentence had', () => {
    const parts = linkedSentence(`Agree to ${TERMS} and ${PRIVACY}.`, {
      [TERMS]: link('/terms'),
      [PRIVACY]: link('/privacy'),
    });

    const text = parts.filter((p) => typeof p === 'string').join('');
    expect(text).toBe('Agree to  and .');
  });

  it('follows a translation that reorders them', () => {
    // Word order is the translator's to change; the links have to follow it.
    const parts = linkedSentence(`${PRIVACY} och ${TERMS} godkänns.`, {
      [TERMS]: link('/terms'),
      [PRIVACY]: link('/privacy'),
    });
    const hrefs = parts
      .filter(React.isValidElement)
      .map((el: any) => el.props.children.props.href);

    expect(hrefs).toEqual(['/privacy', '/terms']);
  });

  it('leaves a sentence with no sentinels alone', () => {
    const parts = linkedSentence('Nothing to link here.', {
      [TERMS]: link('/terms'),
    });

    expect(parts.join('')).toBe('Nothing to link here.');
  });

  it('never renders a placeholder as visible text', () => {
    // The failure that would look most like the original bug: the sentinel
    // surviving into the page because the split missed it.
    const parts = linkedSentence(`Agree to ${TERMS}.`, {
      [TERMS]: link('/terms'),
    });

    const text = parts.filter((p) => typeof p === 'string').join('');
    expect(text).not.toContain('terms');
    expect(text).not.toContain('⟦');
  });
});
