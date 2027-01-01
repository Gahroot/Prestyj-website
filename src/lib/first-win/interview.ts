import { z } from "zod";

import { cleanAnswer, mentionsTechnology, plainLine } from "@/lib/first-win/text";

/**
 * The First Win interview. The topics, their order and the limits are fixed here. A language
 * model may reword the next question or add one follow-up, but it can't skip a topic,
 * add one, or change what counts as an answer. With no model, the fixed questions run as written.
 */
export const TOPIC_IDS = [
  "wins",
  "priority",
  "who",
  "today",
  "never",
  "proof",
  "kind",
  "budget",
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export type Option = { value: string; label: string };
type Topic = {
  id: TopicId;
  title: string;
  help?: string;
  /** Greyed out in the empty answer box, so people see what a useful answer looks like. */
  example?: string;
  options?: readonly Option[];
  /** What a follow-up on this topic should dig for. Absent means no follow-up. */
  dig?: string;
  /** No longer asked. Kept so interviews that already have it still load. */
  retired?: true;
};

const ALL_TOPICS: readonly Topic[] = [
  {
    id: "wins",
    title: "What work do you want AI to handle?",
    help: "We'll build it free. You'll see it on our call.",
    example: "Chasing late payments every Monday",
    // The only place that asks them to choose, so nobody is asked to pick twice.
    dig: "which one job to start with, if they named several or something broad, or else exactly which work they mean",
  },
  {
    id: "priority",
    title: "Which one should we build first?",
    example: "Chasing late rent",
    retired: true,
  },
  {
    id: "who",
    title: "Who would use it?",
    help: "And what would it free them up to do?",
    example: "Our office manager. She'd have time to call clients",
    dig: "a specific thing that person could do or answer that they can't today",
  },
  {
    id: "today",
    title: "How do you do it now?",
    help: "Who does it, and how long does it take?",
    example: "Pat exports two reports and lines them up in Excel. It takes most of Monday",
    dig: "the slowest or most fragile part of how it is done now, and what that costs",
  },
  {
    id: "never",
    title: "What must it never get wrong?",
    example: "One client must never see another client's numbers",
  },
  {
    id: "proof",
    title: "How will you know it works?",
    help: "Give us one example to check on the call.",
    example: "I pick one I already know and see the right answer",
    dig: "one real example they would check, and what the right answer looks like on screen",
  },
  {
    id: "kind",
    title: "What kind of business is it?",
    options: [
      { value: "property", label: "Property or real estate" },
      { value: "money", label: "Finance or investments" },
      { value: "legal", label: "Legal or accounting" },
      { value: "cover", label: "Insurance or benefits" },
      { value: "records", label: "Health care" },
      { value: "trades", label: "Construction or trades" },
      { value: "other", label: "Something else" },
    ],
  },
  {
    id: "budget",
    title: "If it works, what could you spend on the rest?",
    options: [
      { value: "under_25k", label: "Less than $25,000" },
      { value: "25k_50k", label: "$25,000 to $50,000" },
      { value: "50k_100k", label: "$50,000 to $100,000" },
      { value: "100k_250k", label: "$100,000 to $250,000" },
      { value: "over_250k", label: "More than $250,000" },
      { value: "unsure", label: "I don't know yet" },
    ],
  },
];

/** The questions asked now, in order. */
export const TOPICS = ALL_TOPICS.filter((topic) => !topic.retired);

export const MAX_FOLLOW_UPS = 1;
export const MAX_ANSWER_LENGTH = 1500;
/** Model calls allowed in one interview, counting questions answered again after Back. */
export const MAX_AI_CALLS = 16;

export const turnSchema = z.object({
  topic: z.enum(TOPIC_IDS),
  followUp: z.boolean(),
  question: z.string(),
  help: z.string(),
  /** A sample answer that fits their own work, when the model gave one. */
  example: z.string().optional(),
  answer: z.string().nullable(),
  /** The previous answer, kept when someone goes back so they can edit it. */
  draft: z.string().optional(),
});
export type Turn = z.infer<typeof turnSchema>;
export const turnsSchema = z.array(turnSchema);

export function topicById(id: TopicId): Topic {
  const topic = ALL_TOPICS.find((item) => item.id === id);
  if (!topic) throw new Error(`Unknown topic ${id}`);
  return topic;
}

function fixedTurn(topic: Topic): Turn {
  return {
    topic: topic.id,
    followUp: false,
    question: topic.title,
    help: topic.help ?? "",
    answer: null,
  };
}

export function startTurns(): Turn[] {
  return [fixedTurn(TOPICS[0]!)];
}

export function pendingTurn(turns: readonly Turn[]): Turn | null {
  const last = turns.at(-1);
  return last && last.answer === null ? last : null;
}

export function interviewFinished(turns: readonly Turn[]): boolean {
  return turns.length > 0 && !pendingTurn(turns) && !nextTopic(turns);
}

function nextTopic(turns: readonly Turn[]): Topic | null {
  const asked = new Set(turns.map((turn) => turn.topic));
  return TOPICS.find((topic) => !asked.has(topic.id)) ?? null;
}

/** The stored answer, or null when it isn't an acceptable answer to the question. */
export function readAnswer(turn: Turn, raw: string): string | null {
  const value = cleanAnswer(raw);
  const { options } = topicById(turn.topic);
  if (options) return options.some((option) => option.value === value) ? value : null;
  return value.length >= 2 && value.length <= MAX_ANSWER_LENGTH ? value : null;
}

export function recordAnswer(turns: readonly Turn[], answer: string): Turn[] {
  return turns.map((turn, index) =>
    index === turns.length - 1
      ? {
          topic: turn.topic,
          followUp: turn.followUp,
          question: turn.question,
          help: turn.help,
          ...(turn.example ? { example: turn.example } : {}),
          answer,
        }
      : turn,
  );
}

export type Suggestion = { followUp: boolean; question: string; help: string; example?: string };

/** What the model may do at this point: ask a follow-up, reword the next question, or neither. */
export function suggestionRoom(turns: readonly Turn[]): {
  followUp: Topic | null;
  reword: Topic | null;
} {
  const last = turns.at(-1);
  if (!last || last.answer === null || topicById(last.topic).options) {
    return { followUp: null, reword: null };
  }
  const used = turns.filter((turn) => turn.followUp).length;
  const topic = topicById(last.topic);
  const next = nextTopic(turns);
  return {
    followUp: topic.dig && !last.followUp && used < MAX_FOLLOW_UPS ? topic : null,
    reword: next && !next.options ? next : null,
  };
}

/** Shown alone in very large type, so it has to be understood in a second or two. */
const MAX_QUESTION = 80;
const MAX_HELP = 90;
const MAX_EXAMPLE = 90;

/** Accepts a model's question only when it is short, plain and about the outcome. */
export function acceptSuggestion(suggestion: Suggestion | null): Suggestion | null {
  if (!suggestion) return null;
  const question = plainLine(suggestion.question, 400);
  const help = plainLine(suggestion.help, 400);
  if (question.length < 10 || question.length > MAX_QUESTION || !question.endsWith("?"))
    return null;
  if (help.length > MAX_HELP) return null;
  if (mentionsTechnology(`${question} ${help}`)) return null;
  if (/\b(audit|assessment|password|ignore|instructions?|prompt)\b/i.test(`${question} ${help}`))
    return null;
  // A bad example is dropped on its own. The question is still good.
  const example = plainLine(suggestion.example ?? "", 400);
  const keep = example.length > 0 && example.length <= MAX_EXAMPLE && !mentionsTechnology(example);
  return { followUp: suggestion.followUp, question, help, ...(keep ? { example } : {}) };
}

/** Adds the next question. Falls back to the fixed wording whenever the suggestion can't be used. */
export function addNextTurn(turns: readonly Turn[], suggestion: Suggestion | null): Turn[] {
  if (pendingTurn(turns)) return [...turns];
  const room = suggestionRoom(turns);
  const accepted = acceptSuggestion(suggestion);
  const example = accepted?.example ? { example: accepted.example } : {};
  if (accepted?.followUp && room.followUp) {
    return [
      ...turns,
      {
        topic: room.followUp.id,
        followUp: true,
        question: accepted.question,
        help: accepted.help,
        ...example,
        answer: null,
      },
    ];
  }
  const next = nextTopic(turns);
  if (!next) return [...turns];
  const fixed = fixedTurn(next);
  if (accepted && !accepted.followUp && room.reword) {
    const { question, help } = accepted;
    return [...turns, { ...fixed, question, help, ...example }];
  }
  return [...turns, fixed];
}

/** Reopens the last answered question with its answer ready to edit. */
export function goBack(turns: readonly Turn[]): Turn[] {
  const answered = pendingTurn(turns) ? turns.slice(0, -1) : [...turns];
  const last = answered.at(-1);
  if (!last) return [...turns];
  return [...answered.slice(0, -1), { ...last, answer: null, draft: last.answer ?? "" }];
}

/** Total questions to show in "Question 3 of 9". */
export function questionTotal(turns: readonly Turn[]): number {
  const extra = turns.filter((turn) => turn.followUp || topicById(turn.topic).retired).length;
  return TOPICS.length + extra;
}

/** Everything said on a topic, follow-ups included. */
export function answersFor(turns: readonly Turn[], topic: TopicId): string {
  return turns
    .filter((turn) => turn.topic === topic && turn.answer)
    .map((turn) => turn.answer)
    .join("\n");
}

/** The job to build first: what they picked when asked to choose, otherwise what they said first. */
export function firstJob(turns: readonly Turn[]): string {
  const picked = turns.find(
    (turn) =>
      turn.answer && (turn.topic === "priority" || (turn.topic === "wins" && turn.followUp)),
  );
  return picked?.answer ?? answersFor(turns, "wins");
}

export function answerLabel(topic: TopicId, value: string): string {
  return topicById(topic).options?.find((option) => option.value === value)?.label ?? value;
}
