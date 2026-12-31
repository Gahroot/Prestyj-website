/**
 * Cleaning for prospect and model text. Both are untrusted data: they may never carry
 * formatting, links or hidden characters into a page, an email or a build brief.
 */

// Control, zero-width and text-direction characters can hide or reorder words.
const HIDDEN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;

export function cleanAnswer(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(HIDDEN, "").trim();
}

/** One plain line: no line breaks, links, markup or em dashes. */
export function plainLine(value: string, max: number): string {
  const line = cleanAnswer(value)
    .replace(LINK, "")
    .replace(/[`<>{}|\\*]/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/^[\s#\-+=~_.]+/, "")
    .trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** "Never show X" and "It must never show X" both read as "Show X" under "It must never". */
export function withoutNever(value: string): string {
  const rest = value.replace(/^\s*(?:it\s+)?(?:(?:must|should|can|could)\s+)?never\s+/i, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/**
 * Technology names. A brief describes what someone can do, never how it is built, so these are
 * replaced even when a prospect typed them. Words with an everyday meaning ("react", "go",
 * "access") are matched only in their technology form.
 */
const TECH = new RegExp(
  [
    "React(?:\\.?js|[ -]Native)",
    "Next\\.?js",
    "Node(?:\\.?js)",
    "Vue(?:\\.?js)?",
    "Angular(?:\\.?js)?",
    "Svelte(?:Kit)?",
    "Tailwind(?: ?CSS)?",
    "TypeScript",
    "JavaScript",
    "Python",
    "PHP",
    "Golang",
    "Kotlin",
    "Rust(?=\\s+(?:backend|server|service|code|app))",
    "Ruby on Rails",
    "Django",
    "FastAPI",
    "Laravel",
    "\\.NET(?: Core)?",
    "C\\+\\+",
    "C#",
    "HTML5?",
    "CSS3?",
    "Postgre(?:s|SQL)",
    "MySQL",
    "MariaDB",
    "SQLite",
    "SQL Server",
    "NoSQL",
    "SQL",
    "MongoDB",
    "Redis",
    "Supabase",
    "Firebase",
    "Prisma",
    "GraphQL",
    "REST(?:ful)? APIs?",
    "Docker",
    "Kubernetes",
    "micro-?services?",
    "serverless",
    "LangChain",
    "vector (?:database|store)s?",
    "databases?",
    "back-?end",
    "front-?end",
    "tech stack",
    "frameworks?",
  ]
    .map((term) => `(?<![\\w.])${term}(?![\\w])`)
    .join("|"),
  "gi",
);
/** "React" alone is a technology; "react to", "react when" and "React quickly" are not. */
const REACT = /(?<=\S )React\b(?! (?:to|when|if|before|after|fast|quickly|in|on|at)\b)/g;

export function mentionsTechnology(value: string): boolean {
  TECH.lastIndex = 0;
  REACT.lastIndex = 0;
  return TECH.test(value) || REACT.test(value);
}

export function withoutTechnology(value: string): string {
  return value
    .replace(TECH, "software")
    .replace(REACT, "software")
    .replace(/\b(software)(?:[ ,/]+(?:and )?software)+\b/gi, "$1");
}
