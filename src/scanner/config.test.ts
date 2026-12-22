import { describe, expect, it } from "vitest";
import { finding, hasRule, scan } from "./test-helpers";

describe("plain HTTP API calls", () => {
  it("flags fetch and axios over http://", () => {
    const res = scan({
      "src/api.ts": [
        "export const load = () => fetch('http://api.example.com/notes');",
        "export const save = (data: unknown) => axios.post('http://api.example.com/notes', data);",
      ].join("\n"),
    });
    const hits = res.findings.filter((f) => f.ruleId === "http-api-url");
    expect(hits).toHaveLength(2);
    expect(hits[0].severity).toBe("low");
  });

  it("ignores localhost and https", () => {
    const res = scan({
      "src/api.ts": [
        "fetch('http://localhost:3000/api');",
        "fetch('http://127.0.0.1:8080/health');",
        "fetch('https://api.example.com/notes');",
      ].join("\n"),
    });
    expect(hasRule(res, "http-api-url")).toBe(false);
  });

  it("ignores plain http URLs that are not fetch/axios calls", () => {
    const res = scan({
      "src/links.ts": 'export const docs = "http://example.com/docs";',
    });
    expect(hasRule(res, "http-api-url")).toBe(false);
  });
});

describe("debug logs", () => {
  it("flags console logs that mention a token or session", () => {
    const res = scan({
      "src/auth.ts": ['const session = await signIn();', "console.log('session', session);"].join("\n"),
    });
    const f = finding(res, "console-log-sensitive");
    expect(f?.severity).toBe("low");
    expect(f?.line).toBe(2);
  });

  it("ignores harmless logs and comments", () => {
    const res = scan({
      "src/app.ts": ["console.log('page loaded', pageId);", "// console.log(password);", "// note: token cache below"].join("\n"),
    });
    expect(hasRule(res, "console-log-sensitive")).toBe(false);
  });
});

describe("tokens in localStorage", () => {
  it("flags auth tokens written to localStorage", () => {
    const res = scan({
      "src/auth.ts": "localStorage.setItem('sb_auth_token', session.access_token);",
    });
    const f = finding(res, "token-in-localstorage");
    expect(f?.severity).toBe("low");
    expect(f?.fix).toContain("HttpOnly");
  });

  it("ignores non-auth preferences", () => {
    const res = scan({
      "src/prefs.ts": "localStorage.setItem('theme', 'dark');",
    });
    expect(hasRule(res, "token-in-localstorage")).toBe(false);
  });
});
