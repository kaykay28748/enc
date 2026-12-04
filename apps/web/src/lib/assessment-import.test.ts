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
Answer: A and C

2. Select an option.
A. yes
B. no`);

    expect(result.questions[0].correctAnswer).toEqual(["first", "third"]);
    expect(result.warnings).toContain(
      "Question 2: correct answer not found; select it in the preview.",
    );
  });

  it("detects select-all questions and fill-in-the-blank answer groups", () => {
    const result = parseQuestionText(`Question 1: Select each correct option.
A. First
B. Second
C. Third
Answer: A, C

Question 2: The capital of France is _____.
Answer: Paris | City of Light

Question 3: _____ is the largest planet, and _____ is closest to the Sun.
Answer: Jupiter; Mercury | the planet Mercury`);

    expect(result.questions.map((question) => question.type)).toEqual([
      "MCQ_MULTI",
      "FILL_IN_BLANK",
      "FILL_IN_BLANK",
    ]);
    expect(result.questions[1].correctAnswer).toEqual([["Paris", "City of Light"]]);
    expect(result.questions[2].correctAnswer).toEqual([
      ["Jupiter"],
      ["Mercury", "the planet Mercury"],
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("requires a type choice when the document declares an unsupported type", () => {
    const result = parseQuestionText(`Question 1: Match the terms.
Type: MATCHING`);

    expect(result.questions[0].type).toBeUndefined();
    expect(result.warnings).toContain(
      "Question 1: type “matching” is not recognized; choose a type in the preview.",
    );
    expect(
      validateQuestionDrafts([
        {
          type: "",
          prompt: result.questions[0].prompt,
          options: "",
          correctAnswer: "",
          points: "1",
        },
      ]),
    ).toBe("Question 1: choose a question type.");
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

  it("accepts 100 questions and rejects larger imports", () => {
    const makeQuestionBank = (count: number) =>
      Array.from(
        { length: count },
        (_, index) => `Question ${index + 1}: Prompt ${index + 1}`,
      ).join("\n");

    expect(parseQuestionText(makeQuestionBank(100)).questions).toHaveLength(100);
    expect(() => parseQuestionText(makeQuestionBank(101))).toThrow(
      "An upload can contain at most 100 questions.",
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

  it("requires an answer group for each detected blank", () => {
    expect(
      validateQuestionDrafts([
        {
          type: "FILL_IN_BLANK",
          prompt: "_____ and _____",
          options: "",
          correctAnswer: "first",
          points: "1",
        },
      ]),
    ).toContain("provide accepted answers for each blank");
  });
});
