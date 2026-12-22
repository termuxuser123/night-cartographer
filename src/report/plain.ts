import type { FixJob, NightFacts } from "./facts.js";

/** Plain words for what tools say: SonarQube messages, error texts and long reasons, each cut to one line. */

/**
 * SonarQube messages said shorter. Matched on the whole message, not the rule: one rule can ask for
 * opposite things. A message with no entry is shown as it is, cut to its first sentence.
 */
const PLAIN_MESSAGES: readonly (readonly [RegExp, string])[] = [
  [/^Provide a compare function that depends on "String\.localeCompare".*$/, "Use localeCompare when sorting text"],
  [/^Provide a compare function to avoid sorting elements alphabetically\.$/, "Give this sort a compare function, so it doesn't sort alphabetically"],
  [/^Refactor this function to not always return the same value\.$/, "This function always returns the same value"],
  [/^This framework implicitly discloses version information by default\..*$/, "The web framework reveals its version by default"],
  [/^Remove this use of the output from "([^"]+)"; .*$/, "Don't use the result of `$1`, it returns nothing"],
  [/^Consider using "forEach" instead of "map" .*$/, "Use forEach instead of map, because the result isn't used"],
  [/^Do not pass function `([^`]+)` directly to `([^`]+)`\.$/, "Don't pass `$1` directly to `$2`"],
  [/^Make sure not using "noopener" is safe here\.$/, "Check that opening this link without noopener is safe"],
  [/^Promise-returning function provided to .* where a void return was expected\.$/, "An async function is used where its result is ignored"],
  [/^Expected the Promise rejection reason to be an Error\.$/, "Reject promises with an Error object"],
  [/^Avoid non-native interactive elements\..*$/, "Use a native HTML element for this control"],
  [/^Add an initial value to this "reduce\(\)" call\.$/, "Give this reduce() call an initial value"],
  [/^Do not use "([^"]+)" to declare a (\w+) - use another name\.$/, "Don't name a $2 $1, that name is built in"],
  [/^Do not use an object literal as default for parameter `([^`]+)`\.$/, "Don't use an object literal as the default for `$1`"],
  [/^Do not use an object literal as default\.$/, "Don't use an object literal as a default value"],
  [/^Simplify this regular expression to reduce its runtime.*$/, "Simplify this regular expression, it can get very slow"],
  [/^Prefer `([^`]+)` over `([^`]+)`\.$/, "Use `$1` instead of `$2`"],
  [/^Make sure using a hardcoded IP address (\S+) is safe here\.$/, "Check that the hardcoded IP address $1 is safe"],
  [/^Log Injection via unsanitized user input$/, "User input is written to the log unchecked"],
  [/^Path Traversal via faulty LLM-supplied CLI arguments$/, "Command-line arguments could reach files they shouldn't"],
];

/** Error texts said in plain words; the first match wins. */
const PLAIN_CAUSES: readonly (readonly [RegExp, string])[] = [
  [/Claude Code stopped before it answered/i, "Claude stopped answering partway through"],
  [/provider stream failed/i, "the AI provider's answer broke off"],
  [/no space left|ENOSPC/i, "the disk was full"],
  [/could not read Username|authentication failed/i, "I couldn't sign in to git"],
  [/^git (fetch|push|clone)\b/i, "git $1 didn't work"],
  [/timed out|ETIMEDOUT/i, "it took too long"],
];

/** One line of at most `max` characters, cut at a word, with no HTML and no half-open code span. */
export function shorten(text: string, max: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  let short = line;
  if (line.length > max) {
    const space = line.lastIndexOf(" ", max - 2);
    const cut = line.slice(0, space > max / 2 ? space : max - 2).replace(/[\s,;:]+$/, "");
    short = `${cut}…${cut.split("`").length % 2 === 0 ? "`" : ""}`;
  }
  // Odd parts are inside a code span, where `<` is already plain text.
  return short.split("`").map((part, i) => (i % 2 === 0 ? part.replaceAll("<", "&lt;") : part)).join("`");
}

/** Up to the first full stop that is followed by a new sentence. */
export function firstSentence(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return /^.*?[.!?](?=\s+[A-Z0-9`"'(]|$)/.exec(line)?.[0] ?? line;
}

const MAX_ISSUE = 90;

/** What SonarQube said about this job's code, as one short line. */
export function plainIssue(job: Pick<FixJob, "message" | "rule" | "issueKey">): string {
  const { message } = job;
  if (message === undefined) return `SonarQube issue ${job.rule ?? job.issueKey}`;
  const known = PLAIN_MESSAGES.find(([pattern]) => pattern.test(message));
  const plain = known === undefined ? firstSentence(message).replace(/\.$/, "") : message.replace(known[0], known[1]);
  return shorten(plain, MAX_ISSUE);
}

/** The cause in plain words, or undefined when only the raw text can say it. */
export function plainCause(error: string): string | undefined {
  for (const [pattern, plain] of PLAIN_CAUSES) {
    const match = pattern.exec(error);
    if (match !== null) return plain.replace("$1", match[1] ?? "");
  }
  return undefined;
}

/** The path from its package on: `sync-server/src/migrations.ts:26`. */
export const packagePath = (file: string): string => file.replace(/^packages\//, "");

/** `the fix for "Use localeCompare when sorting text" in actual`. */
export function plainJobName(facts: NightFacts, jobId: string): string {
  const job = facts.fixJobs.find((j) => j.jobId === jobId);
  if (job === undefined) return `job ${jobId}`;
  return `the fix for ${job.message === undefined ? plainIssue(job) : `"${plainIssue(job)}"`} in ${job.repo}`;
}
