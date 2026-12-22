import type { CheckedClaim } from "./claims.js";
import { ORDER_QUOTE, cite, factText, flat, nameIn, phrase, shown, versionOf, type ClaimFacts, type RepoClaim, type RepoContradiction, type RepoLink } from "./facts.js";

/**
 * onboarding.md as a "first hour" guide. It is built only from the claims the Mapper already produced and
 * plain code already checked: nothing is added, nothing is edited, every line keeps its `file:line`.
 */

/** What a section found, and the claims it used, so that the sections after it do not repeat them. */
interface Part {
  readonly lines: readonly string[];
  readonly used: readonly RepoClaim[];
}

const NONE: Part = { lines: [], used: [] };

const PACKAGE_MANAGERS = new Set(["npm", "yarn", "pnpm", "bun"]);
const SCRIPT_KINDS: readonly (readonly [label: string, prefix: string])[] = [
  ["Start", "start"],
  ["Test", "test"],
  ["Typecheck", "typecheck"],
  ["Lint", "lint"],
];

/** Auth and security: what a reader should check first. */
const SECURITY = /auth|login|secur|secret|token|password|credential|cors|proxy|openid|oauth|crypt|session|https|ssl|tls/i;
/** A setting's home: next in line. */
const CONFIG = /config/i;
/** A code value that is an empty list: a default that turns something off or open. */
const isEmptyList = (value: string): boolean => /^\s*\[\s*\]/.test(value) || /empty list/i.test(value);

const isScript = (c: CheckedClaim): boolean => c.property === "script" && c.value !== "false";
const isCode = (c: CheckedClaim): boolean => c.source !== "doc";
const isConfigFile = (c: CheckedClaim): boolean => /config/i.test(c.file);

const withRepo = (repo: string, multi: boolean, text: string): string => (multi ? `**${repo}:** ${text}` : text);

/** One claim as one bullet: "subject · property: value (file:line)". */
export function claimLine(c: CheckedClaim): string {
  if (c.property === "script") return `${c.value === "false" ? "no script" : "script"} ${scriptName(c)} (${cite(c)})`;
  if (c.property === "exists") return `${factText(c)} (${cite(c)})`;
  return `${nameIn(c.subject)} · ${flat(c.property)}: ${flat(c.value)} (${cite(c)})`;
}

/** The words of one side of a disagreement; an order of precedence is shown nearly whole. */
function sideText(c: CheckedClaim): string {
  return c.property === "precedence" && c.source === "doc" ? shown(c.quote, c.value, ORDER_QUOTE) : phrase(c);
}

const sideLabel = (c: CheckedClaim): string => (c.source === "doc" ? "Docs say" : "Code says");

/** "Docs say X (cite) / Code says Y (cite)". */
export const disagreement = ({ a, b }: Pick<RepoContradiction, "a" | "b">): string => `${sideLabel(a)}: ${sideText(a)} (${cite(a)}) / ${sideLabel(b)}: ${sideText(b)} (${cite(b)})`;

const linkLine = ({ file, line, path, found }: RepoLink): string =>
  `Docs say: it links to \`${path}\` (\`${file}:${line}\`) / Code says: no such file${found === undefined ? "" : `; it has \`${found}\` instead`}`;

const squash = (text: string): string => text.toLowerCase().replaceAll(/[\s'"`[\]]/g, "");

/** Section 1: versions, where to run commands, and the start / test / typecheck / lint scripts. */
function runIt(claims: readonly RepoClaim[], facts: ClaimFacts, multi: boolean): Part {
  const used: RepoClaim[] = [];
  const lines: string[] = [];
  const docSide = [...facts.contradictions.map((c) => c.a), ...facts.refutedDocs].filter((c) => c.property === "version");

  const versions = claims.filter((c) => c.property === "version" && nameIn(c.subject) !== "package");
  const groups = [...new Set(versions.map((c) => `${c.repo}\n${nameIn(c.subject)}`))];
  const shownVersions = groups.map((key) => {
    const own = versions.filter((c) => `${c.repo}\n${nameIn(c.subject)}` === key);
    const chosen = own.find(isCode) ?? own[0]!;
    // Docs that say something else are not hidden: the code's value is shown and the docs' value is noted
    const elsewhere = [...own.filter((c) => c.source === "doc"), ...docSide.filter((c) => nameIn(c.subject) === nameIn(chosen.subject))]
      .filter((c) => squash(c.value) !== squash(chosen.value))
      .filter((c, at, all) => all.findIndex((d) => cite(d) === cite(c)) === at);
    used.push(...own);
    const note = elsewhere.map((c) => `the docs say ${flat(c.value)} (${cite(c)})`).join("; ");
    const label = PACKAGE_MANAGERS.has(nameIn(chosen.subject).toLowerCase()) ? "Package manager" : "Runtime";
    return { chosen, line: withRepo(chosen.repo, multi, `**${label}:** ${versionOf(chosen)} (${cite(chosen)})${note === "" ? "" : `. Docs and code differ: ${note}`}`) };
  });
  const isManager = (c: CheckedClaim): boolean => PACKAGE_MANAGERS.has(nameIn(c.subject).toLowerCase());
  lines.push(...shownVersions.filter((v) => isManager(v.chosen)).map((v) => v.line), ...shownVersions.filter((v) => !isManager(v.chosen)).map((v) => v.line));

  const from = claims.filter((c) => /must run from/i.test(c.property));
  used.push(...from);
  lines.push(...from.map((c) => withRepo(c.repo, multi, `**Where to run commands:** ${nameIn(c.subject)} must run from ${flat(c.value)} (${cite(c)})`)));

  for (const [label, prefix] of SCRIPT_KINDS) {
    const scripts = claims.filter((c) => isScript(c) && nameIn(c.subject).startsWith(prefix) && !c.subject.includes(" "));
    used.push(...scripts);
    for (const repo of [...new Set(scripts.map((c) => c.repo))]) {
      const own = scripts.filter((c) => c.repo === repo);
      // The same script named by two docs is one script with two citations
      const names = [...new Set(own.map(scriptName))];
      const items = names.map((name) => `${name} (${own.filter((c) => scriptName(c) === name).map(cite).join(", ")})`);
      lines.push(withRepo(repo, multi, `**${label}:** ${items.join(", ")}`));
    }
  }
  return { lines: lines.map((line) => `- ${line}`), used };
}

/** "`test`" for a script of the root; "`test` in @acme/web" for one of a package. */
function scriptName(claim: CheckedClaim): string {
  const at = claim.subject.lastIndexOf("#");
  const home = at < 1 ? "" : claim.subject.slice(0, at);
  return `\`${nameIn(claim.subject)}\`${home === "" || home === "." ? "" : ` in ${flat(home)}`}`;
}

/** Section 2: what the docs say you must do. Anything else a doc states is left for section 5. */
function beforeCommit(claims: readonly RepoClaim[], multi: boolean): Part {
  const rules = claims.filter((c) => c.source === "doc" && !/must run from/i.test(c.property) && (/^must\b|^rule$/i.test(c.property) || /release notes?/i.test(c.subject)));
  return { lines: rules.map((c) => `- ${withRepo(c.repo, multi, claimLine(c))}`), used: rules };
}

const cell = (text: string): string => text.replaceAll("|", String.raw`\|`).replaceAll(/\s+/g, " ").trim();

interface Setting {
  readonly repo: string;
  readonly name: string;
  readonly claims: CheckedClaim[];
}

/** An environment variable is its own env var; any other setting has one only when a claim names it. */
function envVar(setting: Setting): string {
  const named = setting.claims.filter((c) => c.property === "environment variable").map((c) => flat(c.value));
  if (named.length > 0) return [...new Set(named)].join(", ");
  return /^[A-Z][A-Z0-9_]+$/.test(setting.name) ? setting.name : "–";
}

/** The default of a setting: once with both citations when docs and code agree, else each side under its name. */
function defaultOf(setting: Setting): string {
  const defaults = setting.claims.filter((c) => c.property === "default");
  const docs = defaults.filter((c) => c.source === "doc");
  const code = defaults.filter(isCode);
  if (defaults.length === 0) return "–";
  const values = (list: readonly CheckedClaim[]) => [...new Set(list.map((c) => flat(c.value)))].join("; ");
  const agree = docs.length > 0 && code.length > 0 && values(docs.map((c) => ({ ...c, value: squash(c.value) }))) === values(code.map((c) => ({ ...c, value: squash(c.value) })));
  if (agree) return values(code);
  if (docs.length === 0 || code.length === 0) return values(defaults);
  return `docs: ${values(docs)} / code: ${values(code)}`;
}

/** Section 4: one row per setting, from the config claims. */
function configTable(claims: readonly RepoClaim[], multi: boolean): Part {
  const config = claims.filter((c) => isConfigFile(c) && (c.property === "default" || c.property === "environment variable"));
  const settings: Setting[] = [];
  for (const c of config) {
    const name = nameIn(c.subject);
    const found = settings.find((s) => s.repo === c.repo && s.name === name);
    if (found === undefined) settings.push({ repo: c.repo, name, claims: [c] });
    else found.claims.push(c);
  }
  if (settings.length === 0) return NONE;
  const sorted = [...settings].sort((a, b) => a.name.localeCompare(b.name));
  const rows = sorted.map((s) => {
    const cites = [...new Set(s.claims.map(cite))].join(", ");
    return `| ${cell(multi ? `${s.repo}: ${s.name}` : s.name)} | ${cell(defaultOf(s))} | ${cell(envVar(s))} | ${cites} |`;
  });
  return { lines: ["| Setting | Default | Env var | Cite |", "| --- | --- | --- | --- |", ...rows], used: config };
}

/** A claim that only restates that a file exists, or that it has ts-strict-ignore. */
const restates = (c: CheckedClaim): boolean => (c.property === "exists" && c.value !== "false") || c.property === "ts-strict-ignore";

const details = (summary: string, lines: readonly string[]): string[] => ["<details>", `<summary>${summary}</summary>`, "", ...lines, "", "</details>"];

/** Where a claim is filed: its repo and the file it was read from. */
const areaOf = (c: RepoClaim, multi: boolean): string => (multi ? `${c.repo}: ${c.file}` : c.file);

/** Section 5: the rest, one collapsed block per file, and a short list of files only known to exist. */
function surprises(rest: readonly RepoClaim[], multi: boolean): string[] {
  const areas = [...new Set(rest.map((c) => areaOf(c, multi)))];
  const blocks: string[] = [];
  const also: string[] = [];
  for (const area of areas) {
    const inArea = rest.filter((c) => areaOf(c, multi) === area);
    const kept = inArea.filter((c) => !restates(c));
    if (kept.length > 0) blocks.push("", ...details(`<code>${area}</code> (${kept.length})`, kept.map((c) => `- ${claimLine(c)}`)));
    else also.push(`- \`${area}\`: ${inArea.map((c) => `${factText(c)} (${cite(c)})`).join(", ")}`);
  }
  return [...blocks, ...(also.length === 0 ? [] : ["", "**Also checked** (all that is known about these files):", "", ...also])];
}

/**
 * How soon to read a docs-versus-code item: 0 when its code side is about auth or security, or its code
 * default is an empty list; 1 when it is in a config file; 2 for the rest.
 */
export function urgency({ b }: Pick<RepoContradiction, "b">): 0 | 1 | 2 {
  if (SECURITY.test(`${b.file} ${b.subject}`) || (b.property === "default" && isEmptyList(b.value))) return 0;
  return CONFIG.test(b.file) ? 1 : 2;
}

/** Docs-versus-code items, most urgent first; within one level the Mapper's order is kept. */
export function orderedContradictions(list: readonly RepoContradiction[]): RepoContradiction[] {
  return [0, 1, 2].flatMap((level) => list.filter((c) => urgency(c) === level));
}

const FOUND_BY_MAPPER = "_Found by the Mapper, checked by its verifier, not by a person._";
const FOUND_BY_LINKS = "_Found by plain code that checks links, not by a person._";

function docsVsCode({ contradictions, brokenLinks }: ClaimFacts): string[] {
  if (contradictions.length === 0 && brokenLinks.length === 0) return ["No disagreement between the docs and the code was found."];
  return [
    "Places where a doc and the code say different things. A doc may be out of date, or the code may not do what its author meant: nobody has decided which. Treat each as a question to ask, not as a verdict.",
    "",
    ...orderedContradictions(contradictions).flatMap((c) => [`- ${disagreement(c)}  `, `  ${FOUND_BY_MAPPER}`]),
    ...brokenLinks.flatMap((link) => [`- ${linkLine(link)}  `, `  ${FOUND_BY_LINKS}`]),
  ];
}

const REPOS_DIR = "/data/repos/";

/** The index of the last `/data/repos/<name>/` in `token` past its first character; -1 when there is none. */
function lastReposDir(token: string): number {
  for (let at = token.lastIndexOf(REPOS_DIR); at > 0; at = token.lastIndexOf(REPOS_DIR, at - 1)) {
    const nameStart = at + REPOS_DIR.length;
    if (token.indexOf("/", nameStart) > nameStart) return at;
  }
  return -1;
}

/** Drops a machine path, from its first "/" through `/data/repos/<name>/`. A path with nothing before that "/data" is kept. */
export function stripMachinePath(token: string): string {
  const first = token.indexOf("/");
  const at = lastReposDir(token);
  if (first < 0 || at <= first) return token;
  const nameStart = at + REPOS_DIR.length;
  return token.slice(0, first) + token.slice(token.indexOf("/", nameStart) + 1);
}

/** Paths in a verifier's reason are the machine's, not the repo's. */
const reasonOf = (c: CheckedClaim): string => flat(c.reason.replaceAll(/\S+/g, stripMachinePath), 200);

function notVerified(unverified: readonly CheckedClaim[]): string[] {
  if (unverified.length === 0) return ["Nothing is unverified: every claim the Mapper made passed its checks."];
  return [
    "These claims were **not** confirmed. They are listed so you know what was tried; do not rely on them. The reason is the verifier's.",
    "",
    ...details(
      `Show the ${unverified.length} claims that were not verified`,
      unverified.map((c) => `- ${claimLine(c)}. Not verified: ${reasonOf(c)}`),
    ),
  ];
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** onboarding.md: a first-hour guide to the claims that passed their check, each with the line it comes from. */
export function onboardingMarkdown(facts: ClaimFacts): string {
  const claims = facts.onboarding;
  const multi = new Set(claims.map((c) => c.repo)).size > 1;
  const run = runIt(claims, facts, multi);
  const rules = beforeCommit(
    claims.filter((c) => !run.used.includes(c)),
    multi,
  );
  const taken = new Set<RepoClaim>([...run.used, ...rules.used]);
  const table = configTable(
    claims.filter((c) => !taken.has(c)),
    multi,
  );
  for (const c of table.used) taken.add(c);
  const rest = claims.filter((c) => !taken.has(c));
  const none = (text: string, part: Part): string[] => (part.lines.length === 0 ? [text] : [...part.lines]);

  const out = [
    "# Onboarding: your first hour",
    "",
    "This guide was checked by an AI and by plain code, not by a person; every line cites the file and line it comes from.",
    "",
    `- ${facts.checked} claims checked`,
    `- ${facts.verified} verified`,
    `- ${facts.unverified.length} not verified`,
    `- ${count(facts.contradictions.length, "contradiction")} between docs and code`,
  ];
  if (claims.length === 0) out.push("", "No checked claims yet.");
  out.push("", "## 1. Run it", "", ...none("No versions, scripts or places to run commands from were checked.", run));
  out.push("", "## 2. Before you commit", "", ...none("The docs state no rules as musts that were checked.", rules));
  out.push("", `## 3. Docs vs code (${facts.contradictions.length + facts.brokenLinks.length})`, "", ...docsVsCode(facts));
  out.push("", "## 4. Config cheat sheet", "", ...none("No config settings were checked.", table));
  out.push("", "## 5. Surprises, by area", "", ...(rest.length === 0 ? ["Nothing else was checked."] : ["Open a file's block to read what was checked about it."]), ...surprises(rest, multi));
  out.push("", `## 6. Not verified (${facts.unverified.length})`, "", ...notVerified(facts.unverified));
  return `${out.join("\n")}\n`;
}
