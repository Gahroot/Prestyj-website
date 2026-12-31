const plain = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Finds the one demo a name means. Never guesses, so a change can't go to the wrong client. */
export function pickDemo<T extends { id: string; company: string }>(
  demos: readonly T[],
  name: string,
): { demo: T; problem?: never } | { demo?: never; problem: string } {
  const wanted = plain(name);
  const names = (list: readonly T[]) =>
    list.map((demo) => `  ${demo.company}  (id ${demo.id})`).join("\n");
  if (!wanted) return { problem: `Which client?\n${names(demos)}` };
  const byId = demos.find((demo) => demo.id === name.trim());
  if (byId) return { demo: byId };
  const exact = demos.filter((demo) => plain(demo.company) === wanted);
  const matches = exact.length
    ? exact
    : demos.filter((demo) => wanted.split(" ").every((word) => plain(demo.company).includes(word)));
  if (matches.length === 1) return { demo: matches[0]! };
  if (matches.length === 0) {
    return { problem: `No demo for "${name}". There is:\n${names(demos) || "  nothing yet"}` };
  }
  return { problem: `"${name}" fits more than one client. Use the id:\n${names(matches)}` };
}
