import React from 'react';

/**
 * Putting links inside a translated sentence, without innerHTML.
 *
 * react-intl-universal formats to a string, so a React element passed as a
 * variable arrives as "[object Object]" — which is how the signup form managed
 * to render two anchors that went nowhere and looked deliberate. Its getHTML()
 * would work, at the price of setting innerHTML on translated text.
 *
 * So a sentence is formatted with sentinels standing in for its links, then
 * split on them and reassembled with real elements. Word order stays the
 * translator's to change, and the addresses stay out of the string they are
 * translating.
 */

/**
 * Replaces each sentinel in a formatted sentence with the node it stands for.
 *
 * @param {string} sentence - The formatted sentence, sentinels included.
 * @param {Record<string, React.ReactNode>} slots - Sentinel to node.
 * @returns {React.ReactNode[]} The sentence, ready to render.
 */
export const linkedSentence = (
  sentence: string,
  slots: Record<string, React.ReactNode>,
): React.ReactNode[] => {
  const sentinels = Object.keys(slots);

  if (sentinels.length === 0) {
    return [sentence];
  }
  // Escaped: the sentinels are ours, but a regex built from data that was
  // never checked is a habit worth not having.
  const pattern = new RegExp(
    `(${sentinels.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g',
  );

  return sentence
    .split(pattern)
    .map((part, index) =>
      part in slots ? (
        <React.Fragment key={index}>{slots[part]}</React.Fragment>
      ) : (
        part
      ),
    );
};
