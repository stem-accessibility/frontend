// Wording for what reading a picture makes, in one place.

/** What reading a picture makes, by the kind it is read as. Kept here so the wording is in one place. */
export const MAKES: Record<"diagram" | "circuit", string[]> = {
  diagram: [
    "The boxes and arrows, for you to check against your picture and correct in the editor.",
    "Then, in the editor: a description, alt text, a navigable outline, a table, a tactile graphic and braille.",
  ],
  circuit: [
    "The parts and wires, for you to check against your picture and correct in the editor.",
    "A short alt text and a long description.",
    "Then, in the editor: connections, a truth table, tactile graphics and braille.",
  ],
};
