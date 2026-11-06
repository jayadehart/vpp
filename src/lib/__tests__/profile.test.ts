import { describe, expect, it } from "vitest";
import { describeProfile } from "../profile";

describe("describeProfile", () => {
  it("renders state first, then question/answer lines", () => {
    const text = describeProfile({
      state: "VA",
      answers: [{ question: "Role?", answer: "regulator" }],
    });
    expect(text).toBe("State: VA\nRole? regulator");
  });

  it("handles an empty profile", () => {
    expect(describeProfile({ state: null, answers: [] })).toMatch(/No profile/);
  });
});
