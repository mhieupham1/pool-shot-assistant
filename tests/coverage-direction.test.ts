import { describe, expect, it } from "vitest";
import { coverageDirectionForSignedCut } from "../src/ui/controls";

describe("coverageDirectionForSignedCut", () => {
  const object = { x: 1, y: 0.5 };
  const target = { x: 2, y: 0.5 };
  const ghost = { x: 0.8, y: 0.5 };

  it("puts the widget ghost ball on the right for a positive signed cut", () => {
    expect(coverageDirectionForSignedCut({ x: 0.4, y: 0.8 }, ghost, object, target)).toBe(1);
  });

  it("puts the widget ghost ball on the left for a negative signed cut", () => {
    expect(coverageDirectionForSignedCut({ x: 0.4, y: 0.2 }, ghost, object, target)).toBe(-1);
  });

  it("uses the right side as the neutral fallback for a straight hit", () => {
    expect(coverageDirectionForSignedCut({ x: 0.4, y: 0.5 }, ghost, object, target)).toBe(1);
  });
});
