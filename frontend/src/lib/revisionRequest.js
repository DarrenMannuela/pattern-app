// Turning a saved revision back into a request, and finding the hand edits
// that belong with a design.

/** A saved revision's options as the body the preview and mockup endpoints take. */
export function requestFromOptions(options = {}) {
  const { addOns, ...rest } = options || {};
  return { ...rest, accessories: addOns?.accessories || [] };
}

const GENDERS = { male: "male", female: "female" };
const variantKey = (gender, block) => `${GENDERS[gender] || "unisex"}|${block || ""}`;

/** How a variant is named to the pattern maker: "male, shop block". */
export function variantLabel(gender, block) {
  return `${GENDERS[gender] || "unisex"}, ${block === "konveksi" ? "shop block" : "classic block"}`;
}

/**
 * The hand edits of the most recent revision drafted for the same variant
 * (gender and block): male edits never land on a female pattern, and
 * switching back to male brings the male edits back.
 */
export function editsForVariant(mockups, gender, block) {
  const want = variantKey(gender, block);
  const latest = [...(mockups || [])]
    .sort((a, b) => b.version - a.version)
    .find((m) => variantKey(m.options?.gender, m.options?.block) === want);
  return latest?.options?.edits || [];
}
