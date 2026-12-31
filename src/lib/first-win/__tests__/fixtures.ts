import {
  addNextTurn,
  pendingTurn,
  recordAnswer,
  startTurns,
  type TopicId,
  type Turn,
} from "@/lib/first-win/interview";

export const ANSWERS: Record<TopicId, string> = {
  kind: "property",
  wins: "See every overdue rent in one place\nStop rebuilding the owner report in Excel\nKnow which leases end soon",
  priority: "See every overdue rent in one place",
  who: "Our office manager could see who owes what without opening five spreadsheets.",
  today: "We export three reports and paste them together. It takes two hours every Monday.",
  never: "It must never show one owner another owner's tenants.",
  proof: "Pick one tenant I know is late and see the right amount.",
  budget: "25k_50k",
};

export const CONTACT = {
  name: "Sam Example",
  email: "sam@example-firm.test",
  company: "Example Firm",
  role: "Owner",
  teamSize: "2_10",
  decider: "me",
  timing: "now",
  website: "",
} as const;

/** The whole interview with the fixed questions, as it runs with no model. */
export function fixedInterview(overrides: Partial<Record<TopicId, string>> = {}): Turn[] {
  let turns = startTurns();
  for (let turn = pendingTurn(turns); turn; turn = pendingTurn(turns)) {
    turns = recordAnswer(turns, overrides[turn.topic] ?? ANSWERS[turn.topic]);
    turns = addNextTurn(turns, null);
  }
  return turns;
}

/** A small sound zip directory with these names. Enough for the content check. */
export function zipOf(names: string[], unpacked = 10): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const name of names) {
    const file = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(file.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt32LE(unpacked, 24);
    entry.writeUInt16LE(file.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, file);
    central.push(entry, file);
    offset += 30 + file.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

export const XLSX_PARTS = ["[Content_Types].xml", "xl/workbook.xml"];
