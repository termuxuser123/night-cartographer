(function() {
	// src/page/seen.ts
	/** Whether this browser has been through the intro: kept in localStorage, which can throw (file://, private modes). */
	const SEEN_KEY = "nightdesk.introSeen";
	/** `storage` is a getter because even reaching `localStorage` can throw. */
	function seenIn(storage) {
		return {
			read() {
				try {
					return storage().getItem(SEEN_KEY) === "1";
				} catch {
					return false;
				}
			},
			write() {
				try {
					storage().setItem(SEEN_KEY, "1");
					return true;
				} catch {
					return false;
				}
			}
		};
	}
	// src/page/cola.ts
	/** Rock, paper, scissors for a night cola. The cola does nothing. */
	const HANDS = [
		"Rock",
		"Paper",
		"Scissors"
	];
	const INVITE = "Rock, paper, scissors. Winner gets a free cola.";
	const LINES = {
		william: ["All hail the minimum wage gods.", "House always wins. The house is me."],
		you: ["My wife's not going to be happy about this.", "Don't tell accounting."],
		draw: ["We've both been up too long."]
	};
	const MOODS = {
		william: "sip",
		you: "sheepish",
		draw: "neutral"
	};
	/** William nearly always throws rock. `random` is from 0 up to 1. */
	function williamsHand(random) {
		if (random < .8) return 0;
		return random < .9 ? 1 : 2;
	}
	function outcomeOf(you, william) {
		if (you === william) return "draw";
		return (you - william + 3) % 3 === 1 ? "you" : "william";
	}
	/** One round; `round` counts from 0 and picks the line, so they take turns. */
	function play(you, random, round) {
		const william = williamsHand(random);
		const outcome = outcomeOf(you, william);
		const lines = LINES[outcome];
		return {
			outcome,
			say: `${HANDS[william]}. ${lines[round % lines.length] ?? ""}`,
			mood: MOODS[outcome]
		};
	}
	// src/page/html.ts
	/** Small HTML builders. Everything that comes from the report goes through `esc` or `inline`. */
	const ENTITIES = {
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		"\"": "&quot;",
		"'": "&#39;"
	};
	const esc = (text) => text.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);
	/** Escaped text with its `code` spans as <code>. */
	const inline = (text) => text.split("`").map((part, i, all) => i % 2 === 1 && i < all.length - 1 ? `<code>${esc(part)}</code>` : esc(part)).join("");
	/** The report's plain words are written for Markdown, where `<` is already an entity. */
	const fromMarkdown = (text) => text.replaceAll("&lt;", "<");
	/** A link out of the page, or just its label when the address is not a web address. */
	function link(label, url, className = "") {
		if (!/^https?:\/\//.test(url)) return esc(label);
		return `<a class="${esc(className)}" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
	}
	/** 5x7 pixel letters: one byte per column, the lowest bit is the top row. */
	const GLYPHS = {
		" ": "0000000000",
		"!": "00005F0000",
		"%": "2313086462",
		"'": "0008070300",
		",": "0080703000",
		"-": "0808080808",
		".": "0000606000",
		"/": "2010080402",
		":": "0000140000",
		"?": "0201590906",
		"#": "147F147F14",
		"✓": "1020100804",
		0: "3E5149453E",
		1: "00427F4000",
		2: "7249494946",
		3: "2141494D33",
		4: "1814127F10",
		5: "2745454539",
		6: "3C4A494931",
		7: "4121110907",
		8: "3649494936",
		9: "464949291E",
		A: "7C1211127C",
		B: "7F49494936",
		C: "3E41414122",
		D: "7F4141413E",
		E: "7F49494941",
		F: "7F09090901",
		G: "3E41415173",
		H: "7F0808087F",
		I: "00417F4100",
		J: "2040413F01",
		K: "7F08142241",
		L: "7F40404040",
		M: "7F021C027F",
		N: "7F0408107F",
		O: "3E4141413E",
		P: "7F09090906",
		Q: "3E4151215E",
		R: "7F09192946",
		S: "2649494932",
		T: "03017F0103",
		U: "3F4040403F",
		V: "1F2040201F",
		W: "3F4038403F",
		X: "6314081463",
		Y: "0304780403",
		Z: "6159494D43"
	};
	function glyphPath(char, at) {
		const columns = GLYPHS[char] ?? GLYPHS["?"] ?? "";
		let path = "";
		for (let column = 0; column < 5; column++) {
			const bits = Number.parseInt(columns.slice(column * 2, column * 2 + 2), 16);
			for (let row = 0; row < 7; row++) if (bits >> row & 1) path += `M${at * 6 + column} ${row}h1v1h-1z`;
		}
		return path;
	}
	/** Text in pixel letters, `scale` CSS pixels to a dot, read out as normal text. */
	function pixelText(text, scale, className = "") {
		const letters = [...text.toUpperCase()];
		const width = Math.max(1, letters.length * 6 - 1);
		return `<svg class="px ${esc(className)}" role="img" aria-label="${esc(text)}" width="${width * scale}" height="${7 * scale}" viewBox="0 0 ${width} 7" shape-rendering="crispEdges"><path fill="currentColor" d="${letters.map((char, at) => glyphPath(char, at)).join("")}"/></svg>`;
	}
	// src/report/plain.ts
	/** Plain words for what tools say: SonarQube messages, error texts and long reasons, each cut to one line. */
	/**
	* SonarQube messages said shorter. Matched on the whole message, not the rule: one rule can ask for
	* opposite things. A message with no entry is shown as it is, cut to its first sentence.
	*/
	const PLAIN_MESSAGES = [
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
		[/^Path Traversal via faulty LLM-supplied CLI arguments$/, "Command-line arguments could reach files they shouldn't"]
	];
	/** One line of at most `max` characters, cut at a word, with no HTML and no half-open code span. */
	function shorten(text, max) {
		const line = text.replace(/\s+/g, " ").trim();
		let short = line;
		if (line.length > max) {
			const space = line.lastIndexOf(" ", max - 2);
			const cut = line.slice(0, space > max / 2 ? space : max - 2).replace(/[\s,;:]+$/, "");
			short = `${cut}…${cut.split("`").length % 2 === 0 ? "`" : ""}`;
		}
		return short.split("`").map((part, i) => i % 2 === 0 ? part.replaceAll("<", "&lt;") : part).join("`");
	}
	/** Up to the first full stop that is followed by a new sentence. */
	function firstSentence(text) {
		const line = text.replace(/\s+/g, " ").trim();
		return /^.*?[.!?](?=\s+[A-Z0-9`"'(]|$)/.exec(line)?.[0] ?? line;
	}
	const MAX_ISSUE = 90;
	/** What SonarQube said about this job's code, as one short line. */
	function plainIssue(job) {
		const { message } = job;
		if (message === void 0) return `SonarQube issue ${job.rule ?? job.issueKey}`;
		const known = PLAIN_MESSAGES.find(([pattern]) => pattern.test(message));
		return shorten(known === void 0 ? firstSentence(message).replace(/\.$/, "") : message.replace(known[0], known[1]), MAX_ISSUE);
	}
	/** The path from its package on: `sync-server/src/migrations.ts:26`. */
	const packagePath = (file) => file.replace(/^packages\//, "");
	// src/sonar/strings.ts
	/** `s` without trailing `/` characters. */
	function trimTrailingSlashes(s) {
		let end = s.length;
		while (end > 0 && s[end - 1] === "/") end--;
		return s.slice(0, end);
	}
	/** `s` without leading `/` characters. */
	function trimLeadingSlashes(s) {
		let start = 0;
		while (start < s.length && s[start] === "/") start++;
		return s.slice(start);
	}
	/** `s` with each Markdown link `[text](address)` cut down to its text. */
	function dropLinkTargets(s) {
		let out = "";
		let from = 0;
		for (let at = s.indexOf("]("); at >= 0; at = s.indexOf("](", from)) {
			const text = s.slice(from, at);
			const open = text.lastIndexOf("[");
			if (open < 0) {
				out += s.slice(from, at + 2);
				from = at + 2;
				continue;
			}
			const close = s.indexOf(")", at + 2);
			if (close < 0) break;
			out += text.slice(0, open) + text.slice(open + 1);
			from = close + 1;
		}
		return out + s.slice(from);
	}
	// src/map/crosscheck.ts
	const norm = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();
	/** `expects.unit` on a symbol is compared with its `unit`. */
	const claimKey = (claim) => `${norm(claim.subject)}|${norm(claim.property).replace(/^expects\./, "")}`;
	/** One claim as stated on one line: the same side in a later map has the same key. */
	const sideKey = (claim) => `${claimKey(claim)}|${claim.file}:${claim.line}=${norm(claim.value)}`;
	// src/map/precedence.ts
	const SOURCES = [
		{
			name: "the config file",
			words: [
				" config.json",
				" config file",
				" configuration file"
			]
		},
		{
			name: "environment variables",
			words: [
				" environment variable",
				" environmental variable",
				" env var",
				" env "
			]
		},
		{
			name: "the defaults",
			words: [" default"]
		},
		{
			name: "command-line options",
			words: [
				" command line",
				" command-line",
				" cli flag",
				" cli option",
				" cli argument"
			]
		}
	];
	/** The one source a side of a statement names; undefined when it names none or several. */
	function sourceIn(side) {
		const text = ` ${side} `;
		const named = SOURCES.filter((source) => source.words.some((word) => text.includes(word))).map((source) => source.name);
		const found = text.includes("_file") ? [...named.filter((name) => name !== "environment variables"), "_FILE variables"] : named;
		return found.length === 1 ? found[0] : void 0;
	}
	const LOSES = [
		"is overridden by",
		"are overridden by",
		"be overridden by",
		"gets overridden by",
		"get overridden by"
	];
	const WINS = [
		"overrides",
		"override",
		"takes precedence over",
		"take precedence over",
		"takes priority over",
		"take priority over",
		"has precedence over",
		"have precedence over",
		"wins over",
		"win over",
		"beats",
		">"
	];
	const PHRASES = [...LOSES.map((phrase) => ({
		phrase,
		reversed: true
	})), ...WINS.map((phrase) => ({
		phrase,
		reversed: false
	}))];
	const negated = (before) => before.split(" ").slice(-2).some((word) => word === "not" || word === "never" || word === "cannot" || word.endsWith("n't"));
	function inSentence(sentence) {
		const words = sentence.toLowerCase().split(/\s+/).join(" ");
		const text = ` ${[..."`*\"()"].reduce((t, mark) => t.replaceAll(mark, ""), words)} `;
		if (text.includes(" except ") || text.includes(" unless ")) return void 0;
		for (const { phrase, reversed } of PHRASES) {
			const at = text.indexOf(` ${phrase} `);
			if (at < 0) continue;
			const before = text.slice(0, at).trim();
			if (negated(before)) return void 0;
			const first = sourceIn(before);
			const second = sourceIn(text.slice(at + phrase.length + 2).split(",")[0] ?? "");
			if (first === void 0 || second === void 0 || first === second) return void 0;
			return reversed ? {
				winner: second,
				loser: first
			} : {
				winner: first,
				loser: second
			};
		}
	}
	/** The order a text states between two sources; undefined when it states none plainly. */
	function parsePrecedence(text) {
		for (const sentence of text.split(/[.;!?]\s/)) {
			const found = inSentence(sentence);
			if (found !== void 0) return found;
		}
	}
	/** The order a claim states: in its value, else in the claim read as a sentence, else in its quote. */
	function statedPrecedence({ subject, property, value, quote }) {
		return parsePrecedence(value) ?? parsePrecedence(`${subject} ${property} ${value}`) ?? parsePrecedence(quote);
	}
	const opposite = (a, b) => a !== void 0 && b !== void 0 && a.winner === b.loser && a.loser === b.winner;
	// src/map/facts.ts
	const flat = (text, max = 120) => {
		const line = text.replace(/\s+/g, " ").trim();
		return line.length > max ? `${line.slice(0, max - 1)}…` : line;
	};
	const cite = (claim) => `\`${claim.file}:${claim.line}\``;
	/** A quote cut to what is needed: no link addresses, and at most `max` characters around `value`. */
	function excerpt(quote, value, max = 60) {
		const line = dropLinkTargets(quote).replace(/\s+/g, " ").trim();
		if (line.length <= max) return line;
		const at = Math.max(0, line.toLowerCase().indexOf(value.toLowerCase()));
		const from = Math.max(0, Math.min(at - Math.floor(Math.max(0, max - value.length) / 2), line.length - max));
		return `${from > 0 ? "…" : ""}${line.slice(from, from + max).trim()}${from + max < line.length ? "…" : ""}`;
	}
	/** A subject as a person says it: without the `.#` or `@scope/pkg#` it is filed under. */
	function nameIn(subject) {
		const at = subject.lastIndexOf("#");
		const prefix = subject.slice(0, Math.max(0, at));
		const filed = at > 0 && !prefix.includes(" ") && !" ".includes(subject[at + 1] ?? " ");
		return flat(filed ? subject.slice(at + 1) : subject);
	}
	const RUNTIMES = {
		node: "Node",
		yarn: "Yarn",
		package: "version"
	};
	const versionOf = (claim) => `${RUNTIMES[nameIn(claim.subject)] ?? nameIn(claim.subject)} ${flat(claim.value)}`;
	/** A claim as a phrase: "port default is 5006". A precedence value is already a sentence. */
	function phrase(claim) {
		const { subject, property, value } = claim;
		if (property === "precedence") return flat(value);
		if (property === "version") return versionOf(claim);
		if (property.startsWith("expects.")) return `${nameIn(subject)} ${flat(property.slice(8))} to be ${flat(value)}`;
		return `${nameIn(subject)} ${flat(property)} is ${flat(value)}`;
	}
	/** A line of code or doc, as it stands. */
	const shown = (quote, value, max) => `"${excerpt(quote, value, max)}"`;
	/** An order of precedence sits anywhere in its sentence, so that sentence is shown nearly whole. */
	const ORDER_QUOTE = 160;
	const subjectOf = (claim) => claim.source === "doc" ? "The docs" : "The code";
	/** "The docs say X (file:line)." */
	function statement(claim, says, at = cite(claim)) {
		const verb = claim.property.startsWith("expects.") ? "expect" : "say";
		return `${subjectOf(claim)} ${verb}${claim.source === "doc" ? "" : "s"} ${says} (${at}).`;
	}
	function contradictionText({ a, b }) {
		if (opposite(statedPrecedence(a), statedPrecedence(b))) {
			const second = b.source === "doc" ? `The docs also say ${shown(b.quote, b.value, ORDER_QUOTE)}` : `My reading of the code is "${flat(b.value)}"`;
			return `${statement(a, shown(a.quote, a.value, ORDER_QUOTE))} ${second} (${cite(b)}). These are opposite orders of precedence, so one is wrong.`;
		}
		if (b.source === "code" && a.property === "version") {
			const verb = nameIn(a.subject) === "package" ? "says" : "needs";
			return `${statement(a, versionOf(a))} The code ${verb} ${flat(b.value)} (${cite(b)}).`;
		}
		return `${statement(a, phrase(a))} ${a.source === "doc" ? "The code" : "Elsewhere the code"} does ${shown(b.quote, b.value)} (${cite(b)}).`;
	}
	/** What is wrong with a refuted doc claim that has no verified claim to set against it. */
	function whatIsWrong(claim) {
		const { subject, property, value, evidence } = claim;
		const where = `\`${evidence ?? "package.json"}\``;
		if (property === "exists") {
			const path = `\`${flat(trimLeadingSlashes(trimTrailingSlashes(subject)))}\``;
			if (value === "false") return `${statement(claim, `${path} does not exist`)} The code has it.`;
			const instead = evidence === void 0 ? "" : `; it has \`${evidence}\` instead`;
			return `${statement(claim, `${path} exists`)} The code has no such file${instead}.`;
		}
		if (property === "script") {
			const script = `\`${nameIn(subject)}\``;
			if (value === "false") return `${statement(claim, `there is no script ${script}`)} The code has it (${where}).`;
			return `${statement(claim, `there is a script ${script}`)} The code has no such script (${where}).`;
		}
		const said = statement(claim, phrase(claim));
		if (property === "version" || evidence === void 0) return `${said} The code disagrees: ${flat(claim.reason)}.`;
		return claim.evidenceQuote === void 0 ? `${said} The code does otherwise (${where}).` : `${said} The code does ${shown(claim.evidenceQuote, value)} (${where}).`;
	}
	const linkText = ({ file, line, path, found }) => `The docs link to \`${path}\` (\`${file}:${line}\`). The code has no such file${found === void 0 ? "" : `; it has \`${found}\` instead`}.`;
	/** What is left for a human about the claims: every refuted doc claim once, dead links, then other conflicts. */
	function claimDecisionItems({ contradictions, refutedDocs, brokenLinks }) {
		const refuted = contradictions.filter((c) => c.a.refuted);
		const paired = new Set(refuted.map((c) => `${c.repo}\n${sideKey(c.a)}`));
		const byAgent = (text) => ({
			text,
			aiWritten: true
		});
		return [
			...refuted.map(contradictionText).map(byAgent),
			...refutedDocs.filter((c) => !paired.has(`${c.repo}\n${sideKey(c)}`)).map(whatIsWrong).map(byAgent),
			...brokenLinks.map((link) => ({
				text: linkText(link),
				aiWritten: false
			})),
			...contradictions.filter((c) => !c.a.refuted).map(contradictionText).map(byAgent)
		];
	}
	// src/report/facts.ts
	/**
	* What an error has in common with its repeats: no step prefix, no retry advice after `·`, no durations.
	* Other numbers stay, because an exit code tells two failures apart.
	*/
	function failureCause(error) {
		const [head = ""] = error.replace(/^(?:fix|test|pr|gate)-\d+: /, "").split(" · ");
		return head.replace(/\b\d+(?:\.\d+)?\s?(?:ms|s|min)\b/g, "…").replace(/\s+/g, " ").trim();
	}
	// src/report/text.ts
	function formatClock(ms, timeZone) {
		return new Intl.DateTimeFormat("en-GB", {
			timeZone,
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23"
		}).format(ms);
	}
	function formatDay(ms, timeZone) {
		return new Intl.DateTimeFormat("en-CA", {
			timeZone,
			year: "numeric",
			month: "2-digit",
			day: "2-digit"
		}).format(ms);
	}
	function formatDuration(ms) {
		const minutes = Math.round(ms / 6e4);
		if (minutes < 1) return "under a minute";
		if (minutes < 60) return `${minutes} min`;
		return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
	}
	/** `10:50–12:00`, or one time when both ends show the same minute. */
	function formatSpan(from, to, timeZone) {
		const [a, b] = [formatClock(from, timeZone), formatClock(to, timeZone)];
		return a === b ? a : `${a}–${b}`;
	}
	const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
	function numberRanges(numbers) {
		const ranges = [];
		for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
			const last = ranges.at(-1);
			if (last !== void 0 && n === last[1] + 1) last[1] = n;
			else ranges.push([n, n]);
		}
		return ranges.map(([a, b]) => a === b ? `#${a}` : `#${a}–#${b}`).join(", ");
	}
	/** The PRs as ranges: `#36–#50`; with the repo name when there are several repos. */
	function prSpan(jobs) {
		const repos = [...new Set(jobs.map((j) => j.repo))];
		return repos.map((repo) => {
			const ranges = numberRanges(jobs.filter((j) => j.repo === repo).flatMap((j) => j.prNumber === void 0 ? [] : [j.prNumber]));
			return repos.length === 1 ? ranges : `${repo} ${ranges}`;
		}).join(", ");
	}
	// src/report/risk.ts
	/**
	* How careful a review should be, judged only by the path of the file the issue is in. The first rule
	* that matches wins, so the order is also the order to look in.
	*/
	const PATH_RULES = [
		{
			why: "database migrations",
			path: /migrat/i
		},
		{
			why: "database",
			path: /(^|\/)(db|database|aql)(\/|\.)/i
		},
		{
			why: "sign-in and keys",
			path: /(^|[/-])(auth|login|session|openid|api-keys?)([/.-]|$)/i
		},
		{
			why: "bank import",
			path: /enablebanking|gocardless|akahu|simplefin|(^|\/)(banks?|import)(\/|\.)/i
		},
		{
			why: "sync",
			path: /(^|\/)(app-)?sync(\/|\.)/i
		},
		{
			why: "dependencies",
			path: /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i
		},
		{
			why: "CI",
			path: /(^|\/)\.github\//
		},
		{
			why: "public API",
			path: /(^|\/)api(\/|\.)/i
		}
	];
	const filePath = (job) => job.file?.replace(/:\d+$/, "");
	function ruleIndex(job) {
		const path = filePath(job);
		const index = path === void 0 ? -1 : PATH_RULES.findIndex((rule) => rule.path.test(path));
		return index < 0 ? PATH_RULES.length : index;
	}
	/** Why the file is high risk, or undefined when no path rule matches. */
	const highRisk = (job) => PATH_RULES[ruleIndex(job)]?.why;
	/** Riskiest first; jobs under the same rule keep their order. */
	const byRisk = (jobs) => [...jobs].sort((a, b) => ruleIndex(a) - ruleIndex(b));
	/** The other jobs whose issue is in the same file: their PRs may conflict. */
	function sameFile(job, jobs) {
		const path = filePath(job);
		return path === void 0 ? [] : jobs.filter((j) => j.jobId !== job.jobId && j.repo === job.repo && filePath(j) === path);
	}
	// src/report/human-actions.ts
	/** The PR numbers a text names: `#36-#53`, `#36–53` or `#7`. */
	function prNumbersIn(text) {
		const found = /* @__PURE__ */ new Set();
		for (const match of text.matchAll(/#(\d+)(?:\s?[-–]\s?#?(\d+))?/g)) {
			const from = Number(match[1]);
			const to = Number(match[2] ?? match[1]);
			for (let n = from; n <= Math.min(to, from + 999); n++) found.add(n);
		}
		return found;
	}
	// src/report/summary.ts
	const isGreen = (job) => job.result === "passed" && job.prNumber !== void 0;
	const isUnchecked = (job) => (job.result === "gate timeout" || job.result === "gate never answered") && job.prNumber !== void 0;
	// src/page/report.ts
	/** The same value without its `null` properties: the JSON writes null where the report code has undefined. */
	function dropNulls(value) {
		if (Array.isArray(value)) return value.map(dropNulls);
		if (typeof value !== "object" || value === null) return value;
		return Object.fromEntries(Object.entries(value).flatMap(([key, v]) => v === null ? [] : [[key, dropNulls(v)]]));
	}
	const toJob = (job) => dropNulls(job);
	const jobsOf = (report) => report.facts.fixJobs.map(toJob);
	/** The claims with the refuted doc claims picked out again: the JSON keeps those among the unverified ones. */
	function claimsOf(report) {
		const claims = dropNulls(report.facts.claims);
		const repo = report.facts.fixJobs[0]?.repo ?? "";
		const repoOf = (file, line) => claims.contradictions.find((c) => c.a.file === file && c.a.line === line)?.repo ?? repo;
		const refutedDocs = claims.unverified.filter((c) => c.source === "doc" && c.refuted).map((c) => ({
			...c,
			repo: repoOf(c.file, c.line)
		}));
		return {
			...claims,
			refutedDocs,
			onboarding: []
		};
	}
	// src/page/sections.ts
	const AI_BADGE = {
		text: "AI-written",
		tone: "ai"
	};
	const issueOf = (job) => fromMarkdown(plainIssue(job));
	const whereOf = (job) => job.file === void 0 ? {} : { where: packagePath(job.file) };
	const linkOf = (job) => job.prNumber === void 0 || job.prUrl === void 0 ? {} : { link: {
		label: `PR #${job.prNumber}`,
		url: job.prUrl
	} };
	const openPrs = (jobs) => jobs.filter((j) => isGreen(j) || isUnchecked(j));
	/** The PRs whose gate went green only after a human stepped in. */
	const helpedPrs = (report) => new Set((report.humanActions?.actions ?? []).flatMap((a) => a.greenAfter));
	function riskBadges(job, open) {
		const risk = highRisk(job);
		const same = sameFile(job, open);
		return [...risk === void 0 ? [] : [{
			text: `high risk: ${risk}`,
			tone: "risk"
		}], ...same.length === 0 ? [] : [{
			text: `same file as ${prSpan(same)}`,
			tone: "conflict"
		}]];
	}
	function gateText(job, tz, helped) {
		if (job.gates.length === 0) return "no gate result in the log";
		const text = job.gates.map((g) => {
			const issues = g.newIssues === void 0 ? "" : `, ${plural(g.newIssues, "new issue")}`;
			const failing = g.failing.length === 0 ? "" : ` (${g.failing.join("; ")})`;
			return `round ${g.round} at ${formatClock(g.at, tz)}: ${g.status === "TIMEOUT" ? "no answer in time" : g.status}${issues}${failing}`;
		}).join(", then ");
		return helped ? `${text} (green after a human stepped in)` : text;
	}
	function prFacts(job, report, open, helped) {
		const same = sameFile(job, open);
		const risk = highRisk(job);
		return [
			["SonarQube said", job.message ?? job.rule ?? job.issueKey],
			...job.file === void 0 ? [] : [["Where", `\`${job.file}\``]],
			...job.rule === void 0 ? [] : [["Rule", job.rule]],
			["Gate", gateText(job, report.timeZone, helped)],
			...risk === void 0 ? [] : [["Why it's risky", `by its path only: ${risk}`]],
			...same.length === 0 ? [] : [["May conflict with", `${prSpan(same)}, which fix an issue in the same file`]],
			["Written by", "The agent wrote the code in this PR. I never merge."]
		];
	}
	function readyRow(job, report, open) {
		const helped = job.prNumber !== void 0 && helpedPrs(report).has(job.prNumber);
		return {
			stamp: isUnchecked(job) ? "CHECK BY HAND" : "READY TO REVIEW",
			title: issueOf(job),
			...whereOf(job),
			...linkOf(job),
			badges: riskBadges(job, open),
			facts: prFacts(job, report, open, helped)
		};
	}
	/** The row to read before any other, or undefined when there is no open PR. */
	function lookFirstRow(report) {
		const jobs = jobsOf(report);
		const { lookFirst } = report.summary;
		const job = lookFirst === null ? void 0 : jobs.find((j) => j.prNumber !== void 0 && j.prNumber === lookFirst.prNumber && j.prUrl === (lookFirst.prUrl ?? void 0));
		return job === void 0 ? void 0 : readyRow(job, report, openPrs(jobs));
	}
	/** "#53 and #68 …" for each set of high-risk open PRs that touch one file. */
	function riskyConflicts(report) {
		const open = openPrs(jobsOf(report));
		const seen = /* @__PURE__ */ new Set();
		return byRisk(open).flatMap((job) => {
			const same = sameFile(job, open);
			if (seen.has(job.jobId) || same.length === 0 || highRisk(job) === void 0) return [];
			for (const j of [job, ...same]) seen.add(j.jobId);
			return [`${prSpan([job, ...same]).replace(/, (?=#\d+$)/, " and ")} fix issues in the same file (\`${packagePath(filePath(job) ?? "")}\`), so they may conflict.`];
		});
	}
	function readySection(report) {
		const jobs = jobsOf(report);
		const open = openPrs(jobs);
		const green = byRisk(jobs.filter(isGreen));
		const { greenUnaided, greenAfterHuman } = report.summary.counts;
		const split = greenAfterHuman === 0 ? "" : ` ${greenUnaided} got there without help, ${greenAfterHuman} after a human stepped in.`;
		const high = green.filter((j) => highRisk(j) !== void 0);
		const rest = green.filter((j) => highRisk(j) === void 0);
		const row = (job) => readyRow(job, report, open);
		const fold = high.length > 0 && rest.length > 1;
		return {
			id: "ready",
			heading: "Case file: ready to review",
			count: green.length,
			intro: `Their quality gate was green.${split} Riskiest first, judged by file path. I never merge.`,
			rows: (fold ? high : green).map(row),
			...fold ? { more: {
				label: `${rest.length} more PRs, none in a high-risk path`,
				rows: rest.map(row)
			} } : {}
		};
	}
	const asItem = (job, open) => ({
		title: issueOf(job),
		...whereOf(job),
		...linkOf(job),
		badges: riskBadges(job, open)
	});
	function byHandSection(report) {
		const jobs = jobsOf(report);
		const open = openPrs(jobs);
		const unchecked = byRisk(jobs.filter(isUnchecked));
		const high = unchecked.filter((j) => highRisk(j) !== void 0).length;
		const [only] = unchecked;
		const one = only === void 0 || unchecked.length > 1 ? void 0 : readyRow(only, report, open);
		const all = {
			stamp: "CHECK BY HAND",
			title: `${unchecked.length} PRs got no SonarQube verdict during the night: ${prSpan(unchecked)}`,
			badges: high === 0 ? [] : [{
				text: `${high} high risk`,
				tone: "risk"
			}],
			facts: [["What that means", "They are open, but nothing had checked them when the shift ended."]],
			items: unchecked.map((job) => asItem(job, open))
		};
		return {
			id: "by-hand",
			heading: "Check by hand",
			count: unchecked.length,
			rows: unchecked.length === 0 ? [] : [one ?? all]
		};
	}
	/** The jobs an incident stopped, matched by the cause of their error. */
	function jobsHitBy(incident, jobs) {
		const { kind, rawError } = incident;
		if (kind === "budget") return jobs.filter((j) => j.notFinished !== void 0 || j.waiting !== void 0);
		if (kind === "gate timeout") return jobs.filter(isUnchecked);
		if (kind !== "failure" || rawError === null) return [];
		return jobs.filter((j) => j.error !== void 0 && failureCause(j.error) === failureCause(rawError));
	}
	function incidentStamp({ kind, lostRuns }) {
		if (kind === "gate timeout") return { stamp: "CHECK BY HAND" };
		return kind === "failure" && lostRuns >= 3 ? { stamp: "LOST TO OUTAGE" } : {};
	}
	/** What an incident cost, in a few words. */
	function impactOf({ kind, budgetPercent }, hit) {
		if (budgetPercent !== null) return `${budgetPercent}% of the run budget`;
		if (kind === "budget") return `${plural(hit, "fix", "fixes")} had to wait`;
		if (kind === "gate timeout") return `${plural(hit, "PR")} unchecked`;
		return hit === 0 ? "" : `${plural(hit, "job")} hit`;
	}
	function incidentRow(incident, report) {
		const { start, end, title, text, budgetPercent, rawError, count } = incident;
		const jobs = jobsOf(report);
		const items = byRisk(jobsHitBy(incident, jobs)).map((job) => asItem(job, openPrs(jobs)));
		return {
			...incidentStamp(incident),
			...start === null ? {} : { time: formatSpan(start, end ?? start, report.timeZone) },
			title,
			badges: budgetPercent === null ? [] : [{
				text: `${budgetPercent}% of the run budget`,
				tone: "risk"
			}],
			facts: [["What happened", text], ["How often", plural(count, "time")]],
			...rawError === null ? {} : { raw: rawError },
			items,
			impact: impactOf(incident, items.length)
		};
	}
	/** The part before the first colon, when there is one: the rest of the sentence is in the detail. */
	function headline(text) {
		const first = firstSentence(text);
		const colon = first.indexOf(": ");
		return (colon < 0 ? first : first.slice(0, colon)).replaceAll("**", "").replace(/\.$/, "");
	}
	const mistakeRow = ({ text, aiWritten }) => ({
		title: headline(text),
		badges: aiWritten ? [AI_BADGE] : [],
		facts: [["In full", text.replaceAll("**", "")]]
	});
	function humanRows(report) {
		const { humanActions, timeZone } = report;
		const when = (iso) => `${formatDay(Date.parse(iso), timeZone)} ${formatClock(Date.parse(iso), timeZone)}`;
		return (humanActions?.actions ?? []).map((a) => ({
			stamp: "A HUMAN DID THIS",
			time: formatClock(Date.parse(a.at), timeZone),
			title: a.what,
			badges: a.recordedAfterTheFact ? [{
				text: "recorded after the fact",
				tone: "note"
			}] : [],
			facts: [
				["Who", a.who],
				["What", a.what],
				["Affects", a.affects],
				...a.greenAfter.length === 0 ? [] : [["Green after this", a.greenAfter.map((n) => `#${n}`).join(", ")]],
				["Evidence", a.evidence],
				["Recorded", when(a.recorded_at)],
				...a.confirmed_by === void 0 ? [] : [["Confirmed by", a.confirmed_by]],
				["Proof", `human-actions.jsonl, sha256 \`${humanActions?.sha256 ?? ""}\``]
			]
		}));
	}
	function decisionItem(job) {
		const { decision } = job;
		return {
			title: issueOf(job),
			...whereOf(job),
			...linkOf(job),
			badges: [],
			...decision === void 0 ? {} : { ai: {
				reason: decision.reason,
				options: decision.options
			} }
		};
	}
	/** One row per question; questions about the same rule in the same file share a row. */
	function decisionRows(jobs) {
		return [...Map.groupBy(jobs, (j) => [
			j.repo,
			j.rule ?? j.issueKey,
			filePath(j) ?? j.jobId
		].join("\n")).values()].map((group) => {
			const items = group.map(decisionItem);
			const [first] = items;
			const same = items.length < 2 ? [] : [{
				text: `${items.length} alike in this file`,
				tone: "note"
			}];
			return {
				stamp: "YOUR CALL",
				title: first?.title ?? "",
				...first?.where === void 0 ? {} : { where: first.where },
				badges: same,
				facts: [],
				items
			};
		});
	}
	function docsRows(report) {
		return claimDecisionItems(claimsOf(report)).map(({ text, aiWritten }) => ({
			title: text.replace(/ \(`[^`]+`\)/g, "").replace(/\.$/, ""),
			badges: aiWritten ? [AI_BADGE] : [],
			facts: [["In full", text]]
		}));
	}
	const section = (id, heading, rows, intro, count = rows.length) => ({
		id,
		heading,
		rows,
		count,
		...intro === void 0 ? {} : { intro }
	});
	/** Every section that has something to show, in reading order. */
	function sectionsOf(report) {
		const { incidents, mistakes, counts } = report.summary;
		const decisions = jobsOf(report).filter((j) => j.decision !== void 0);
		return [
			readySection(report),
			byHandSection(report),
			section("around", "Incident report", incidents.map((i) => incidentRow(i, report))),
			section("mistakes", "Memo: what I got wrong", mistakes.map(mistakeRow)),
			section("human", "Visitor sign-in sheet", humanRows(report), "People write this list, never me. It changes none of my counts."),
			section("your-call", "Your call", decisionRows(decisions), "I changed nothing for these. My reasons are inside.", counts.yourCall),
			section("docs", "Docs vs code", docsRows(report), `From ${plural(report.facts.claims.checked, "checked claim")}. I open no PR for these.`)
		].filter((s) => s.count > 0);
	}
	// src/page/signoffs.ts
	/** William's sign-off lines, copied from guard/SIGNOFFS.md. Flavour only: no numbers, no claims about the night. */
	const ANY_NIGHT = [
		"Whoever ordered the new night-shift uniforms picked the ugliest shade of violet I've ever seen.",
		"I left the terminal logs on your desk. And no, I didn't touch the breakroom pizza. It's been sitting there since 1987.",
		"Anyway, William signing off. I'm clocking out before the day crew starts asking weird questions.",
		"The coffee machine and I are no longer on speaking terms.",
		"If anyone asks, the chair was already broken.",
		"I watered the plant. It's plastic. We both needed it."
	];
	const BAD_NIGHT = [
		"I'd stay and explain, but it's all in the log. Every bit of it. Sorry.",
		"I've had better nights. The plant has had better nights.",
		"Read the red ones first. Then maybe a coffee. Then the rest."
	];
	/** A whole number from the night's date, the same every time the report is regenerated. */
	function dateSeed(date) {
		let seed = 0;
		for (const char of date) seed = seed * 31 + char.charCodeAt(0) >>> 0;
		return seed;
	}
	/** The line at `offset` steps from the night's own place in the pool. */
	function lineFor(pool, date, offset = 0) {
		return pool[(dateSeed(date) + offset) % pool.length] ?? "";
	}
	/** The one sign-off line: from the bad pool after a bad night, else from the any-night pool. */
	const signoffFor = (date, bad) => lineFor(bad ? BAD_NIGHT : ANY_NIGHT, date);
	/** The `n`th portrait quip (from 0), cycling through the any-night pool. */
	const quipFor = (date, n) => lineFor(ANY_NIGHT, date, n);
	// src/page/tour.ts
	const isBadNight = (report) => /bad|rough/i.test(report.summary.verdict);
	/** The face for the whole night, and how deep the eyebags are (1 to 3). */
	function moodOf(report) {
		if (isBadNight(report)) return {
			mood: "frazzled",
			eyebags: 3
		};
		return /clean/i.test(report.summary.verdict) ? {
			mood: "sip",
			eyebags: 1
		} : {
			mood: "neutral",
			eyebags: 2
		};
	}
	function joinWords(parts) {
		if (parts.length < 3) return parts.join(" and ");
		return `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1) ?? ""}`;
	}
	const repeatedFailures = (report) => report.summary.incidents.filter((i) => i.kind === "failure" && i.lostRuns >= 3);
	/** Whether the verdict and its reason already name the lost runs, as "38 runs were lost to the same error". */
	function saysLostRuns({ summary }) {
		const { lostRuns } = summary.counts;
		return lostRuns > 0 && new RegExp(`\\b${lostRuns} runs?\\b`).test(`${summary.verdict} ${summary.reason}`);
	}
	/**
	* "37 PRs to review, 5 calls for you, and 38 runs lost to one error", without the zeros.
	* With `leaveOutLost` the lost runs are dropped (for a line that sits next to one that says them), leaving "37 PRs to review, 5 calls for you".
	*/
	function tally(report, leaveOutLost = false) {
		const { prs, yourCall, lostRuns } = report.summary.counts;
		const [failure, ...others] = repeatedFailures(report);
		const oneError = others.length === 0 && failure?.lostRuns === lostRuns ? " to one error" : "";
		const counts = [...prs === 0 ? [] : [`${plural(prs, "PR")} to review`], ...yourCall === 0 ? [] : [`${plural(yourCall, "call")} for you`]];
		if (leaveOutLost) return counts.join(", ");
		return joinWords([...counts, ...lostRuns === 0 ? [] : [`${plural(lostRuns, "run")} lost${oneError}`]]);
	}
	function openingLine(report) {
		const { verdict, reason } = report.summary;
		const all = tally(report);
		if (all === "") return `${verdict} ${reason}`;
		return `${isBadNight(report) ? "Rough night" : verdict.replace(/^An? (\w)/, (_, c) => c.toUpperCase()).replace(/\.$/, "")}: ${all}.`;
	}
	function lookFirstLine({ summary: { lookFirst } }) {
		if (lookFirst === null || lookFirst.prNumber === null) return void 0;
		const start = `Look at PR #${lookFirst.prNumber} first.`;
		const area = /^high risk by path: (.+)$/.exec(lookFirst.why)?.[1];
		if (area === void 0) return `${start} It's ${lookFirst.why}.`;
		if (/\bsort/i.test(lookFirst.issue)) return `${start} It touches the code that sorts things in ${area}. The order is the same today, but check it.`;
		return `${start} It changes the ${area} code.`;
	}
	function incidentLine$1(report) {
		const { incidents, mistakes } = report.summary;
		const [failure] = repeatedFailures(report);
		if (failure !== void 0 && failure.start !== null) {
			const [from, to] = [formatClock(failure.start, report.timeZone), formatClock(failure.end ?? failure.start, report.timeZone)];
			const sorry = mistakes.some((m) => m.text.includes("stopped after three")) ? " I should've stopped after three. My bad." : "";
			return `From ${from} to ${to}, ${failure.count} fixes failed with the same error.${sorry}`;
		}
		const [first] = incidents;
		if (first === void 0) return void 0;
		return `${first.title}${first.start === null ? "" : ` (${formatSpan(first.start, first.end ?? first.start, report.timeZone)})`}.`;
	}
	/** What a person did in a few words, or undefined when the entry fits no known kind. */
	function shortAction(action, tz) {
		const at = formatClock(Date.parse(action.at), tz);
		if (/^re-?enabled\b.*\bActions\b/i.test(action.what)) return `switched CI back on at ${at}`;
		const prs = prNumbersIn(action.what).size;
		return /\breopened\b/i.test(action.what) && prs > 0 ? `restarted CI on ${plural(prs, "PR")} at ${at}` : void 0;
	}
	function humanLine({ humanActions, timeZone }) {
		const actions = humanActions?.actions ?? [];
		const [first] = actions;
		if (first === void 0) return void 0;
		const words = actions.map((a) => shortAction(a, timeZone)).filter((w) => w !== void 0);
		return `A human ${words.length === actions.length && words.length <= 3 ? joinWords(words) : `stepped in ${plural(actions.length, "time")}, first at ${formatClock(Date.parse(first.at), timeZone)}`}. Nothing else is on the human log.`;
	}
	function yourCallLine({ facts: { forYouToDecide } }) {
		const n = forYouToDecide.length;
		if (n === 0) return void 0;
		const falseAlarms = forYouToDecide.filter((d) => /\bfalse positive\b/i.test(d.reason)).length;
		const start = `${plural(n, "issue")} I didn't fix on purpose.`;
		if (falseAlarms === 0) return `${start} My reasons are inside, but it's your call.`;
		if (falseAlarms < n) return `${start} I think ${falseAlarms} of them ${falseAlarms === 1 ? "is a false alarm" : "are false alarms"}, but that's your call.`;
		return `${start} I think ${n === 1 ? "it's a false alarm" : "they're false alarms"}, but that's your call.`;
	}
	/** The stops that have something to say, always ending with one sign-off line and then the catchphrase. */
	function tourOf(report) {
		return [
			{
				say: openingLine(report),
				mood: moodOf(report).mood,
				on: "postcard"
			},
			{
				say: lookFirstLine(report),
				mood: "neutral",
				on: "look-first"
			},
			{
				say: incidentLine$1(report),
				mood: "sheepish",
				on: "around"
			},
			{
				say: humanLine(report),
				mood: "sip",
				on: "human"
			},
			{
				say: yourCallLine(report),
				mood: "neutral",
				on: "your-call"
			},
			{
				say: signoffFor(report.date, isBadNight(report)),
				mood: isBadNight(report) ? "sheepish" : "sip",
				on: "postcard"
			},
			{
				say: "Welp, time to sleep!",
				mood: "sigh",
				on: "postcard"
			}
		].flatMap(({ say, mood, on }) => say === void 0 ? [] : [{
			say,
			mood,
			on
		}]);
	}
	// src/page/render.ts
	/** The desk's HTML: one sheet of paper per section, laid out by site/style.css. */
	const facePath = (mood, eyebags) => `assets/william/${mood}-${eyebags}.svg`;
	const linkHtml = (item) => item.link === void 0 ? "" : link(item.link.label, item.link.url, "pr");
	const whereHtml = (where) => where === void 0 ? "" : `<span class="where">${esc(where)}</span>`;
	/** The one red margin note a line gets: its risk, or else the file it shares. */
	const noteOf = (badges) => badges.find((b) => b.tone === "risk" || b.tone === "conflict")?.text;
	const noteHtml = (badges) => {
		const note = noteOf(badges);
		return note === void 0 ? "" : `<span class="note">${esc(note)}</span>`;
	};
	const fieldsHtml = (facts) => facts.map(([label, text]) => `<span class="lbl">${esc(label)}</span><span class="v">${inline(text)}</span>`).join("");
	const itemHtml = (item) => `<li>${[
		`<span class="title">${inline(item.title)}</span>`,
		whereHtml(item.where),
		noteHtml(item.badges),
		linkHtml(item)
	].filter((part) => part !== "").join(" ")}</li>`;
	const itemsHtml = (items) => items === void 0 || items.length === 0 ? "" : `<ul class="items">${items.map(itemHtml).join("")}</ul>`;
	/** One line of a case file: a box, the title, a margin note and the PR; it opens into typed fields. */
	function rowHtml(row, lookWhy) {
		const look = lookWhy !== void 0;
		const byAgent = row.badges.some((b) => b.tone === "ai") && !row.facts.some(([label]) => label === "Written by");
		const facts = [
			...look ? [["Look first because", lookWhy]] : [],
			...row.facts,
			...byAgent ? [["Written by", "The agent."]] : []
		];
		const summary = `<span class="box" aria-hidden="true"></span><span class="t"><span>${inline(row.title)}</span></span>${noteHtml(row.badges)}${linkHtml(row)}`;
		return `<li class="row${look ? " look" : ""}"${look ? " id=\"look-first\"" : ""}><details${look ? " open" : ""}><summary>${summary}</summary><div class="fields">${fieldsHtml(facts)}${itemsHtml(row.items)}</div></details></li>`;
	}
	const head = (id, heading, note) => `<div class="formhead"><h2 id="${id}-title">${esc(heading)}</h2>${note === "" ? "" : `<span class="no">${esc(note)}</span>`}</div>`;
	const sheet = (id, className, inner) => `<section class="sheet ${className}" id="${id}" aria-labelledby="${id}-title">${inner}</section>`;
	const introHtml = (intro) => intro === void 0 ? "" : `<p class="intro">${esc(intro)}</p>`;
	/** What a sheet says about its own size, top right. */
	const NOTES = {
		ready: (n) => `${plural(n, "PR")} passed the gate`,
		"by-hand": (n) => plural(n, "PR"),
		around: (n) => plural(n, "incident"),
		human: () => "everything a human did",
		docs: (n) => plural(n, "claim")
	};
	const noteFor = ({ id, count }) => NOTES[id]?.(count) ?? "";
	function lookOf(report) {
		const row = lookFirstRow(report);
		const { lookFirst } = report.summary;
		if (row === void 0 || lookFirst === null) return void 0;
		return {
			row,
			why: `${lookFirst.why.charAt(0).toUpperCase()}${lookFirst.why.slice(1)}.`
		};
	}
	const sameLink = (a, b) => a.link !== void 0 && a.link.url === b.link?.url && a.link.label === b.link.label;
	/** The sheet that has to carry the look-first PR itself, because none of its own lines is that PR. */
	function lookHome(sections, look) {
		if (look === void 0) return void 0;
		const cases = sections.filter((s) => s.id === "ready" || s.id === "by-hand");
		if (cases.some((s) => s.rows.some((r) => sameLink(r, look.row)))) return void 0;
		const wanted = look.row.stamp === "CHECK BY HAND" ? "by-hand" : "ready";
		return (cases.find((s) => s.id === wanted) ?? cases[0])?.id;
	}
	function caseRows(section, look, carries) {
		const lines = section.rows.map((row) => look !== void 0 && sameLink(row, look.row) ? rowHtml(row, look.why) : rowHtml(row));
		if (carries && look !== void 0) lines.unshift(rowHtml(look.row, look.why));
		return `<ul class="rows">${lines.join("")}</ul>`;
	}
	/** Case files and the plain list of doc claims: lines that open. */
	function casesSheet(section, report, look, carries) {
		const { id, heading, more } = section;
		const conflicts = id === "ready" ? riskyConflicts(report).map((text) => `<p class="conflict">${inline(text)}</p>`).join("") : "";
		const fold = more === void 0 ? "" : `<details class="more"><summary>${esc(more.label)}</summary><ul class="rows">${more.rows.map((r) => rowHtml(r)).join("")}</ul></details>`;
		return sheet(id, id === "docs" ? "plain" : "case", `${head(id, heading, noteFor(section))}${introHtml(section.intro)}${caseRows(section, look, carries)}${conflicts}${fold}`);
	}
	const RAW_SHOWN = 110;
	function incidentLine(row) {
		const raw = row.raw?.replace(/\s+/g, " ");
		const shown = raw === void 0 ? "" : `<div class="raw">${esc(raw.length > RAW_SHOWN ? `${raw.slice(0, RAW_SHOWN)}…` : raw)}</div>`;
		const full = row.raw === void 0 || row.raw.length <= RAW_SHOWN ? "" : `<span class="lbl">The first error, as logged</span><span class="v raw-full">${esc(row.raw)}</span>`;
		const hit = row.items?.length ?? 0;
		const more = `<details class="rest"><summary>${hit === 0 ? "In full" : `In full, and the ${plural(hit, "job")} it hit`}</summary><div class="fields">${fieldsHtml(row.facts)}${full}${itemsHtml(row.items)}</div></details>`;
		return `<tr><td class="when">${esc(row.time ?? "")}</td><td><span class="ttl">${inline(row.title)}</span>${shown}${more}</td><td class="imp">${esc(row.impact ?? "")}</td></tr>`;
	}
	function incidentSheet(section) {
		const table = `<table class="incidents"><thead><tr><th scope="col">When</th><th scope="col">What happened</th><th scope="col">Impact</th></tr></thead><tbody>${section.rows.map(incidentLine).join("")}</tbody></table>`;
		return sheet(section.id, "incident", `${head(section.id, section.heading, noteFor(section))}${table}`);
	}
	const factOf = (row, label) => row.facts.find(([l]) => l === label)?.[1];
	const firstName = (who) => who.split(" ")[0] ?? who;
	function memoSheet(section) {
		const bullets = section.rows.map((row) => `<li>${inline(factOf(row, "In full") ?? row.title)}</li>`).join("");
		const byAgent = section.rows.some((row) => row.badges.some((b) => b.tone === "ai")) ? `<p class="by">written by the agent</p>` : "";
		return sheet(section.id, "memo", `${head(section.id, section.heading, "")}<dl class="to"><dt class="lbl">To</dt><dd>Day shift</dd><dt class="lbl">From</dt><dd>William A., night desk</dd></dl><ul>${bullets}</ul>${byAgent}<div class="sig" aria-label="Signed W. A.">W. A.</div>`);
	}
	function signInLine(row) {
		const who = firstName(factOf(row, "Who") ?? "");
		const rest = row.facts.filter(([label]) => label !== "Who" && label !== "What");
		const aside = row.badges.map((b) => `<span class="aside">${esc(b.text)}</span>`).join(" ");
		const more = rest.length === 0 ? "" : `<details class="rest"><summary>Evidence</summary><div class="fields">${fieldsHtml(rest)}</div></details>`;
		return `<tr><td>${esc(row.time ?? "")}</td><td>${esc(who)}</td><td>${inline(row.title)}${aside === "" ? "" : ` ${aside}`}${more}</td><td class="s">${esc(who)}</td></tr>`;
	}
	function signInSheet(section) {
		const table = `<table class="signin"><thead><tr><th scope="col">Time</th><th scope="col">Name</th><th scope="col">What they did</th><th scope="col">Signed</th></tr></thead><tbody>${section.rows.map(signInLine).join("")}</tbody></table>`;
		return sheet(section.id, "signin-sheet", `${head(section.id, section.heading, noteFor(section))}${introHtml(section.intro)}${table}`);
	}
	function slipHtml(item) {
		const text = (item.ai?.reason ?? "").replace(/\s+/g, " ").trim();
		const first = firstSentence(text);
		const rest = text.slice(first.length).trim();
		const options = (item.ai?.options ?? []).map((o) => `<li>${inline(o)}</li>`).join("");
		const more = rest === "" && options === "" ? "" : `<details class="rest"><summary>Read the rest</summary>${rest === "" ? "" : `<p>${inline(rest)}</p>`}${options === "" ? "" : `<p>Options:</p><ol>${options}</ol>`}</details>`;
		return [
			`<article class="slip"><div class="head"><span>Your call</span><span>no PR opened</span></div>`,
			`<h3>${inline(item.title)}</h3>${item.where === void 0 ? "" : `<div class="where">${esc(item.where)}</div>`}`,
			`<p>${inline(first)}</p>${more}<div class="by">written by the agent</div></article>`
		].join("");
	}
	function slipsSection(section) {
		const slips = section.rows.flatMap((row) => row.items ?? []).map(slipHtml).join("");
		return `<section class="slipsec" id="${section.id}" aria-labelledby="${section.id}-title"><h2 id="${section.id}-title">${esc(section.heading)} <b>${section.count}</b></h2>${introHtml(section.intro)}<div class="slips">${slips}</div></section>`;
	}
	function chainHtml({ logChain }) {
		if (logChain === null || logChain.lines === 0) return "";
		const text = logChain.ok ? `LOG CHAIN VERIFIED ✓ ${logChain.lines}` : "LOG CHAIN NOT VERIFIED";
		return `<span class="chain ${logChain.ok ? "ok" : "no"}" title="${esc(plural(logChain.lines, "log line"))}">${pixelText(text, 2)}</span>`;
	}
	/** `13:44`, or nothing when the log has no times. */
	const clockOf = (ms, report) => ms === null ? "" : formatClock(ms, report.timeZone);
	function shiftText(report) {
		const { start, end } = report.facts;
		return start === null || end === null ? "" : `${clockOf(start, report)}–${clockOf(end, report)}`;
	}
	/** `22 DEC` for the postmark. */
	const postmarkDay = (date) => new Intl.DateTimeFormat("en-GB", {
		day: "numeric",
		month: "short",
		timeZone: "UTC"
	}).format(Date.parse(`${date}T00:00:00Z`)).toUpperCase();
	function postmark(report) {
		const text = (y, words) => `<text x="39" y="${y}" text-anchor="middle" font-size="13" fill="currentColor" stroke="none">${esc(words)}</text>`;
		return `<svg class="mark" width="78" height="78" viewBox="0 0 78 78" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="39" cy="39" r="35"/><circle cx="39" cy="39" r="25"/>${text(37, postmarkDay(report.date))}${text(51, clockOf(report.facts.end, report))}</svg>`;
	}
	function numbersHtml({ summary: { counts } }) {
		const number = (n, label, tone) => `<div class="${tone}">${pixelText(String(n), 7)}<small>${label}</small></div>`;
		return `<div class="nums">${number(counts.prs, counts.prs === 1 ? "PR to review" : "PRs to review", "prs")}${number(counts.yourCall, "your call", "calls")}${number(counts.lostRuns, counts.lostRuns === 1 ? "run lost" : "runs lost", "lost")}</div>`;
	}
	function postcardHtml(report) {
		const { verdict, reason } = report.summary;
		const { mood, eyebags } = moodOf(report);
		const { durationMs, end } = report.facts;
		const all = tally(report);
		const shift = shiftText(report);
		return [
			`<section class="sheet postcard" id="postcard" aria-label="Postcard"><div class="front"><img alt="" src="assets/postcard.svg"><div class="greet">${pixelText("GREETINGS FROM", 3)}${pixelText("LAST NIGHT", 6)}</div>`,
			`<div class="band${isBadNight(report) ? " bad" : ""}">${pixelText(verdict.replace(/^An? /, "").replace(/\.$/, ""), 5)}</div></div>`,
			`<div class="back"><div class="stampbox"><img alt="" src="${facePath(mood, eyebags)}"></div>${postmark(report)}`,
			`<p class="dear">Dear day shift,<br>${all === "" ? "" : `${esc(all)}.`}</p>`,
			numbersHtml(report),
			`<p class="why"><strong>${esc(verdict)}</strong> ${esc(reason)}</p>`,
			shift === "" ? "" : `<p class="meta">Shift ${shift} (${formatDuration(durationMs ?? 0)}, ${esc(report.timeZone)}). Handed over ${clockOf(end, report)}.</p>`,
			chainHtml(report),
			"</div></section>"
		].join("");
	}
	/** Every section on its own piece of paper: cases and docs on the left, the incident report, memo and sign-in sheet on the right, the slips below. */
	function deskHtml(report, sections) {
		const { opener } = report;
		const note = opener === null ? "" : `<p class="opener">${esc(opener)} <span class="by">written by the agent</span></p>`;
		const nothing = sections.length === 0 ? `<p class="opener">Nothing needs you this morning.</p>` : "";
		const look = lookOf(report);
		const home = lookHome(sections, look);
		const sheetOf = (section) => {
			if (section.id === "around") return incidentSheet(section);
			if (section.id === "mistakes") return memoSheet(section);
			if (section.id === "human") return signInSheet(section);
			return casesSheet(section, report, look, section.id === home);
		};
		const column = (className, ids) => {
			const html = sections.filter((s) => ids.includes(s.id)).map(sheetOf).join("");
			return html === "" ? "" : `<div class="${className}">${html}</div>`;
		};
		const slips = sections.filter((s) => s.id === "your-call").map(slipsSection).join("");
		const desk = `${column("left", [
			"ready",
			"by-hand",
			"docs"
		])}${column("side", [
			"around",
			"mistakes",
			"human"
		])}`;
		return `${postcardHtml(report)}${note}${desk === "" ? "" : `<div class="desk">${desk}</div>`}${slips}${nothing}`;
	}
	/** Four kraft tabs; each also covers the sheets that belong under it, so the tour can mark the right one. */
	const TABS = [
		{
			label: "Postcard",
			targets: ["postcard"]
		},
		{
			label: "To review",
			targets: [
				"ready",
				"by-hand",
				"docs",
				"look-first"
			]
		},
		{
			label: "What went wrong",
			targets: [
				"around",
				"mistakes",
				"human"
			]
		},
		{
			label: "Your call",
			targets: ["your-call"]
		}
	];
	function navHtml(sections) {
		const ids = /* @__PURE__ */ new Set(["postcard", ...sections.map((s) => s.id)]);
		return TABS.flatMap(({ label, targets }) => {
			const first = targets.find((id) => ids.has(id));
			return first === void 0 ? [] : [`<a class="tab" href="#${first}" data-covers="${targets.join(" ")}">${esc(label)}</a>`];
		}).join("");
	}
	/** The plain copies, always one click away. */
	const plainLinks = ({ report, onboarding }) => [...report === null ? [] : [`<a class="tool" href="${esc(report)}">Plain report</a>`], ...onboarding === null ? [] : [`<a class="tool" href="${esc(onboarding)}">Onboarding</a>`]].join("");
	/** The command the visitor hands over with; it waits at the prompt, typed by nobody. */
	const COMMAND = "handover";
	const PROMPT_HINT = "Press Enter to hand over · Esc to skip to the report";
	function terminalHtml(report) {
		const { verdict, reason } = report.summary;
		const shift = shiftText(report);
		const all = tally(report, saysLostRuns(report));
		return [
			`<h1>night-cartographer${shift === "" ? "" : ` · shift ${shift}`} · 1 message</h1>`,
			`<p>${esc(verdict)} ${esc(reason)}</p>`,
			all === "" ? "" : `<p>${esc(all)}.</p>`,
			`<p class="prompt">&gt; <span id="typed">${COMMAND}</span><span id="cursor-term">_</span></p>`,
			`<p class="hint" id="term-hint">${PROMPT_HINT}</p>`
		].join("");
	}
	// src/page/desk.ts
	const MAX_CANS = 6;
	const TYPE_MS = 24;
	function setUpDesk(doc, { report, sound, calm, random }) {
		const find = (selector) => {
			const node = doc.querySelector(selector);
			if (node === null) throw new Error(`index.html has no ${selector}`);
			return node;
		};
		const [nav, main, view, dock, line, live, brand] = [
			"#nav",
			"main",
			"#view",
			"#dock",
			"#line",
			"#live",
			"#brand"
		].map(find);
		const [back, next, face, machine, cans] = [
			"#back",
			"#next",
			"#face",
			"#machine",
			"#cans"
		].map(find);
		const portrait = find("#face img");
		const { eyebags } = moodOf(report);
		const sections = sectionsOf(report);
		brand.innerHTML = pixelText("Night desk", 3);
		view.innerHTML = deskHtml(report, sections);
		nav.innerHTML = navHtml(sections);
		const stops = tourOf(report).filter((s) => doc.getElementById(s.on) !== null);
		let mode = "reading";
		let at = 0;
		let paused = false;
		let rounds = 0;
		let quips = 0;
		let typing;
		let full = "";
		const stopTyping = () => {
			clearInterval(typing);
			typing = void 0;
			line.textContent = full;
		};
		const say = (text) => {
			clearInterval(typing);
			full = text;
			live.textContent = text;
			if (calm) {
				stopTyping();
				return;
			}
			let shown = 0;
			line.textContent = "";
			typing = setInterval(() => {
				shown += 2;
				line.textContent = text.slice(0, shown);
				if (shown >= text.length) stopTyping();
			}, TYPE_MS);
		};
		const showFace = (mood) => {
			portrait.src = facePath(mood, eyebags);
		};
		const setMode = (to) => {
			mode = to;
			dock.dataset["mode"] = to;
			face.toggleAttribute("disabled", to !== "reading" && to !== "chat");
		};
		/** The tab whose sheets include `id` is the current one. */
		const markTab = (id) => {
			for (const tab of nav.querySelectorAll("a")) {
				const current = (tab.dataset["covers"] ?? "").split(" ").includes(id);
				if (current) tab.setAttribute("aria-current", "true");
				else tab.removeAttribute("aria-current");
				if (current) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - 20;
			}
		};
		/** Rings what William talks about and dims the rest; a line inside a sheet keeps its sheet lit. */
		const light = (id) => {
			for (const node of view.querySelectorAll(".lit, .holds")) node.classList.remove("lit", "holds");
			view.classList.toggle("dim", id !== void 0);
			const node = id === void 0 ? null : doc.getElementById(id);
			if (node === null) return;
			node.classList.add("lit");
			node.closest(".sheet:not(.lit)")?.classList.add("holds");
			node.scrollIntoView({
				block: "center",
				behavior: calm ? "auto" : "smooth"
			});
		};
		const labelButtons = () => {
			next.textContent = paused ? "Resume" : at === stops.length - 1 ? "Finish" : "Next";
			back.toggleAttribute("disabled", at === 0);
		};
		const go = (to) => {
			const stop = stops[to];
			if (stop === void 0) return;
			at = to;
			paused = false;
			setMode("tour");
			light(stop.on);
			markTab(stop.on);
			showFace(stop.mood);
			say(stop.say);
			labelButtons();
		};
		const read = () => {
			say("");
			stopTyping();
			light(void 0);
			setMode("reading");
			showFace("neutral");
		};
		const finish = () => {
			read();
			main.scrollTo({ top: 0 });
			markTab("postcard");
			main.focus({ preventScroll: true });
		};
		const forward = () => {
			if (paused) go(at);
			else if (typing !== void 0) stopTyping();
			else if (at < stops.length - 1) go(at + 1);
			else finish();
		};
		/** The reader looks around by themselves: nothing stays dimmed, and Resume goes on with the tour. */
		const wander = () => {
			if (mode !== "tour" || paused) return;
			paused = true;
			light(void 0);
			labelButtons();
		};
		const startGame = () => {
			setMode("game");
			showFace("neutral");
			say(INVITE);
			find("[data-hand=\"0\"]").focus();
		};
		const throwHand = (hand) => {
			const result = play(hand, random(), rounds);
			rounds += 1;
			showFace(result.mood);
			say(result.say);
			if (result.outcome !== "you") return;
			if (cans.childElementCount < MAX_CANS) cans.insertAdjacentHTML("beforeend", "<img alt=\"Night cola\" src=\"assets/cola-can.svg\" width=\"21\" height=\"33\">");
			sound.play((s) => s.lampClick());
		};
		const leaveGame = () => {
			read();
			machine.focus();
		};
		/** The next any-night line in the box. It never touches a tour or a game that is running. */
		const quip = () => {
			if (mode !== "reading" && mode !== "chat") return;
			setMode("chat");
			showFace(quips % 2 === 0 ? "neutral" : "sip");
			say(quipFor(report.date, quips));
			quips += 1;
		};
		back.addEventListener("click", () => go(Math.max(0, at - 1)));
		next.addEventListener("click", forward);
		find("#skip").addEventListener("click", finish);
		face.addEventListener("click", quip);
		face.addEventListener("keydown", (event) => {
			if (event.key !== "Enter") return;
			event.preventDefault();
			quip();
		});
		find("#replay").addEventListener("click", () => {
			go(0);
			next.focus();
		});
		find("#close").addEventListener("click", () => {
			read();
			face.focus();
		});
		machine.addEventListener("click", startGame);
		find("#leave").addEventListener("click", leaveGame);
		for (const button of dock.querySelectorAll("[data-hand]")) button.addEventListener("click", () => throwHand(Number(button.dataset["hand"])));
		main.addEventListener("click", wander);
		nav.addEventListener("click", (event) => {
			const id = event.target.closest("a")?.getAttribute("href")?.slice(1);
			if (id === void 0) return;
			wander();
			markTab(id);
		});
		const gameKey = (key) => {
			const hand = [
				"r",
				"p",
				"s"
			].indexOf(key);
			if (key === "escape") leaveGame();
			else if (hand >= 0) throwHand(hand);
			return key === "escape" || hand >= 0;
		};
		const tourKey = (key, onControl) => {
			if (key === "escape" || key === "s") finish();
			else if (key === "arrowright" || !onControl && (key === "enter" || key === " ")) forward();
			else if (key === "arrowleft") go(Math.max(0, at - 1));
			else return false;
			return true;
		};
		doc.addEventListener("keydown", (event) => {
			if (event.ctrlKey || event.metaKey || event.altKey || mode === "reading" || mode === "chat") return;
			const key = event.key.toLowerCase();
			const onControl = event.target instanceof Element && event.target.closest("a, button, summary") !== null;
			if (mode === "game" ? gameKey(key) : tourKey(key, onControl)) event.preventDefault();
		});
		read();
		return { startTour() {
			go(0);
			next.focus({ preventScroll: true });
		} };
	}
	// src/page/intro.ts
	/** Where the clock's hands point at `HH:MM`, in degrees. */
	function handAngles(clock) {
		const [hours = 0, minutes = 0] = clock.split(":").map(Number);
		return {
			hour: (hours % 12 + minutes / 60) * 30,
			minute: minutes * 6
		};
	}
	/** The hands from the shift's start to its end, always turning forward. */
	function clockTurn(start, end) {
		const minutesOf = (clock) => {
			const [h = 0, m = 0] = clock.split(":").map(Number);
			return h * 60 + m;
		};
		const passed = (minutesOf(end) - minutesOf(start) + 1440) % 1440;
		const from = handAngles(start);
		return {
			from,
			to: {
				hour: from.hour + passed / 2,
				minute: from.minute + passed * 6
			}
		};
	}
	const ZOOM_AT = 500;
	const SUNRISE_AT = 1e3;
	const RING_AT = 4400;
	/** The phone rings this long before it shows a missed call. */
	const MISSED_MS = 3e4;
	const CONNECTED_TEXT = "CONNECTED · WILLIAM A., NIGHT DESK";
	const MISSED_TEXT = "1 missed call";
	const fade = (from, to) => [{ opacity: from }, { opacity: to }];
	const move = (from, to) => [{ transform: from }, { transform: to }];
	/** What moves at sunrise: element, frames, delay and duration in ms. */
	function sunriseSteps(start, end) {
		const { from, to } = clockTurn(start, end);
		const day = [
			"#wall-day",
			"#band-day",
			"#desk-day",
			"#vignette-day"
		].map((id) => [
			id,
			fade(0, 1),
			1900,
			1300
		]);
		return [
			[
				"#stars",
				fade(.7, 0),
				0,
				900
			],
			[
				"#moon",
				move("translateY(0)", "translateY(210px)"),
				0,
				1600
			],
			[
				"#sky-dawn",
				fade(0, 1),
				100,
				1100
			],
			[
				"#city-lights",
				fade(.8, 0),
				600,
				900
			],
			[
				"#blinds-down",
				[
					{
						transform: "scaleY(1)",
						opacity: .92
					},
					{
						transform: "scaleY(.1)",
						opacity: .92,
						offset: .8
					},
					{
						transform: "scaleY(.1)",
						opacity: 0
					}
				],
				900,
				900
			],
			[
				"#blinds-up",
				fade(0, 1),
				1500,
				300
			],
			[
				"#sun",
				move("translateY(150px)", "translateY(0)"),
				1100,
				1600
			],
			[
				"#skyline",
				[{ fill: "#0b1222" }, { fill: "#7d8aa3" }],
				1100,
				1700
			],
			[
				"#sky-day",
				fade(0, 1),
				1500,
				1300
			],
			[
				"#lamp-glow",
				fade(1, 0),
				1900,
				90
			],
			[
				"#lamp-pool",
				fade(1, 0),
				1900,
				90
			],
			[
				"#lamp-bulb-off",
				fade(0, 1),
				1900,
				90
			],
			[
				"#window-frame",
				[{ fill: "#20252f" }, { fill: "#e9e2d5" }],
				1900,
				1300
			],
			[
				"#vignette-night",
				fade(1, 0),
				1900,
				1300
			],
			[
				"#sunlight",
				fade(0, .13),
				2200,
				1100
			],
			...day,
			[
				"#clock-hour",
				move(`rotate(${from.hour}deg)`, `rotate(${to.hour}deg)`),
				0,
				3200
			],
			[
				"#clock-minute",
				move(`rotate(${from.minute}deg)`, `rotate(${to.minute}deg)`),
				0,
				3200
			],
			[
				"#monitor-night",
				fade(1, 0),
				2600,
				350
			],
			[
				"#monitor-day",
				fade(0, 1),
				2750,
				350
			]
		];
	}
	function setText(root, selector, text) {
		const node = root.querySelector(selector);
		if (node !== null) node.textContent = text;
	}
	function animate(root, selector, frames, delay, duration) {
		root.querySelector(selector)?.animate(frames, {
			delay,
			duration,
			easing: "ease-in-out",
			fill: "both"
		});
	}
	/** Everything written in the scene comes from the report. */
	function dressScene(stage, report) {
		setText(stage, "#scene-shift", shiftText(report));
		setText(stage, "#scene-end", clockOf(report.facts.end, report));
		setText(stage, "#scene-verdict", report.summary.verdict.replace(/^An? /, "").replace(/\.$/, "").toUpperCase());
		stage.querySelector("#scene-verdict-box")?.setAttribute("fill", isBadNight(report) ? "#a83c28" : "#1f8a4c");
	}
	/** Shrinks the terminal onto the monitor in the scene. */
	function leaveTerminal(intro, term) {
		const screen = intro.querySelector("#monitor-screen")?.getBoundingClientRect();
		const { innerWidth, innerHeight } = window;
		const small = screen === void 0 ? "scale(.3)" : `translate(${screen.left}px, ${screen.top}px) scale(${screen.width / innerWidth}, ${screen.height / innerHeight})`;
		term.animate([
			{
				transform: "none",
				opacity: 1
			},
			{
				transform: small,
				opacity: 1,
				offset: .85
			},
			{
				transform: small,
				opacity: 0
			}
		], {
			duration: 600,
			easing: "ease-in",
			fill: "forwards"
		});
	}
	/** How the camera frames the monitor's screen (`box`) in a window of `width` by `height`. An empty box, as in a page not laid out, gets a plain 4x. */
	function zoomTarget(box, width, height) {
		const origin = {
			x: box.left + box.width / 2,
			y: box.top + box.height / 2
		};
		return {
			scale: box.width > 0 && box.height > 0 ? Math.min(width / box.width, height / box.height) : 4,
			origin,
			shift: {
				x: width / 2 - origin.x,
				y: height / 2 - origin.y
			}
		};
	}
	/** The camera moves from the desk into the monitor. */
	function enterMonitor(intro, stage) {
		const { scale, origin, shift } = zoomTarget(intro.querySelector("#monitor-screen")?.getBoundingClientRect() ?? {
			left: 0,
			top: 0,
			width: 0,
			height: 0
		}, window.innerWidth, window.innerHeight);
		stage.style.transformOrigin = `${origin.x}px ${origin.y}px`;
		stage.animate([{ transform: "none" }, { transform: `translate(${shift.x}px, ${shift.y}px) scale(${scale})` }], {
			duration: 700,
			easing: "ease-in",
			fill: "forwards"
		});
	}
	/** The scene's clock hands, set still (not animated) to where the shift began. */
	function setHands(stage, start, end) {
		const { from } = clockTurn(start, end);
		for (const [selector, angle] of [["#clock-hour", from.hour], ["#clock-minute", from.minute]]) {
			const hand = stage.querySelector(selector);
			if (hand !== null) hand.style.transform = `rotate(${angle}deg)`;
		}
	}
	/**
	* Lays out the intro's first frame, still, and returns what starts or ends it; `onDone` runs once, when it ends or is skipped.
	* Null when the page lacks the parts, and then `onDone` has already run.
	*/
	function prepareIntro(intro, { report, scene, sound, calm, onDone }) {
		const stage = intro.querySelector("#stage");
		const term = intro.querySelector("#term");
		const answer = intro.querySelector("#answer");
		const doc = intro.ownerDocument;
		if (stage === null || term === null || answer === null) {
			onDone();
			return null;
		}
		stage.innerHTML = scene;
		dressScene(stage, report);
		term.innerHTML = terminalHtml(report);
		const startShift = clockOf(report.facts.start, report);
		const endShift = clockOf(report.facts.end, report);
		setHands(stage, startShift, endShift);
		let over = false;
		let ringing = false;
		let answered = false;
		const timers = [];
		const later = (ms, run) => {
			timers.push(setTimeout(run, ms));
		};
		const finish = () => {
			if (over) return;
			over = true;
			for (const timer of timers) clearTimeout(timer);
			doc.removeEventListener("keydown", onKey, true);
			doc.removeEventListener("click", onClick, true);
			sound.play((s) => s.ringStop());
			intro.remove();
			onDone();
		};
		/** The phone starts to ring, and keeps on until it is answered or 30 s pass. */
		const ring = () => {
			ringing = true;
			intro.classList.add("ringing");
			setText(stage, "#phone-count", "1");
			answer.hidden = false;
			sound.play((s) => s.ringStart());
			later(MISSED_MS, () => {
				if (answered) return;
				intro.classList.remove("ringing");
				const count = stage.querySelector("#phone-count");
				count?.setAttribute("font-size", "10");
				count?.setAttribute("x", "224");
				setText(stage, "#phone-count", MISSED_TEXT);
				sound.play((s) => s.ringStop());
			});
		};
		/** Picks up: the ring stops, a beep, the camera goes into the monitor, CONNECTED for a beat, then the desk. */
		const pickUp = () => {
			if (over || !ringing || answered) return;
			answered = true;
			intro.classList.remove("ringing");
			answer.hidden = true;
			sound.play((s) => {
				s.ringStop();
				s.beep();
			});
			const toDesk = () => {
				intro.animate(fade(1, 0), {
					duration: 400,
					easing: "ease-out",
					fill: "forwards"
				});
				later(400, finish);
			};
			if (calm) {
				toDesk();
				return;
			}
			enterMonitor(intro, stage);
			sound.play((s) => s.zoom("in"));
			later(700, () => {
				setText(stage, "#mon-call", CONNECTED_TEXT);
				for (const id of ["#mon-who", "#mon-prompt"]) stage.querySelector(id)?.setAttribute("opacity", "0");
			});
			later(1300, toDesk);
		};
		const onKey = (event) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				finish();
			} else if (event.key === "Enter" && !(event.target instanceof Element && event.target.closest("a, button"))) {
				event.preventDefault();
				pickUp();
			}
		};
		const onClick = (event) => {
			const target = event.target instanceof Element ? event.target : null;
			if (target?.closest("#answer, #phone")) {
				event.stopPropagation();
				pickUp();
			} else if (target?.closest("[data-skip-hint]")) {
				event.stopPropagation();
				finish();
			}
		};
		return {
			play() {
				if (over) return;
				intro.classList.remove("waiting");
				term.classList.add("ran");
				term.querySelector("#term-hint")?.remove();
				doc.addEventListener("keydown", onKey, true);
				doc.addEventListener("click", onClick, true);
				if (calm) {
					term.hidden = true;
					ring();
					return;
				}
				later(ZOOM_AT, () => {
					leaveTerminal(intro, term);
					sound.play((s) => s.zoom("out"));
				});
				later(SUNRISE_AT, () => {
					for (const [selector, frames, delay, duration] of sunriseSteps(startShift, endShift)) animate(stage, selector, frames, delay, duration);
					sound.play((s) => {
						s.blinds(.9);
						s.birds(6, 3);
					});
				});
				later(1200, () => {
					term.hidden = true;
				});
				later(RING_AT, ring);
			},
			skip: finish
		};
	}
	// src/page/sound.ts
	/** Off until someone turns it on: browsers play nothing before a click anyway. */
	function makeSound(sfx) {
		let on = false;
		return {
			get on() {
				return on;
			},
			toggle() {
				on = !on;
				if (on) sfx?.unlock();
				else sfx?.ringStop();
				sfx?.setMuted(!on);
			},
			play(effect) {
				if (on && sfx !== void 0) effect(sfx);
			}
		};
	}
	// src/page/start.ts
	const REPLAY_LINK = "<a class=\"tool\" href=\"#replay-intro\" data-replay-intro>Replay intro</a>";
	const NO_LINKS = {
		report: null,
		onboarding: null
	};
	/** Fills the page; false when there is no report, and then the page's own message stays. */
	function startPage(doc, { data, sfx, calm, random, seen }) {
		const { NIGHTSHIFT_REPORT: report, NIGHTSHIFT_LINKS: links, NIGHTSHIFT_SCENE: scene } = data;
		const intro = doc.querySelector("#intro");
		if (report === void 0 || intro === null) return false;
		const template = intro.cloneNode(true);
		const sound = makeSound(sfx);
		const page = doc.querySelector("#page");
		doc.title = `Morning report, ${report.date}`;
		const fillLinks = (root) => {
			for (const slot of root.querySelectorAll("[data-plain]")) slot.innerHTML = plainLinks(links ?? NO_LINKS) + (scene !== void 0 && slot.closest("#page") !== null ? REPLAY_LINK : "");
		};
		const showSound = () => {
			for (const b of doc.querySelectorAll("[data-mute]")) {
				b.textContent = sound.on ? "Sound on" : "Sound off";
				b.setAttribute("aria-pressed", String(sound.on));
			}
		};
		const toggleSound = () => {
			sound.toggle();
			showSound();
		};
		fillLinks(doc);
		const desk = setUpDesk(doc, {
			report,
			sound,
			calm,
			random
		});
		let toured = false;
		let playing = false;
		const open = () => {
			playing = false;
			page?.removeAttribute("inert");
			if (toured) return;
			toured = true;
			desk.startTour();
		};
		/** Dresses `el` as the intro's first frame; null when the page lacks its parts, and then it is gone. */
		const mount = (el, onDone) => {
			playing = true;
			page?.setAttribute("inert", "");
			el.hidden = false;
			el.classList.add("waiting");
			const controls = prepareIntro(el, {
				report,
				scene: scene ?? "",
				sound,
				calm,
				onDone
			});
			if (controls === null) el.remove();
			return controls;
		};
		doc.addEventListener("click", (event) => {
			const target = event.target instanceof Element ? event.target : null;
			if (target?.closest("[data-mute]")) toggleSound();
			else if (target?.closest("[data-replay-intro]")) {
				event.preventDefault();
				if (!playing) replay();
			}
		});
		const replay = () => {
			const el = template.cloneNode(true);
			el.querySelector("#start")?.remove();
			doc.body.prepend(el);
			fillLinks(el);
			showSound();
			mount(el, () => {
				open();
				doc.querySelector("main")?.focus({ preventScroll: true });
			})?.play();
		};
		if (scene === void 0 || seen.read()) {
			intro.remove();
			open();
			return true;
		}
		const controls = mount(intro, () => {
			seen.write();
			open();
		});
		const runHandover = intro.querySelector("#run-handover");
		const skipToReport = intro.querySelector("#skip-report");
		if (controls === null) return true;
		if (runHandover === null || skipToReport === null) {
			controls.play();
			return true;
		}
		const leave = () => doc.removeEventListener("keydown", onKey, true);
		const begin = () => {
			leave();
			intro.querySelector("#start")?.remove();
			if (!sound.on) toggleSound();
			controls.play();
		};
		const skip = () => {
			leave();
			controls.skip();
		};
		const onKey = (event) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.key === "Escape") {
				event.preventDefault();
				skip();
			} else if (event.key === "Enter" && !(event.target instanceof Element && event.target.closest("a, [data-mute], #skip-report"))) {
				event.preventDefault();
				begin();
			}
		};
		runHandover.addEventListener("click", begin);
		skipToReport.addEventListener("click", skip);
		doc.addEventListener("keydown", onKey, true);
		runHandover.focus();
		return true;
	}
	// src/page/main.ts
	startPage(document, {
		data: window,
		sfx: typeof SFX === "undefined" ? void 0 : SFX,
		calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
		seen: seenIn(() => localStorage),
		random: () => (crypto.getRandomValues(/* @__PURE__ */ new Uint32Array(1))[0] ?? 0) / 2 ** 32
	});
})();
