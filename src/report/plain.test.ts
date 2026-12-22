import { describe, expect, it } from "vitest";
import { firstSentence, packagePath, plainCause, plainIssue, shorten } from "./plain.js";

const issue = (message?: string) => plainIssue({ message, rule: "ts:S1", issueKey: "K" });

describe("plain words", () => {
  it("says known SonarQube messages shorter, by message and not by rule", () => {
    expect(issue('Provide a compare function that depends on "String.localeCompare", to reliably sort elements alphabetically.')).toBe("Use localeCompare when sorting text");
    expect(issue("Provide a compare function to avoid sorting elements alphabetically.")).toBe("Give this sort a compare function, so it doesn't sort alphabetically");
    expect(issue("Do not pass function `fn` directly to `.reduce(…)`.")).toBe("Don't pass `fn` directly to `.reduce(…)`");
  });

  it("shows an unknown message as it is, one sentence on one line", () => {
    expect(issue("Using http is insecure. Use https.")).toBe("Using http is insecure");
    expect(issue(`Refactor ${"this long function ".repeat(9)}`).length).toBeLessThanOrEqual(90);
    expect(issue()).toBe("SonarQube issue ts:S1");
    expect(plainIssue({ message: undefined, rule: undefined, issueKey: "K" })).toBe("SonarQube issue K");
  });

  it("cuts at a word, closes a code span, and lets no HTML through", () => {
    expect(shorten("one two three four", 12)).toBe("one two…");
    expect(shorten("use `alpha beta gamma` now", 18)).toBe("use `alpha beta…`");
    expect(shorten("x".repeat(30), 10)).toHaveLength(9);
    expect(shorten("a <b>\n`<i>`", 50)).toBe("a &lt;b> `<i>`");
  });

  it("ends a sentence at a full stop, not at a dot inside a name or number", () => {
    expect(firstSentence("cli.ts trusts 10.0.0.0/8 only. The rest is refused.")).toBe("cli.ts trusts 10.0.0.0/8 only.");
    expect(firstSentence("no full stop")).toBe("no full stop");
  });

  it("names a cause only when it knows one, and starts paths at the package", () => {
    expect(plainCause("tirion exited 1: provider stream failed: Claude Code stopped before it answered")).toBe("Claude stopped answering partway through");
    expect(plainCause("git push rejected")).toBe("git push didn't work");
    expect(plainCause("boom")).toBeUndefined();
    expect(packagePath("packages/sync-server/src/migrations.ts:26")).toBe("sync-server/src/migrations.ts:26");
    expect(packagePath("src/a.ts:1")).toBe("src/a.ts:1");
  });
});
