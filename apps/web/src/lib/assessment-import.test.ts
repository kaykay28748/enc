import { describe, expect, it } from "vitest";
import { parseQuestionText, validateQuestionDrafts } from "./assessment-import.js";

describe("parseQuestionText", () => {
  it("extracts objective questions, answer keys, points, and manual questions", () => {
    const result = parseQuestionText(`Question 1: What is 2 + 2?
A. 3
B. 4
Answer: B
Points: 2

Question 2: Is the earth round?
Type: TRUE_FALSE
Answer: True

Question 3: Explain your reasoning.`);

    expect(result.questions).toEqual([
      {
        type: "MCQ_SINGLE",
        prompt: "What is 2 + 2?",
        options: ["3", "4"],
        correctAnswer: "4",
        points: 2,
      },
      {
        type: "TRUE_FALSE",
        prompt: "Is the earth round?",
        options: [],
        correctAnswer: true,
        points: 1,
      },
      {
        type: "SHORT_ANSWER",
        prompt: "Explain your reasoning.",
        options: [],
        correctAnswer: undefined,
        points: 1,
      },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("supports multiple correct options and flags missing answer keys", () => {
    const result = parseQuestionText(`1. Choose both correct answers.
A) first
B) second
C) third
Type: MCQ_MULTI
Answer: A, C

2. Select an option.
A. yes
B. no`);

    expect(result.questions[0].correctAnswer).toEqual(["first", "third"]);
    expect(result.warnings).toContain(
      "Question 2: correct answer not found; select it in the preview.",
    );
  });

  it("flags an answer that does not match the extracted options", () => {
    const result = parseQuestionText(`Question 1: Choose an option.
A. First
B. Second
Answer: C`);

    expect(result.questions[0].correctAnswer).toBeUndefined();
    expect(result.warnings).toContain(
      "Question 1: answer did not match an option; choose it in preview.",
    );
  });

  it("rejects documents without numbered question headings", () => {
    expect(() => parseQuestionText("This has no question headings.")).toThrow(
      "No numbered questions found.",
    );
  });

  it("blocks incomplete imported questions before submitting them to the API", () => {
    expect(
      validateQuestionDrafts([
        {
          type: "MCQ_SINGLE",
          prompt: "Choose an answer.",
          options: "First\nSecond",
          correctAnswer: "",
          points: "1",
        },
      ]),
    ).toBe("Question 1: select the correct answer from the options.");
  });
});
