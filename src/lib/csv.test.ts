import { expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

it("reads quotes, commas and line breaks inside cells", () => {
  expect(
    parseCsv('\uFEFFname,team\r\n"Khan, A.","The ""A"" team"\n\n'),
  ).toEqual([
    ["name", "team"],
    ["Khan, A.", 'The "A" team'],
  ]);
  expect(parseCsv('"two\nlines",x')).toEqual([["two\nlines", "x"]]);
});

it("round-trips", () => {
  const rows = [
    ["a", 'b "c"', "d,e"],
    ["", "f\ng", "h"],
  ];
  expect(parseCsv(toCsv(rows))).toEqual(rows);
});

it("defuses formulas", () => {
  expect(toCsv([["=HYPERLINK(1)", "+1", "ok"]])).toBe("'=HYPERLINK(1),'+1,ok");
});
