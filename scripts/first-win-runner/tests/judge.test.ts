import { describe, expect, it } from "vitest";
import { judge, parseVerdict } from "../checker";
import { loadConfig } from "../config";
import { safeFileNames } from "../goal";

const output = (text: string, over = {}) => ({
  text,
  error: "",
  browserCalls: 1,
  shots: [{ name: "shot-01.png", data: Buffer.from("") }],
  ...over,
});
const good = '{"results":[{"n":1,"pass":true,"evidence":"saw it"}]}';

describe("the independent verdict", () => {
  it("accepts JSON with words around it", () => {
    expect(parseVerdict(`Done {all}. \`\`\`json\n${good}\n\`\`\``)?.results[0]?.pass).toBe(true);
  });
  it("counts anything unproven as failed", () => {
    expect(judge(["a"], output(good)).checks[0]!.pass).toBe(true);
    expect(judge(["a", "b"], output(good)).checks[1]!.pass).toBe(false);
    expect(judge(["a"], output(good, { browserCalls: 0 })).finished).toBe(false);
    expect(judge(["a"], output(good, { shots: [] })).finished).toBe(false);
    expect(
      judge(["a"], output('{"results":[{"n":1,"pass":true,"evidence":" "}]}')).checks[0]!.pass,
    ).toBe(false);
    expect(
      judge(
        ["a"],
        output(
          '{"results":[{"n":1,"pass":true,"evidence":"x"},{"n":1,"pass":false,"evidence":"y"}]}',
        ),
      ).checks[0]!.pass,
    ).toBe(false);
    expect(judge(["a"], output(good.replace("{", '{"opened":false,'))).finished).toBe(false);
    expect(judge(["a"], null).checks[0]!.pass).toBe(false);
  });
});

it("makes file names safe and unique", () => {
  expect(safeFileNames(["../x.csv", "x.csv", "…", ".env"])).toEqual([
    "x.csv",
    "2-x.csv",
    "file-3",
    "env",
  ]);
});

it("names a bad setting without showing its value", () => {
  expect(() =>
    loadConfig({ FIRST_WIN_SITE_URL: "https://a.b", FIRST_WIN_RUNNER_TOKEN: "short-secret" }),
  ).toThrow(/^(?!.*short-secret).*FIRST_WIN_RUNNER_TOKEN/);
});
