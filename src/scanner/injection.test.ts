import { describe, expect, it } from "vitest";
import { finding, hasRule, scan } from "./test-helpers";

describe("dangerouslySetInnerHTML", () => {
  it("flags raw HTML injection in React", () => {
    const res = scan({
      "src/Note.tsx": 'export const Note = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;',
    });
    const f = finding(res, "dangerous-html");
    expect(f?.severity).toBe("medium");
    expect(f?.clientExposed).toBe(true);
    expect(f?.fix).toContain("DOMPurify.sanitize");
  });

  it("downgrades when a sanitiser is present in the file", () => {
    const res = scan({
      "src/Note.tsx": [
        'import DOMPurify from "dompurify";',
        'export const Note = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />;',
      ].join("\n"),
    });
    const f = finding(res, "dangerous-html");
    expect(f?.severity).toBe("low");
    expect(f?.title).toContain("confirm the value is sanitised");
  });
});

describe("innerHTML / document.write", () => {
  it("flags innerHTML assignment", () => {
    const res = scan({ "src/render.ts": "container.innerHTML = `<p>${userInput}</p>`;" });
    const f = finding(res, "innerhtml-sink");
    expect(f?.severity).toBe("medium");
  });

  it("ignores clearing with an empty string", () => {
    const res = scan({
      "src/render.ts": ['container.innerHTML = "";', "node.outerHTML = '';"].join("\n"),
    });
    expect(hasRule(res, "innerhtml-sink")).toBe(false);
  });

  it("flags document.write", () => {
    const res = scan({ "public/legacy.html": "<script>document.write(location.hash)</script>" });
    expect(hasRule(res, "innerhtml-sink")).toBe(true);
  });
});

describe("eval", () => {
  it("flags eval and new Function", () => {
    const res = scan({
      "src/lib/quiz.ts": ["export const a = (s: string) => eval(s);", "const fn = new Function('a', 'return a');"].join("\n"),
    });
    const hits = res.findings.filter((f) => f.ruleId === "eval-call");
    expect(hits).toHaveLength(2);
    expect(hits[0].severity).toBe("high");
    expect(hits[0].line).toBe(1);
    expect(hits[1].line).toBe(2);
  });

  it("ignores eval as a method or identifier", () => {
    const res = scan({
      "src/lib/safe.ts": ["const x = obj.eval(1);", "const evaluation = 2;", "// eval(userInput)"].join("\n"),
    });
    expect(hasRule(res, "eval-call")).toBe(false);
  });
});

describe("postMessage", () => {
  it("flags a wildcard target origin", () => {
    const res = scan({ "src/embed.ts": 'iframe.contentWindow?.postMessage({ ready: true }, "*");' });
    const f = finding(res, "postmessage-wildcard");
    expect(f?.severity).toBe("medium");
  });

  it("accepts a named origin", () => {
    const res = scan({ "src/embed.ts": 'parent.postMessage({ height: 320 }, "https://myapp.example");' });
    expect(hasRule(res, "postmessage-wildcard")).toBe(false);
  });
});

describe("target=_blank", () => {
  it("flags a new tab without rel", () => {
    const res = scan({ "src/Link.tsx": '<a href={url} target="_blank">Docs</a>' });
    const f = finding(res, "target-blank-noopener");
    expect(f?.severity).toBe("low");
    expect(f?.fix).toContain("noopener");
  });

  it("accepts noopener / noreferrer", () => {
    const res = scan({
      "src/Link.tsx": [
        '<a href={a} target="_blank" rel="noopener noreferrer">A</a>',
        '<a href={b} target="_blank" rel="noreferrer">B</a>',
      ].join("\n"),
    });
    expect(hasRule(res, "target-blank-noopener")).toBe(false);
  });
});

describe("command injection", () => {
  it("flags exec with a template literal", () => {
    const res = scan({
      "server/git.ts": "import { exec } from 'node:child_process';\nexec(`git log ${branch}`, callback);",
    });
    const f = finding(res, "shell-template-exec");
    expect(f?.severity).toBe("medium");
    expect(f?.fix).toContain("execFile");
  });

  it("ignores execFile with an argument array", () => {
    const res = scan({
      "server/git.ts": "execFile('git', ['log', branch], callback);",
    });
    expect(hasRule(res, "shell-template-exec")).toBe(false);
  });
});

describe("SQL concatenation", () => {
  it("flags a SQL query built with + or ${}", () => {
    const res = scan({
      "server/db.ts": [
        "const q1 = db.query('select * from notes where id = ' + id);",
        "const q2 = db.query(`select * from notes where id = ${id}`);",
      ].join("\n"),
    });
    const hits = res.findings.filter((f) => f.ruleId === "sql-string-concat");
    expect(hits).toHaveLength(2);
    expect(hits[0].severity).toBe("high");
    expect(hits[0].fix).toContain("$1");
  });

  it("accepts parameterised queries", () => {
    const res = scan({
      "server/db.ts": "db.query('select * from notes where id = $1', [id]);",
    });
    expect(hasRule(res, "sql-string-concat")).toBe(false);
  });

  it("ignores non-SQL string building", () => {
    const res = scan({ "server/log.ts": "logger.query('timing ' + elapsed);" });
    expect(hasRule(res, "sql-string-concat")).toBe(false);
  });
});
