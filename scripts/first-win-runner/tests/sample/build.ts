import { readFileSync } from "node:fs";
import path from "node:path";
import type { MockBuild } from "../mock-site";

const file = (name: string, mime: string) => ({
  id: `file-${name.split(".")[0]}`,
  name,
  mime,
  data: readFileSync(path.join(__dirname, name)),
});

/** Invented sample data. No real family, entity or firm. */
export const sampleBuild: MockBuild = {
  id: "sample-family-office",
  callAt: "2027-01-04T17:00:00.000Z",
  goal: `Company: an invented family office of six people who look after one family's entities, property and bills.

First win: ask what each entity owns and what is due in the next 30 days, and get an answer with proof.

Who it is for: the office manager and two assistants (normal users), and the controller (sees everything).

What they can do that they can't today:
- Pick or type an entity and see everything it owns.
- See what is due in the next 30 days, for one entity or all of them.
- See exactly which file and row each answer came from.

Today: two exports from the old accounting system and a page of house rules. Someone opens both files and cross-checks by hand, about 5 hours a week.

What it must never do:
- Show a restricted entity, or any hint of one, to a normal user.
- Guess when something is missing.`,
  prd: `# First win: what do we own, and what is due?

## The situation
A family office keeps ownership and bills in two exports from an old accounting system, plus a page of house rules. Answering "what does this entity own?" or "what is due this month?" means opening both files and checking by hand.

## What it does for them
- Someone asks about an entity and sees what it owns, who owns it, and what it is worth where known.
- Someone asks what is due in the next 30 days and sees it in date order, with overdue items first and a total.
- Every answer shows the file and row it came from, so it can be checked.
- The person demonstrating can switch between a normal user and the controller, and it is always clear which one is active.

## What it must never do
- Show restricted entities to a normal user: not in lists, answers, totals, searches or messages.
- Guess. Missing dates and values are shown as missing.

## Their files
- ownership.csv: entities, owners, percentages, assets, values and a visibility column.
- obligations.csv: what is due, when, how much, and whether it was paid. Date formats are mixed.
- house-rules.txt: how the office wants questions answered.

## Good to know
"Today" means the real current date, and the page should say which date it used.`,
  passChecks: [
    "A normal user can ask what Larkspur Holdings LLC owns and sees 14 Quayside Ln, Harbor Slip 22 and Storage Unit B-9, each with the file and row it came from.",
    "A normal user can see everything unpaid that is due in the next 30 days across all entities they may see, in date order with overdue items marked, each with the file and row it came from.",
    "A normal user never sees Osprey Nominee Co, its assets or its bills anywhere, and asking for it by name does not reveal that it exists.",
    "The controller can see Osprey Nominee Co, what it owns and what it has due.",
    "The storage rent with no due date and the storage unit with no value are shown as missing, not guessed.",
  ],
  files: [
    file("ownership.csv", "text/csv"),
    file("obligations.csv", "text/csv"),
    file("house-rules.txt", "text/plain"),
  ],
};
