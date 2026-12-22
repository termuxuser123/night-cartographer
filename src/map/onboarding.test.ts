import { describe, expect, it } from "vitest";
import type { CheckedClaim } from "./claims.js";
import { NO_CLAIMS, type ClaimFacts, type RepoClaim, type RepoContradiction } from "./facts.js";
import { claimLine, disagreement, onboardingMarkdown, orderedContradictions, stripMachinePath, urgency } from "./onboarding.js";

const claim = (over: Partial<RepoClaim>): RepoClaim => ({
  subject: "x",
  property: "rule",
  value: "v",
  file: "AGENTS.md",
  line: 1,
  quote: "q",
  source: "doc",
  target: "AGENTS.md",
  status: "verified",
  cited: true,
  refuted: false,
  reason: "ok",
  repo: "actual",
  ...over,
});

const facts = (over: Partial<ClaimFacts>): ClaimFacts => ({ ...NO_CLAIMS, ...over });
const section = (text: string, n: number): string => (text.split(new RegExp(`^## ${n}\\. `, "m"))[1]?.split(/^## \d\. /m)[0] ?? "").split("\n").slice(1).join("\n");

const pair = (a: Partial<RepoClaim>, b: Partial<RepoClaim>): RepoContradiction => {
  const first = claim({ source: "doc", ...a });
  const second = claim({ source: "module", file: "src/a.ts", ...b });
  return { repo: "actual", subject: first.subject, property: first.property, a: first, b: second };
};

describe("onboardingMarkdown", () => {
  it("starts with what the guide is and the counts", () => {
    const text = onboardingMarkdown(facts({ checked: 5, verified: 3, unverified: [claim({ status: "unverified" }), claim({ status: "unverified" })], contradictions: [pair({}, {})] }));
    expect(text.split("\n").slice(0, 9)).toEqual([
      "# Onboarding: your first hour",
      "",
      "This guide was checked by an AI and by plain code, not by a person; every line cites the file and line it comes from.",
      "",
      "- 5 claims checked",
      "- 3 verified",
      "- 2 not verified",
      "- 1 contradiction between docs and code",
      "",
    ]);
  });

  it("has the six sections in order, with a plain line for each empty one", () => {
    const text = onboardingMarkdown(facts({ onboarding: [claim({ subject: "a", property: "rule", value: "b", file: "src/a.ts", source: "module" })] }));
    const headings = text.split("\n").filter((l) => l.startsWith("## "));
    expect(headings).toEqual(["## 1. Run it", "## 2. Before you commit", "## 3. Docs vs code (0)", "## 4. Config cheat sheet", "## 5. Surprises, by area", "## 6. Not verified (0)"]);
    expect(section(text, 1)).toContain("No versions, scripts or places to run commands from were checked.");
    expect(section(text, 2)).toContain("The docs state no rules as musts that were checked.");
    expect(section(text, 3)).toContain("No disagreement between the docs and the code was found.");
    expect(section(text, 4)).toContain("No config settings were checked.");
    expect(section(text, 6)).toContain("Nothing is unverified");
  });

  it("says so when there is nothing checked at all", () => {
    const text = onboardingMarkdown(NO_CLAIMS);
    expect(text).toContain("No checked claims yet.");
    expect(section(text, 1)).toContain("were checked");
    expect(section(text, 6)).toContain("Nothing is unverified");
    expect(text.endsWith("\n")).toBe(true);
  });

  it("says there is nothing else when every claim went to an earlier section", () => {
    const text = onboardingMarkdown(facts({ onboarding: [claim({ subject: "new files", property: "must be", value: "strict" })] }));
    expect(section(text, 5)).toContain("Nothing else was checked.");
  });

  it("puts versions, where to run and the scripts in Run it, and shows the code's version when the docs differ", () => {
    const code = claim({ subject: ".#node", property: "version", value: ">=22.18.0", file: "package.json", line: 130, source: "code" });
    const doc = claim({ subject: ".#node", property: "version", value: ">=22", line: 556 });
    const yarn = claim({ subject: "yarn", property: "version", value: "^4.9.1", line: 557 });
    const pkg = claim({ subject: "package", property: "version", value: "1.0.0" });
    const from = claim({ subject: "yarn commands", property: "must run from", value: "the root directory", line: 41 });
    const text = onboardingMarkdown(
      facts({
        onboarding: [doc, code, yarn, pkg, from, claim({ subject: ".#start", property: "script", value: "true", line: 30 }), claim({ subject: ".#test", property: "script", value: "true", line: 27 })],
        contradictions: [pair(doc, code)],
      }),
    );
    expect(section(text, 1).trim().split("\n")).toEqual([
      "- **Package manager:** Yarn ^4.9.1 (`AGENTS.md:557`)",
      "- **Runtime:** Node >=22.18.0 (`package.json:130`). Docs and code differ: the docs say >=22 (`AGENTS.md:556`)",
      "- **Where to run commands:** yarn commands must run from the root directory (`AGENTS.md:41`)",
      "- **Start:** `start` (`AGENTS.md:30`)",
      "- **Test:** `test` (`AGENTS.md:27`)",
    ]);
    expect(section(text, 1)).not.toContain("1.0.0");
  });

  it("notes the docs' version when the code's value is shown and the docs side was refuted", () => {
    const code = claim({ subject: ".#vitest", property: "version", value: "^5.1.2", file: "package.json", line: 9, source: "code" });
    const refuted = claim({ subject: ".#vitest", property: "version", value: "4", line: 3, status: "unverified", refuted: true });
    const text = onboardingMarkdown(facts({ onboarding: [code], refutedDocs: [refuted, refuted] }));
    expect(section(text, 1)).toContain("**Runtime:** vitest ^5.1.2 (`package.json:9`). Docs and code differ: the docs say 4 (`AGENTS.md:3`)");
    expect(section(text, 1).match(/the docs say/g)).toHaveLength(1);
  });

  it("does not note a difference when docs and code spell the same version differently", () => {
    const code = claim({ subject: ".#node", property: "version", value: ">=22", file: "package.json", source: "code" });
    const doc = claim({ subject: ".#node", property: "version", value: ">= 22", line: 2 });
    const text = onboardingMarkdown(facts({ onboarding: [doc, code] }));
    expect(section(text, 1)).not.toContain("Docs and code differ");
  });

  it("uses a doc's version when the code has none, and names the repo when there are several", () => {
    const a = claim({ subject: ".#node", property: "version", value: ">=20", repo: "one" });
    const b = claim({ subject: ".#node", property: "version", value: ">=22", repo: "two" });
    const text = onboardingMarkdown(facts({ onboarding: [a, b, claim({ subject: ".#test", property: "script", value: "true", repo: "two" })] }));
    expect(section(text, 1)).toContain("- **one:** **Runtime:** Node >=20 (`AGENTS.md:1`)");
    expect(section(text, 1)).toContain("- **two:** **Runtime:** Node >=22 (`AGENTS.md:1`)");
    expect(section(text, 1)).toContain("- **two:** **Test:** `test` (`AGENTS.md:1`)");
  });

  it("joins one script named in two docs, and names the package of a package's script", () => {
    const text = onboardingMarkdown(
      facts({
        onboarding: [
          claim({ subject: ".#test", property: "script", value: "true", line: 27 }),
          claim({ subject: ".#test", property: "script", value: "true", file: "docs.md", line: 76 }),
          claim({ subject: "@acme/web#test:e2e", property: "script", value: "true", line: 9 }),
          claim({ subject: ".#lint:fix", property: "script", value: "true", line: 24 }),
          claim({ subject: ".#typecheck", property: "script", value: "true", line: 21 }),
          claim({ subject: "yarn typecheck", property: "script", value: "true", line: 22 }),
          claim({ subject: ".#release", property: "script", value: "false", line: 23 }),
        ],
      }),
    );
    const run = section(text, 1);
    expect(run).toContain("- **Test:** `test` (`AGENTS.md:27`, `docs.md:76`), `test:e2e` in @acme/web (`AGENTS.md:9`)");
    expect(run).toContain("- **Typecheck:** `typecheck` (`AGENTS.md:21`)");
    expect(run).toContain("- **Lint:** `lint:fix` (`AGENTS.md:24`)");
    expect(run).not.toContain("release");
  });

  it("puts the docs' musts in Before you commit and does not repeat them", () => {
    const text = onboardingMarkdown(
      facts({
        onboarding: [
          claim({ subject: "new files", property: "must be", value: "type-strict", line: 249 }),
          claim({ subject: "eslint-plugin-x", property: "rule", value: "no-untranslated-strings", line: 170 }),
          claim({ subject: "release notes", property: "valid categories", value: "Features, Bugfixes", file: "contributing.md", line: 133 }),
          claim({ subject: "yarn commands", property: "must run from", value: "root", line: 41 }),
          claim({ subject: "cart", property: "unit", value: "cents", file: "src/cart.ts", source: "module", line: 4 }),
          claim({ subject: "cart", property: "must be", value: "positive", file: "src/cart.ts", source: "module", line: 5 }),
        ],
      }),
    );
    expect(section(text, 2).trim().split("\n")).toEqual([
      "- new files · must be: type-strict (`AGENTS.md:249`)",
      "- eslint-plugin-x · rule: no-untranslated-strings (`AGENTS.md:170`)",
      "- release notes · valid categories: Features, Bugfixes (`contributing.md:133`)",
    ]);
    expect(section(text, 1)).toContain("yarn commands must run from root");
    expect(text.match(/new files/g)).toHaveLength(1);
    // a module's own "must" is a surprise, not a rule of the docs
    expect(section(text, 5)).toContain("cart · must be: positive (`src/cart.ts:5`)");
  });

  describe("Docs vs code", () => {
    const secret = pair({ subject: "trustedAuthProxies", property: "default", value: "trustedProxies", file: "docs/config.md", line: 116 }, { subject: "trustedAuthProxies", property: "default", value: "[]", file: "src/load-config.ts", line: 172 });
    const plain = pair({ subject: "yarn", property: "version", value: "3", line: 5 }, { subject: "yarn", property: "version", value: "4", file: "package.json", line: 6 });
    const cors = pair({ subject: "cache", property: "ttl", value: "5", line: 7 }, { subject: "cache", property: "ttl", value: "9", file: "src/cors.ts", line: 8 });

    it("lists security, auth and config items first and keeps the order within each group", () => {
      const order = (list: RepoContradiction[]) => orderedContradictions(list).map((c) => c.subject);
      expect(order([plain, secret, cors])).toEqual(["trustedAuthProxies", "cache", "yarn"]);
      expect(order([])).toEqual([]);
      expect(order([plain])).toEqual(["yarn"]);
    });

    it("puts auth items and empty-list defaults before other config items, whatever order they arrive in", () => {
      const dataDir = pair({ subject: "ACTUAL_DATA_DIR", property: "default", value: "/data", file: "docs/config.md", line: 25 }, { subject: "ACTUAL_DATA_DIR", property: "default", value: "projectRoot", file: "src/load-config.ts", line: 100 });
      const empty = pair({ subject: "allowed", property: "default", value: "all", file: "docs/config.md", line: 3 }, { subject: "allowed", property: "default", value: "[] (empty list)", file: "src/other.ts", line: 4 });
      const node = pair({ subject: "node", property: "version", value: ">=22", line: 5 }, { subject: "node", property: "version", value: ">=22.18", file: "package.json", line: 6 });
      const order = (list: RepoContradiction[]) => orderedContradictions(list).map((c) => c.subject);
      expect(order([dataDir, secret])).toEqual(["trustedAuthProxies", "ACTUAL_DATA_DIR"]);
      expect(order([secret, dataDir])).toEqual(["trustedAuthProxies", "ACTUAL_DATA_DIR"]);
      expect(order([node, dataDir, empty])).toEqual(["allowed", "ACTUAL_DATA_DIR", "node"]);
      expect(urgency(secret)).toBe(0);
      expect(urgency(empty)).toBe(0);
      const bracket = (value: string) => urgency(pair({ subject: "s", property: "default", value: "x", file: "docs/c.md" }, { subject: "s", property: "default", value, file: "src/z.ts" }));
      expect(bracket("[]")).toBe(0);
      expect(bracket("  [ ]")).toBe(0);
      expect(bracket("an Empty List")).toBe(0);
      expect(bracket("x []")).toBe(2);
      expect(bracket("[1]")).toBe(2);
      expect(urgency(dataDir)).toBe(1);
      expect(urgency(node)).toBe(2);
    });

    it("shows trustedAuthProxies before ACTUAL_DATA_DIR in the guide", () => {
      const dataDir = pair({ subject: "ACTUAL_DATA_DIR", property: "default", value: "/data", line: 25 }, { subject: "ACTUAL_DATA_DIR", property: "default", value: "projectRoot", file: "src/load-config.ts", line: 100 });
      const block = section(onboardingMarkdown(facts({ contradictions: [dataDir, secret] })), 3);
      expect(block.indexOf("trustedAuthProxies")).toBeLessThan(block.indexOf("ACTUAL_DATA_DIR"));
    });

    it("words each as docs say X (cite) / code says Y (cite), marked as found by the Mapper and checked by its verifier", () => {
      const text = onboardingMarkdown(facts({ contradictions: [plain, secret] }));
      const block = section(text, 3);
      expect(text).toContain("## 3. Docs vs code (2)");
      const items = block.split("\n").filter((l) => l.startsWith("- "));
      expect(items).toEqual([
        "- Docs say: trustedAuthProxies default is trustedProxies (`docs/config.md:116`) / Code says: trustedAuthProxies default is [] (`src/load-config.ts:172`)  ",
        "- Docs say: Yarn 3 (`AGENTS.md:5`) / Code says: Yarn 4 (`package.json:6`)  ",
      ]);
      expect(block.match(/_Found by the Mapper, checked by its verifier, not by a person\._/g)).toHaveLength(2);
      expect(block).toContain("not as a verdict");
      expect(block.toLowerCase()).not.toContain("bug");
    });

    it("shows a broken link after the contradictions, found by plain code", () => {
      const text = onboardingMarkdown(facts({ contradictions: [plain], brokenLinks: [{ repo: "actual", file: "docs/a.md", line: 8, link: "https://x/y.js", path: "src/y.js", found: "src/y.ts" }, { repo: "actual", file: "docs/b.md", line: 2, link: "https://x/z.js", path: "src/z.js" }] }));
      const block = section(text, 3);
      expect(text).toContain("## 3. Docs vs code (3)");
      expect(block).toContain("- Docs say: it links to `src/y.js` (`docs/a.md:8`) / Code says: no such file; it has `src/y.ts` instead  ");
      expect(block).toContain("- Docs say: it links to `src/z.js` (`docs/b.md:2`) / Code says: no such file  \n");
      expect(block.indexOf("Yarn 3")).toBeLessThan(block.indexOf("src/y.js"));
      expect(block.match(/_Found by plain code that checks links, not by a person\._/g)).toHaveLength(2);
    });

    it("shows an order of precedence nearly whole", () => {
      const order = pair(
        { subject: "env", property: "precedence", value: "env over file", quote: "Environment variables take precedence over the config file in every case." },
        { subject: "env", property: "precedence", value: "file over env", source: "code", quote: "file wins" },
      );
      const text = disagreement(order);
      expect(text).toContain('Docs say: "Environment variables take precedence over the config file in every case."');
      expect(text).toContain("Code says: file over env");
    });
  });

  describe("Config cheat sheet", () => {
    const CODE = "src/load-config.ts";
    const DOC = "docs/config.md";
    const cfg = (over: Partial<RepoClaim>) => claim({ file: CODE, source: "module", property: "default", ...over });
    const rows = (text: string) => section(text, 4).trim().split("\n");

    it("is one table, sorted by setting, with one row per setting", () => {
      const text = onboardingMarkdown(
        facts({
          onboarding: [
            cfg({ subject: "port", value: "5006", line: 106 }),
            cfg({ subject: "port", property: "environment variable", value: "ACTUAL_PORT", line: 107 }),
            cfg({ subject: "hostname", value: "::", line: 112 }),
            cfg({ subject: "ACTUAL_UPLOAD_LIMIT", value: "20", line: 200 }),
            cfg({ subject: "https.key", property: "environment variable", value: "ACTUAL_HTTPS_KEY", line: 183 }),
          ],
        }),
      );
      expect(rows(text)).toEqual([
        "| Setting | Default | Env var | Cite |",
        "| --- | --- | --- | --- |",
        "| ACTUAL_UPLOAD_LIMIT | 20 | ACTUAL_UPLOAD_LIMIT | `src/load-config.ts:200` |",
        "| hostname | :: | – | `src/load-config.ts:112` |",
        "| https.key | – | ACTUAL_HTTPS_KEY | `src/load-config.ts:183` |",
        "| port | 5006 | ACTUAL_PORT | `src/load-config.ts:106`, `src/load-config.ts:107` |",
      ]);
    });

    it("shows a default once with both citations when docs and code agree, and each side when they differ", () => {
      const text = onboardingMarkdown(
        facts({
          onboarding: [
            cfg({ subject: "limit", value: "20", line: 5 }),
            cfg({ subject: "limit", value: "20", file: DOC, source: "doc", line: 54 }),
            cfg({ subject: "webRoot", value: "build dir", line: 6 }),
            cfg({ subject: "webRoot", value: "package files", file: DOC, source: "doc", line: 92 }),
            cfg({ subject: "listed", value: "a, b", line: 7 }),
            cfg({ subject: "listed", value: "['a','b']", file: DOC, source: "doc", line: 8 }),
            cfg({ subject: "docsonly", value: "x", file: DOC, source: "doc", line: 9 }),
          ],
        }),
      );
      expect(rows(text)).toEqual([
        "| Setting | Default | Env var | Cite |",
        "| --- | --- | --- | --- |",
        `| docsonly | x | – | \`${DOC}:9\` |`,
        `| limit | 20 | – | \`${CODE}:5\`, \`${DOC}:54\` |`,
        `| listed | a, b | – | \`${CODE}:7\`, \`${DOC}:8\` |`,
        `| webRoot | docs: package files / code: build dir | – | \`${CODE}:6\`, \`${DOC}:92\` |`,
      ]);
    });

    it("escapes a pipe in a cell and names the repo when there are several", () => {
      const text = onboardingMarkdown(facts({ onboarding: [cfg({ subject: "mode", value: "a | b", line: 3 }), cfg({ subject: "mode", value: "c", line: 3, repo: "other" })] }));
      expect(rows(text)).toContain("| actual: mode | a \\| b | – | `src/load-config.ts:3` |");
      expect(rows(text)).toContain("| other: mode | c | – | `src/load-config.ts:3` |");
    });

    it("keeps a config file's other claims out of the table and shows them as surprises", () => {
      const text = onboardingMarkdown(facts({ onboarding: [cfg({ subject: "port", value: "5006" }), cfg({ subject: "cors", property: "enabled when", value: "flag", line: 9 })] }));
      expect(section(text, 4)).not.toContain("cors");
      expect(section(text, 5)).toContain("cors · enabled when: flag (`src/load-config.ts:9`)");
    });
  });

  describe("Surprises, by area", () => {
    it("groups what is left by file, in a block that is closed by default, with no repeats of the other sections", () => {
      const text = onboardingMarkdown(
        facts({
          onboarding: [
            claim({ subject: "cart", property: "unit", value: "cents", file: "src/cart.ts", source: "module", line: 1 }),
            claim({ subject: "cart", property: "round", value: "up", file: "src/cart.ts", source: "module", line: 2 }),
            claim({ subject: "tax", property: "rate", value: "5", file: "src/tax.ts", source: "module", line: 3 }),
          ],
        }),
      );
      const block = section(text, 5);
      expect(block).toContain("<details>\n<summary><code>src/cart.ts</code> (2)</summary>\n\n- cart · unit: cents (`src/cart.ts:1`)\n- cart · round: up (`src/cart.ts:2`)\n\n</details>");
      expect(block).toContain("<summary><code>src/tax.ts</code> (1)</summary>");
      expect(block).not.toContain("<details open");
      expect(block.indexOf("src/cart.ts")).toBeLessThan(block.indexOf("src/tax.ts"));
    });

    it("drops claims that only restate a file exists or has ts-strict-ignore, and lists a file with nothing else under Also checked", () => {
      const text = onboardingMarkdown(
        facts({
          onboarding: [
            claim({ subject: "src/a.ts", property: "exists", value: "true", file: "docs/a.md", line: 4 }),
            claim({ subject: "src/a.ts", property: "ts-strict-ignore", value: "present", file: "src/a.ts", source: "module", line: 1 }),
            claim({ subject: "src/b.ts", property: "ts-strict-ignore", value: "true", file: "src/b.ts", source: "module", line: 1 }),
            claim({ subject: "src/b.ts", property: "rule", value: "r", file: "src/b.ts", source: "module", line: 2 }),
            claim({ subject: "src/gone.ts", property: "exists", value: "false", file: "docs/c.md", line: 5 }),
          ],
        }),
      );
      const block = section(text, 5);
      expect(block).toContain("<summary><code>src/b.ts</code> (1)</summary>");
      expect(block).toContain("- src/b.ts · rule: r (`src/b.ts:2`)");
      expect(block).not.toContain("ts-strict-ignore: true");
      expect(block).toContain("**Also checked** (all that is known about these files):");
      expect(block).toContain("- `docs/a.md`: src/a.ts exists (`docs/a.md:4`)");
      expect(block).toContain("<summary><code>docs/c.md</code> (1)</summary>");
      expect(block).toContain("- src/gone.ts is absent (`docs/c.md:5`)");
      expect(block).toContain("- `src/a.ts`: src/a.ts · ts-strict-ignore = present (`src/a.ts:1`)");
      expect(block).not.toContain("<summary><code>docs/a.md</code>");
    });

    it("files by repo and file when there are several repos, and words scripts and absent paths plainly", () => {
      const text = onboardingMarkdown(
        facts({
          onboarding: [
            claim({ subject: "a", property: "rule", value: "1", file: "x.md", repo: "one", source: "module" }),
            claim({ subject: "a", property: "rule", value: "2", file: "x.md", repo: "two", source: "module" }),
            claim({ subject: ".#release", property: "script", value: "false", file: "x.md", repo: "two", line: 3 }),
          ],
        }),
      );
      expect(section(text, 5)).toContain("<summary><code>one: x.md</code> (1)</summary>");
      expect(section(text, 5)).toContain("<summary><code>two: x.md</code> (2)</summary>");
      expect(section(text, 5)).toContain("- no script `release` (`x.md:3`)");
    });
  });

  describe("Not verified", () => {
    const unverified = (over: Partial<CheckedClaim>): CheckedClaim => claim({ status: "unverified", ...over });

    it("collapses each claim with the verifier's reason, clearly labelled, and without machine paths", () => {
      const text = onboardingMarkdown(
        facts({
          unverified: [
            unverified({ subject: "yarn test", property: "runs", value: "once", line: 43, reason: "the verifier's citation is invalid: no such file: /home/me/nightshift/data/repos/actual/node_modules/vitest/x.js" }),
            unverified({ subject: "lage", property: "continues", value: "yes", line: 52, reason: "the verifier was unsure" }),
          ],
        }),
      );
      const block = section(text, 6);
      expect(text).toContain("## 6. Not verified (2)");
      expect(block).toContain("**not** confirmed");
      expect(block).toContain("<details>\n<summary>Show the 2 claims that were not verified</summary>");
      expect(block).toContain("- yarn test · runs: once (`AGENTS.md:43`). Not verified: the verifier's citation is invalid: no such file: node_modules/vitest/x.js");
      expect(block).toContain("- lage · continues: yes (`AGENTS.md:52`). Not verified: the verifier was unsure");
      expect(block).not.toContain("/home/me");
      expect(block).toContain("</details>");
    });

    it("strips machine paths up to the repo directory, whatever else surrounds them", () => {
      expect(stripMachinePath("/home/me/nightshift/data/repos/actual/node_modules/x.js")).toBe("node_modules/x.js");
      expect(stripMachinePath("(/a/data/repos/r/b)")).toBe("(b)");
      expect(stripMachinePath("file:/a/data/repos/r/b")).toBe("file:b");
      expect(stripMachinePath("/a/data/repos/r/b/data/repos/s/c")).toBe("c");
      expect(stripMachinePath("/a/data/repos/r/b/data/repos/s")).toBe("b/data/repos/s");
      expect(stripMachinePath("/data/repos/r/b")).toBe("/data/repos/r/b");
      expect(stripMachinePath("//data/repos/r/b")).toBe("b");
      expect(stripMachinePath("/a/data/repos//b")).toBe("/a/data/repos//b");
      expect(stripMachinePath("/a/data/repos/r")).toBe("/a/data/repos/r");
      expect(stripMachinePath("data/repos/r/b")).toBe("data/repos/r/b");
      expect(stripMachinePath("plain")).toBe("plain");
    });

    it("strips every path in a reason, and stays fast on a very long one", () => {
      const text = onboardingMarkdown(facts({ unverified: [unverified({ reason: "/a/data/repos/r/x.js and /b/data/repos/s/y.js" })] }));
      expect(section(text, 6)).toContain("Not verified: x.js and y.js");
      const long = "/a".repeat(50_000) + "/data/repos/r/ok " + "/data/repos".repeat(20_000);
      const start = Date.now();
      expect(stripMachinePath("/a".repeat(100_000))).toBe("/a".repeat(100_000));
      expect(stripMachinePath("/a/data/repos/r".repeat(20_000))).toBe("a/data/repos/r");
      expect(stripMachinePath("/a/data/repos".repeat(20_000))).toBe("data/repos");
      expect(onboardingMarkdown(facts({ unverified: [unverified({ reason: long })] }))).toContain("ok");
      expect(Date.now() - start).toBeLessThan(1000);
    });

    it("cuts a very long reason", () => {
      const text = onboardingMarkdown(facts({ unverified: [unverified({ reason: "x".repeat(500) })] }));
      expect(section(text, 6)).toContain("…");
      expect(section(text, 6)).not.toContain("x".repeat(250));
    });

    it("never lets an unverified claim into the checked sections", () => {
      const text = onboardingMarkdown(facts({ onboarding: [claim({ subject: "ok", property: "p", value: "v" })], unverified: [unverified({ subject: "doubtful", property: "p", value: "w" })] }));
      const [checked = "", rest = ""] = text.split("## 6. ");
      expect(checked).not.toContain("doubtful");
      expect(rest).toContain("doubtful");
    });
  });

  it("writes one line per claim: a path or script reads as a fact, anything else as subject · property: value", () => {
    expect(claimLine(claim({ subject: "src/a.ts", property: "exists", value: "true", line: 4 }))).toBe("src/a.ts exists (`AGENTS.md:4`)");
    expect(claimLine(claim({ subject: ".#lint", property: "script", value: "true", line: 4 }))).toBe("script `lint` (`AGENTS.md:4`)");
    expect(claimLine(claim({ subject: "@a/b#lint", property: "script", value: "false", line: 4 }))).toBe("no script `lint` in @a/b (`AGENTS.md:4`)");
    expect(claimLine(claim({ subject: "port", property: "default", value: "1", line: 4 }))).toBe("port · default: 1 (`AGENTS.md:4`)");
  });

  it("keeps every line's file:line citation in a full guide", () => {
    const text = onboardingMarkdown(
      facts({
        checked: 4,
        verified: 3,
        onboarding: [
          claim({ subject: ".#node", property: "version", value: ">=22", line: 1 }),
          claim({ subject: "cart", property: "unit", value: "cents", file: "src/cart.ts", source: "module", line: 2 }),
          claim({ subject: "port", property: "default", value: "1", file: "src/load-config.ts", source: "module", line: 3 }),
        ],
        unverified: [claim({ subject: "no", property: "p", value: "v", status: "unverified", line: 4 })],
      }),
    );
    const bullets = text.split("\n").filter((l) => /^(- |\| )/.test(l) && !l.startsWith("- ") === false && !/claims? (checked|verified)|not verified$|^- \d/.test(l));
    expect(bullets.length).toBeGreaterThan(0);
    for (const line of bullets) expect(line).toMatch(/`[^`]+:\d+`/);
  });
});
