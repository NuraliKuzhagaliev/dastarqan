import en from "../i18n/translations/en.json";
import es from "../i18n/translations/es.json";
import pt from "../i18n/translations/pt.json";
import ru from "../i18n/translations/ru.json";
import tr from "../i18n/translations/tr.json";
import { messageBytesLeft } from "./limits";
import { isCardMemo, readableMemo } from "./memoText";
import { evenShare, parseZec, zecText } from "./split";

describe("split", () => {
  it.each([
    ["0.05", 5_000_000],
    ["0,05", 5_000_000],
    ["1", 100_000_000],
    ["1.", 100_000_000],
    ["0.00000001", 1],
    ["0.000000001", null],
    ["-1", null],
    ["1e3", null],
    ["", null],
  ])("reads %s", (text, zats) => expect(parseZec(text)).toBe(zats));

  it("writes amounts back without rounding", () => {
    expect([1, 5_000_000, 100_000_000, 123_456_789].map(zecText)).toEqual(["0.00000001", "0.05", "1", "1.23456789"]);
  });

  it("never asks guests for more than the bill", () => {
    expect(evenShare(100, 2, true)).toBe(33);
    expect(evenShare(100, 2, false)).toBe(50);
    expect(evenShare(100, 0, true)).toBe(0);
  });
});

it("hides only the line that is for software", () => {
  expect(readableMemo("Dinner\nPaid 1 ZEC\nzcard1.a.b")).toBe("Dinner\nPaid 1 ZEC");
  expect(readableMemo("plain\ntext")).toBe("plain\ntext");
  expect(isCardMemo("zcard1 is nice")).toBe(false);
});

it("counts the room in bytes, not letters", () => {
  expect(messageBytesLeft("", "aliya") - messageBytesLeft("Сәлем", "aliya")).toBe(10);
});

it("has the same keys and placeholders in every language", () => {
  const holes = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
  for (const language of [es, pt, ru, tr]) {
    expect(Object.keys(language.dastarqan)).toEqual(Object.keys(en.dastarqan));
    for (const [key, text] of Object.entries(en.dastarqan))
      expect(holes(language.dastarqan[key as keyof typeof en.dastarqan])).toEqual(holes(text));
  }
});
