import type { QuestionType } from "@enc/contracts";

const maxFileSize = 10 * 1024 * 1024;
const questionHeading = /^(?:(?:question|q)\s*)?\d+\s*(?:[.):\-]\s*|\s+)(.*)$/i;
const optionLine = /^([A-J])[).:\-]\s*(.+)$/i;
const answerLine = /^(?:correct\s+)?answer\s*:\s*(.+)$/i;

export interface ImportedQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string | string[] | boolean | undefined;
  points: number;
}

export interface QuestionImportResult {
  questions: ImportedQuestion[];
  warnings: string[];
}

export interface QuestionDraftForValidation {
  type: QuestionType;
  prompt: string;
  options: string;
  correctAnswer: string;
  points: string;
}

export function validateQuestionDrafts(questions: QuestionDraftForValidation[]): string | null {
  if (questions.length === 0) return "Add at least one question.";
  if (questions.length > 100) return "Save at most 100 questions to a pool at a time.";

  for (const [index, question] of questions.entries()) {
    const questionNumber = index + 1;
    const prompt = question.prompt.trim();
    if (!prompt) return `Question ${questionNumber}: add a prompt.`;
    if (prompt.length > 5000) return `Question ${questionNumber}: prompt must be 5,000 characters or fewer.`;

    const points = Number(question.points);
    if (!Number.isInteger(points) || points < 1 || points > 1000) {
      return `Question ${questionNumber}: points must be a whole number from 1 to 1,000.`;
    }

    if (question.type === "MCQ_SINGLE" || question.type === "MCQ_MULTI") {
      const options = question.options
        .split("\n")
        .map((option) => option.trim())
        .filter(Boolean);
      if (options.length < 2) {
        return `Question ${questionNumber}: add at least two options.`;
      }
      if (options.length > 10 || options.some((option) => option.length > 500)) {
        return `Question ${questionNumber}: use at most 10 options, each 500 characters or fewer.`;
      }
      if (new Set(options).size !== options.length) {
        return `Question ${questionNumber}: remove duplicate options.`;
      }

      const answers =
        question.type === "MCQ_MULTI"
          ? question.correctAnswer
              .split("\n")
              .map((answer) => answer.trim())
              .filter(Boolean)
          : [question.correctAnswer.trim()].filter(Boolean);
      if (
        answers.length === 0 ||
        new Set(answers).size !== answers.length ||
        answers.some((answer) => !options.includes(answer))
      ) {
        return `Question ${questionNumber}: select the correct answer${question.type === "MCQ_MULTI" ? "s" : ""} from the options.`;
      }
    } else if (
      question.type === "TRUE_FALSE" &&
      question.correctAnswer !== "true" &&
      question.correctAnswer !== "false"
    ) {
      return `Question ${questionNumber}: choose True or False.`;
    }
  }

  return null;
}

export async function extractQuestionsFromFile(file: File): Promise<QuestionImportResult> {
  if (file.size > maxFileSize) {
    throw new Error("Choose a document smaller than 10 MB.");
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  let text: string;
  if (extension === "docx") {
    const { default: mammoth } = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    text = result.value;
  } else if (extension === "pdf") {
    text = await extractPdfText(await file.arrayBuffer());
  } else {
    throw new Error("Upload a .docx Word document or a text-based PDF.");
  }

  if (!text.trim()) {
    throw new Error("No readable text was found. Scanned PDFs are not supported.");
  }
  return parseQuestionText(text);
}

export function parseQuestionText(text: string): QuestionImportResult {
  const blocks: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } | undefined;
  const preamble: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const heading = questionHeading.exec(line);
    if (heading) {
      current = { heading: heading[1].trim(), lines: [] };
      blocks.push(current);
    } else if (current) {
      current.lines.push(line);
    } else if (line) {
      preamble.push(line);
    }
  }

  if (blocks.length === 0) {
    throw new Error(
      "No numbered questions found. Start each question with a heading such as “Question 1:”.",
    );
  }

  const warnings: string[] = [];
  if (preamble.length) warnings.push("Text before the first numbered question was ignored.");
  const questions = blocks.map((block, index) => parseQuestionBlock(block, index, warnings));
  return { questions, warnings };
}

async function extractPdfText(data: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const loadingTask = pdfjs.getDocument({ data });
  try {
    const document = await loadingTask.promise;
    const pageTexts: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pageTexts.push(
        content.items
          .filter((item) => "str" in item)
          .map((item) => ("str" in item ? item.str : ""))
          .join("\n"),
      );
    }
    return pageTexts.join("\n");
  } finally {
    await loadingTask.destroy();
  }
}

function parseQuestionBlock(
  block: { heading: string; lines: string[] },
  index: number,
  warnings: string[],
): ImportedQuestion {
  const prompt = [block.heading];
  const options = new Map<string, string>();
  let answer: string | undefined;
  let declaredType: string | undefined;
  let points = 1;

  for (const line of block.lines) {
    if (!line || /^[-_=]{3,}$/.test(line)) continue;
    const option = optionLine.exec(line);
    if (option) {
      const label = option[1].toUpperCase();
      if (options.has(label)) {
        warnings.push(`Question ${index + 1}: duplicate option label ${label}.`);
      }
      options.set(label, option[2].trim());
      continue;
    }
    const answerMatch = answerLine.exec(line);
    if (answerMatch) {
      if (answer !== undefined) {
        warnings.push(`Question ${index + 1}: multiple answer lines; review the correct answer.`);
      }
      answer = answerMatch[1].trim();
      continue;
    }
    const typeMatch = /^type\s*:\s*(.+)$/i.exec(line);
    if (typeMatch) {
      declaredType = typeMatch[1].trim().toLowerCase();
      continue;
    }
    const pointsMatch = /^points\s*:\s*(.+)$/i.exec(line);
    if (pointsMatch) {
      const value = Number(pointsMatch[1]);
      if (Number.isInteger(value) && value >= 1 && value <= 1000) {
        points = value;
      } else {
        warnings.push(`Question ${index + 1}: invalid points value; using 1 point.`);
      }
      continue;
    }
    prompt.push(line);
  }

  const promptText = prompt.filter(Boolean).join("\n").trim();
  if (!promptText) {
    warnings.push(`Question ${index + 1}: the prompt is empty.`);
  }

  const optionsList = [...options.values()];
  if (new Set(optionsList).size !== optionsList.length) {
    warnings.push(`Question ${index + 1}: duplicate option text.`);
  }
  let type: QuestionType = "SHORT_ANSWER";
  let correctAnswer: ImportedQuestion["correctAnswer"];
  if (
    declaredType === "true_false" ||
    declaredType === "true/false" ||
    declaredType === "true false"
  ) {
    type = "TRUE_FALSE";
  } else if (
    declaredType === "mcq_multi" ||
    declaredType === "multiple select" ||
    declaredType === "multiple response" ||
    declaredType === "multiple answers"
  ) {
    type = "MCQ_MULTI";
  } else if (
    declaredType === "mcq_single" ||
    declaredType === "multiple choice" ||
    optionsList.length > 0
  ) {
    type = "MCQ_SINGLE";
  }

  if (type === "MCQ_SINGLE" || type === "MCQ_MULTI") {
    if (optionsList.length < 2) {
      warnings.push(`Question ${index + 1}: add at least two answer options.`);
    }
    if (answer) {
      const answers = answer
        .split(/[,;|]/)
        .map((value) => value.trim())
        .filter(Boolean);
      const resolved = answers.map((value) => {
        const label = /^([A-J])[).:]?$/i.exec(value)?.[1].toUpperCase();
        if (label && options.has(label)) return options.get(label);
        return [...options.values()].find(
          (option) => option.toLowerCase() === value.toLowerCase(),
        );
      });
      const validResolved = resolved.filter((value): value is string => value !== undefined);
      if (resolved.some((value) => value === undefined)) {
        warnings.push(`Question ${index + 1}: answer did not match an option; choose it in preview.`);
      } else if (type === "MCQ_MULTI") {
        if (new Set(validResolved).size !== validResolved.length) {
          warnings.push(`Question ${index + 1}: duplicate correct answers.`);
        }
        correctAnswer = validResolved;
      } else if (validResolved.length === 1) {
        correctAnswer = validResolved[0];
      } else {
        warnings.push(`Question ${index + 1}: choose one correct answer or mark it MCQ_MULTI.`);
      }
    } else {
      warnings.push(`Question ${index + 1}: correct answer not found; select it in the preview.`);
    }
  } else if (type === "TRUE_FALSE") {
    if (/^(true|t)$/i.test(answer ?? "")) correctAnswer = true;
    else if (/^(false|f)$/i.test(answer ?? "")) correctAnswer = false;
    else warnings.push(`Question ${index + 1}: enter Answer: True or Answer: False.`);
  }

  return { type, prompt: promptText, options: optionsList, correctAnswer, points };
}
