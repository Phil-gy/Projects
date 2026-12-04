/** Match by unchanged text, not an array index that could point to a different step after editing.
 * @param {string[]} instructions
 * @param {{text: string, title: string, ingredients: string[]}[] | null | undefined} details
 */
export function stepDetails(instructions, details) {
  const key = (/** @type {string} */ value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return instructions.map((text) => {
    const matches = (details || []).filter((item) => key(item.text) === key(text));
    return matches.length === 1 && instructions.filter((line) => key(line) === key(text)).length === 1
      ? { ...matches[0], text } : { text, title: "", ingredients: [] };
  });
}
