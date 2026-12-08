/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Kiểu dữ liệu TypeScript chuẩn cho tính năng Luyện dịch câu / đoạn văn theo chủ đề
 */

export type EnglishLevelCode = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type TranslationMode = "sentences" | "paragraph";

export interface TranslationFormulaItem {
  pattern: string;
  meaning: string;
  example: string;
  note?: string;
}

export interface TranslationKeyVocabItem {
  word: string;
  phonetic?: string;
  meaning: string;
}

export interface TranslationSentenceItem {
  vi: string;
  enSample: string;
  acceptedVariants?: string[];
  hints?: string[];
  grammarNote?: string;
}

export interface TranslationLesson {
  _id: string;
  title: string;
  slug: string;
  topic: string;
  level: EnglishLevelCode;
  mode: TranslationMode;
  status: "draft" | "published";
  description: string;
  formulas: TranslationFormulaItem[];
  keyVocabs: TranslationKeyVocabItem[];
  sentences: TranslationSentenceItem[];
  order: number;
  createdBy?: { _id?: string; fullName?: string; email?: string };
  isCompleted?: boolean;
  completedSentenceIndices?: number[];
  passedAnswers?: Record<string, string>;
  bestScore?: number | null;
  lastScore?: number | null;
  attempts?: number;
}

export interface WordDiffToken {
  word: string;
  status: "correct" | "wrong" | "missing" | "extra";
  expected?: string;
}

export interface CheckTranslationResult {
  sentenceIndex: number;
  verdict: "exact" | "correct_alternative" | "almost" | "incorrect";
  isCorrect: boolean;
  score: number;
  feedback: string;
  sampleAnswer: string;
  correctedSuggestion: string;
  naturalAlternative: string;
  wordDiff: WordDiffToken[];
  provider: string;
  progress: {
    completedCount: number;
    totalSentences: number;
    isLessonCompleted: boolean;
    xpEarned: number;
    completedSentenceIndices: number[];
  };
}

export interface TranslationDraftResponse {
  provider: string;
  fallbackReason?: string;
  title: string;
  topic: string;
  level: EnglishLevelCode;
  mode: TranslationMode;
  description: string;
  formulas: TranslationFormulaItem[];
  keyVocabs: TranslationKeyVocabItem[];
  sentences: TranslationSentenceItem[];
}
