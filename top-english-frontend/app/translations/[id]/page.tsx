/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Trang Luyện dịch câu / đoạn văn tương tác tối ưu UI/UX tập trung:
 *              Bước 1 Ôn công thức & từ khóa -> Bước 2 Dịch câu / đoạn văn (song song Trái-Phải, khung *** xanh/đỏ, gợi ý 3 nấc có ẩn/hiện, điều hướng Enter) -> Bước 3 Tổng kết
 */

"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import AppLayout from "../../../components/AppLayout";
import { useAuth } from "../../../context/auth-context";
import { useSound } from "../../../context/sound-context";
import { fetchApi } from "../../../lib/api-client";
import { speakText } from "../../../lib/speech";
import {
  CheckTranslationResult,
  TranslationLesson,
} from "../../../lib/translation-types";

type PracticePhase = "prep" | "practice" | "summary";

const LIVE_CONTRACTIONS: ReadonlyArray<[RegExp, string]> = [
  [/\bi'm\b/gi, "I am"],
  [/\bi'd\b/gi, "I would"],
  [/\bi'll\b/gi, "I will"],
  [/\bi've\b/gi, "I have"],
  [/\byou're\b/gi, "you are"],
  [/\byou'll\b/gi, "you will"],
  [/\bwe're\b/gi, "we are"],
  [/\bthey're\b/gi, "they are"],
  [/\bit's\b/gi, "it is"],
  [/\bthat's\b/gi, "that is"],
  [/\blet's\b/gi, "let us"],
  [/\bdon't\b/gi, "do not"],
  [/\bdoesn't\b/gi, "does not"],
  [/\bdidn't\b/gi, "did not"],
  [/\bcan't\b/gi, "cannot"],
  [/\bwon't\b/gi, "will not"],
  [/\bisn't\b/gi, "is not"],
  [/\baren't\b/gi, "are not"],
];

function expandCompletedContractions(raw: string): string {
  // Chỉ bung dạng viết tắt đã gõ xong (trước khoảng trắng hoặc kết thúc chuỗi có dấu câu) để không gây nhảy chữ khi đang gõ dở
  return LIVE_CONTRACTIONS.reduce(
    (acc, [regex, rep]) => acc.replace(regex, (match, offset: number, full: string) => {
      const nextChar = full[offset + match.length];
      if (!nextChar || /[\s.,!?]/.test(nextChar)) {
        return rep;
      }
      return match;
    }),
    raw.replace(/[’‘`]/g, "'"),
  );
}

/**
 * Tạo gợi ý Nấc 2 thông minh: tìm đúng TỪ KẾ TIẾP dựa trên phần học viên đã gõ và khung chữ cái đầu
 */
function buildLevel2Hint(userInput: string, sampleAnswer: string): {
  nextWord: string | null;
  maskedSkeleton: string;
} {
  const cleanTokens = (str: string) =>
    expandCompletedContractions(str)
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

  const sampleRawWords = sampleAnswer.trim().split(/\s+/).filter(Boolean);
  const sampleNorm = cleanTokens(sampleAnswer);
  const userNorm = cleanTokens(userInput);

  let matchIdx = 0;
  while (
    matchIdx < userNorm.length &&
    matchIdx < sampleNorm.length &&
    userNorm[matchIdx] === sampleNorm[matchIdx]
  ) {
    matchIdx++;
  }

  const nextWord =
    matchIdx < sampleRawWords.length ? sampleRawWords[matchIdx] : sampleRawWords[0] || null;

  const maskedSkeleton = sampleRawWords
    .map((w) => {
      const stripped = w.replace(/[^a-zA-Z0-9']/g, "");
      const punct = w.slice(stripped.length);
      if (stripped.length <= 1) return w;
      return `${stripped[0]}${"_".repeat(Math.min(5, stripped.length - 1))}${punct}`;
    })
    .join(" ");

  return { nextWord, maskedSkeleton };
}

interface LiveCharCell {
  char: string;
  state: "correct" | "wrong" | "pending" | "peek";
}

interface LiveWordSlot {
  wordIndex: number;
  punct: string;
  status: "pending" | "active-ok" | "active-wrong" | "correct" | "wrong";
  cells: LiveCharCell[];
}

/**
 * Gom danh sách các cách dịch tương đương khác (đã lọc trùng với câu đang hiển thị chính)
 */
function getEquivalentTranslations(
  primaryText: string,
  sampleAnswer: string,
  acceptedVariants?: string[],
): string[] {
  const seen = new Set<string>();
  const normKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
  if (primaryText.trim()) {
    seen.add(normKey(primaryText));
  }

  const results: string[] = [];
  const pool = [sampleAnswer, ...(acceptedVariants || [])];
  for (const item of pool) {
    const trimmed = (item || "").trim();
    if (!trimmed) continue;
    const key = normKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      results.push(trimmed);
    }
  }
  return results;
}

/**
 * Tạo khung ký tự *** theo từng từ của câu mẫu và tô màu xanh/đỏ theo thời gian thực khi người học gõ.
 * - Hỗ trợ bung dạng viết tắt (I'd -> I would, don't -> do not) để không bị lệch màu đỏ oan.
 * - Tự bám theo biến thể đồng nghĩa (acceptedVariants) khớp nhất với phần người học đang gõ.
 */
function buildLiveMaskSlots(
  userInput: string,
  sampleAnswer: string,
  acceptedVariants: string[] | undefined,
  peekMap: Record<number, number>,
): { slots: LiveWordSlot[]; correctWordsCount: number; totalWords: number } {
  const candidates = [sampleAnswer, ...(acceptedVariants || [])].filter(Boolean);
  const normalizeWord = (w: string) =>
    w
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/[^a-z0-9']/g, "");

  const endsWithSpace = /\s$/.test(userInput);
  const expandedInput = expandCompletedContractions(userInput);
  const rawUserWords = expandedInput.trim() ? expandedInput.trim().split(/\s+/) : [];
  const normUserWords = rawUserWords.map(normalizeWord);

  let bestTarget = sampleAnswer;
  if (normUserWords.length > 0 && candidates.length > 1) {
    let bestScore = -1;
    for (const cand of candidates) {
      const candWords = expandCompletedContractions(cand)
        .trim()
        .split(/\s+/)
        .map(normalizeWord);
      let score = 0;
      for (let i = 0; i < Math.min(normUserWords.length, candWords.length); i++) {
        if (normUserWords[i] === candWords[i]) {
          score += 2;
        } else if (candWords[i].startsWith(normUserWords[i]) && normUserWords[i].length > 0) {
          score += 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestTarget = cand;
      }
    }
  }

  const targetRawWords = expandCompletedContractions(bestTarget)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let correctWordsCount = 0;

  const slots: LiveWordSlot[] = targetRawWords.map((rawWord, idx) => {
    const match = rawWord.match(/^([a-zA-Z0-9'’`-]+)(.*)$/);
    const core = match ? match[1] : rawWord;
    const punct = match ? match[2] : "";
    const targetCoreNorm = normalizeWord(core);

    const hasUserWord = idx < rawUserWords.length;
    const isActiveWord = idx === rawUserWords.length - 1 && !endsWithSpace;
    const peekLevel = peekMap[idx] || 0;

    if (!hasUserWord) {
      const cells: LiveCharCell[] = core.split("").map((ch, ci) => {
        if (peekLevel >= 2 || (peekLevel === 1 && ci === 0)) {
          return { char: ch, state: "peek" };
        }
        return { char: "*", state: "pending" };
      });
      return { wordIndex: idx, punct, status: "pending", cells };
    }

    const typedRaw = rawUserWords[idx];
    const typedCore = typedRaw.replace(/[^a-zA-Z0-9'’`-]/g, "");
    const typedNorm = normalizeWord(typedCore);

    if (typedNorm === targetCoreNorm && targetCoreNorm.length > 0) {
      correctWordsCount++;
      return {
        wordIndex: idx,
        punct,
        status: "correct",
        cells: core.split("").map((ch) => ({ char: ch, state: "correct" })),
      };
    }

    const cells: LiveCharCell[] = [];
    let hasAnyWrong = false;

    for (let ci = 0; ci < core.length; ci++) {
      const expectedChar = core[ci];
      const typedChar = typedCore[ci];

      if (typedChar === undefined) {
        if (isActiveWord) {
          if (peekLevel >= 2 || (peekLevel === 1 && ci === 0)) {
            cells.push({ char: expectedChar, state: "peek" });
          } else {
            cells.push({ char: "*", state: "pending" });
          }
        } else {
          hasAnyWrong = true;
          cells.push({ char: "*", state: "wrong" });
        }
      } else if (typedChar.toLowerCase() === expectedChar.toLowerCase()) {
        cells.push({ char: expectedChar, state: "correct" });
      } else {
        hasAnyWrong = true;
        cells.push({ char: typedChar, state: "wrong" });
      }
    }

    if (typedCore.length > core.length) {
      hasAnyWrong = true;
      for (let extra = core.length; extra < typedCore.length; extra++) {
        cells.push({ char: typedCore[extra], state: "wrong" });
      }
    }

    const status: LiveWordSlot["status"] = isActiveWord
      ? hasAnyWrong
        ? "active-wrong"
        : "active-ok"
      : "wrong";

    return { wordIndex: idx, punct, status, cells };
  });

  return { slots, correctWordsCount, totalWords: targetRawWords.length };
}

function TranslationPracticeContent() {
  const params = useParams();
  const router = useRouter();
  const idOrSlug = typeof params?.id === "string" ? params.id : "";

  const { isAuthenticated, showToast, refreshProfile, addXP } = useAuth();
  const { playClickSound, playSuccessSound } = useSound();

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [lesson, setLesson] = useState<TranslationLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<PracticePhase>("prep");

  const [currentIdx, setCurrentIdx] = useState(0);
  const [completedIndices, setCompletedIndices] = useState<number[]>([]);
  const [passedAnswers, setPassedAnswers] = useState<Record<string, string>>({});
  const [draftInputs, setDraftInputs] = useState<Record<number, string>>({});

  const [userInput, setUserInput] = useState("");
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [isHintVisible, setIsHintVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastResult, setLastResult] = useState<CheckTranslationResult | null>(null);
  const [xpAwardedThisSession, setXpAwardedThisSession] = useState(0);

  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [showLiveMask, setShowLiveMask] = useState(true);
  const [peekedWords, setPeekedWords] = useState<Record<number, number>>({});

  const loadLesson = useCallback(async () => {
    if (!idOrSlug) return;
    setLoading(true);
    try {
      const res = await fetchApi<TranslationLesson>(`/translations/${idOrSlug}`);
      if (res.success && res.data) {
        const data = res.data;
        setLesson(data);
        const done = data.completedSentenceIndices || [];
        setCompletedIndices(done);
        setPassedAnswers(data.passedAnswers || {});

        const firstPending = data.sentences.findIndex((_, i) => !done.includes(i));
        const startIdx = firstPending >= 0 ? firstPending : 0;
        setCurrentIdx(startIdx);
        setUserInput(data.passedAnswers?.[String(startIdx)] || "");

        const hasPrep =
          (data.formulas && data.formulas.length > 0) ||
          (data.keyVocabs && data.keyVocabs.length > 0);
        setPhase(hasPrep ? "prep" : "practice");
      }
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Không tìm thấy bài dịch",
        message: err instanceof Error ? err.message : "Đã có lỗi xảy ra.",
      });
      router.push("/translations");
    } finally {
      setLoading(false);
    }
  }, [idOrSlug, router, showToast]);

  useEffect(() => {
    loadLesson();
  }, [loadLesson]);

  // Tự động focus vào ô gõ mỗi khi vào bước luyện tập hoặc chuyển câu
  useEffect(() => {
    if (phase === "practice" && !loading) {
      const timer = setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [phase, currentIdx, loading]);

  const currentSentence = lesson?.sentences[currentIdx] || null;

  const level2Hint = useMemo(() => {
    if (!currentSentence) return { nextWord: null, maskedSkeleton: "" };
    return buildLevel2Hint(userInput, currentSentence.enSample);
  }, [userInput, currentSentence]);

  const liveMask = useMemo(() => {
    if (!currentSentence) return { slots: [], correctWordsCount: 0, totalWords: 0 };
    return buildLiveMaskSlots(
      userInput,
      currentSentence.enSample,
      currentSentence.acceptedVariants,
      peekedWords,
    );
  }, [userInput, currentSentence, peekedWords]);

  const hasPeekedAnyWord = useMemo(
    () => Object.values(peekedWords).some((v) => v > 0),
    [peekedWords],
  );

  const assembledEnglishParagraph = useMemo(() => {
    if (!lesson) return "";
    return lesson.sentences
      .map((_, idx) => passedAnswers[String(idx)] || "")
      .filter(Boolean)
      .join(" ");
  }, [lesson, passedAnswers]);

  const goToSentence = (idx: number) => {
    if (!lesson || idx < 0 || idx >= lesson.sentences.length) return;
    // Lưu lại nháp đang gõ dở của câu hiện tại trước khi chuyển câu
    setDraftInputs((prev) => ({ ...prev, [currentIdx]: userInput }));
    setCurrentIdx(idx);
    const restored =
      draftInputs[idx] !== undefined
        ? draftInputs[idx]
        : passedAnswers[String(idx)] || "";
    setUserInput(restored);
    setHintLevel(0);
    setIsHintVisible(false);
    setPeekedWords({});
    setLastResult(null);
  };

  const handlePeekWord = (wordIndex: number) => {
    playClickSound();
    setPeekedWords((prev) => {
      const current = prev[wordIndex] || 0;
      const next = current >= 2 ? 0 : current + 1;
      return { ...prev, [wordIndex]: next };
    });
  };

  const handleRevealHint = () => {
    playClickSound();
    setHintLevel((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : 3));
    setIsHintVisible(true);
  };

  const handleInsertNextWord = () => {
    if (!level2Hint.nextWord) return;
    playClickSound();
    const trimmed = userInput.trimEnd();
    const cleanedWord = level2Hint.nextWord.replace(/[.,!?]+$/, "");
    setUserInput(trimmed ? `${trimmed} ${cleanedWord} ` : `${cleanedWord} `);
    textareaRef.current?.focus();
  };

  const handleCheck = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!lesson || !currentSentence) return;

    if (!isAuthenticated) {
      showToast({
        type: "info",
        title: "Cần đăng nhập",
        message: "Vui lòng đăng nhập để kiểm tra đáp án bằng AI và lưu tiến độ XP!",
      });
      router.push("/login");
      return;
    }

    if (!userInput.trim()) {
      showToast({
        type: "info",
        title: "Chưa nhập câu dịch",
        message: "Hãy gõ bản dịch tiếng Anh của bạn vào ô trước khi kiểm tra nhé.",
      });
      return;
    }

    try {
      setChecking(true);
      const effectiveHintLevel = Math.max(hintLevel, hasPeekedAnyWord ? 1 : 0);
      const res = await fetchApi<CheckTranslationResult>(
        `/translations/${lesson._id}/check`,
        {
          method: "POST",
          body: JSON.stringify({
            sentenceIndex: currentIdx,
            userAnswer: userInput.trim(),
            hintLevelUsed: effectiveHintLevel,
          }),
        },
      );

      if (res.success && res.data) {
        const result = res.data;
        setLastResult(result);
        setCompletedIndices(result.progress.completedSentenceIndices);

        if (result.isCorrect) {
          playSuccessSound();
          const trimmedAns = userInput.trim();
          setPassedAnswers((prev) => ({
            ...prev,
            [String(currentIdx)]: trimmedAns,
          }));
          setDraftInputs((prev) => ({ ...prev, [currentIdx]: trimmedAns }));
          if (result.progress.xpEarned > 0) {
            setXpAwardedThisSession((prev) => prev + result.progress.xpEarned);
            addXP(result.progress.xpEarned);
            refreshProfile();
            showToast({
              type: "success",
              title: `Hoàn thành bài dịch (+${result.progress.xpEarned} XP)!`,
              message: "Tuyệt vời! Bạn đã chinh phục toàn bộ bài luyện dịch này.",
            });
          }
        } else {
          playClickSound();
        }
      }
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Kiểm tra thất bại",
        message: err instanceof Error ? err.message : "Không thể kiểm tra câu dịch lúc này.",
      });
    } finally {
      setChecking(false);
    }
  };

  const handleNextOrFinish = () => {
    if (!lesson) return;
    playClickSound();
    if (currentIdx + 1 < lesson.sentences.length) {
      goToSentence(currentIdx + 1);
    } else {
      setPhase("summary");
    }
  };

  const handleRestartLesson = async () => {
    if (!lesson) return;
    playClickSound();
    if (isAuthenticated) {
      try {
        await fetchApi(`/translations/${lesson._id}/reset-progress`, { method: "POST" });
      } catch {
        // Bỏ qua nếu không reset được server
      }
    }
    setCompletedIndices([]);
    setPassedAnswers({});
    setDraftInputs({});
    setCurrentIdx(0);
    setUserInput("");
    setHintLevel(0);
    setIsHintVisible(false);
    setPeekedWords({});
    setLastResult(null);
    setPhase("practice");
  };

  if (loading || !lesson) {
    return (
      <AppLayout>
        <div className="max-w-4xl mx-auto px-4 py-12 flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="size-8 animate-spin text-emerald-600" />
          <span className="text-xs font-bold">Đang tải bài luyện dịch...</span>
        </div>
      </AppLayout>
    );
  }

  const totalSentences = lesson.sentences.length;
  const completedCount = completedIndices.length;
  const progressPct =
    totalSentences > 0 ? Math.min(100, Math.round((completedCount / totalSentences) * 100)) : 0;
  const hasPrepContent =
    (lesson.formulas && lesson.formulas.length > 0) ||
    (lesson.keyVocabs && lesson.keyVocabs.length > 0);
  const isParagraphPractice = lesson.mode === "paragraph" && phase === "practice";

  return (
    <AppLayout>
      <div
        className={`${
          isParagraphPractice ? "max-w-6xl" : "max-w-4xl"
        } mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-4 transition-all duration-200`}
      >
        {/* Header gọn gàng 1 khối duy nhất (tiết kiệm không gian dọc khi học) */}
        <header className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <Link
                href="/translations"
                aria-label="Quay lại danh sách bài dịch"
                className="size-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title="Quay lại danh sách"
              >
                <ArrowLeft className="size-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    {lesson.topic}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    {lesson.level}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400">
                    · {completedCount}/{totalSentences} câu đạt
                  </span>
                </div>
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {lesson.title}
                </h1>
              </div>
            </div>

            {/* Chuyển nhanh giữa Ôn công thức & Luyện dịch */}
            {hasPrepContent && phase !== "summary" && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setPhase("prep");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    phase === "prep"
                      ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  Ôn công thức
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setPhase("practice");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    phase === "practice"
                      ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  Luyện dịch
                </button>
              </div>
            )}
          </div>

          {/* Thanh tiến độ mảnh sát đáy header */}
          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </header>

        {/* =================================================== */}
        {/* BƯỚC 1: ÔN CÔNG THỨC & TỪ KHÓA TRƯỚC KHI DỊCH       */}
        {/* =================================================== */}
        {phase === "prep" && (
          <div className="flex flex-col gap-4 animate-in fade-in duration-200">
            {lesson.description && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 px-1 leading-relaxed">
                {lesson.description}
              </p>
            )}

            {lesson.formulas && lesson.formulas.length > 0 && (
              <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                    <BookOpen className="size-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Công thức & Mẫu câu trọng tâm
                    </h2>
                    <p className="text-xs text-slate-500">
                      Xem lướt trước 30 giây để dịch tự nhiên và đúng cấu trúc hơn
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lesson.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 flex flex-col gap-2"
                    >
                      <div className="text-sm font-black text-emerald-800 dark:text-emerald-300 font-mono">
                        {f.pattern}
                      </div>
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {f.meaning}
                      </div>
                      <div className="flex items-start justify-between gap-2 pt-2 border-t border-emerald-200/50 dark:border-emerald-900/40">
                        <p className="text-xs italic text-slate-600 dark:text-slate-300 leading-relaxed">
                          &quot;{f.example}&quot;
                        </p>
                        <button
                          type="button"
                          onClick={() => speakText(f.example)}
                          aria-label={`Nghe ví dụ ${f.example}`}
                          className="size-8 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <Volume2 className="size-3.5" />
                        </button>
                      </div>
                      {f.note && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                          <Sparkles className="size-3 text-emerald-500 mt-0.5 shrink-0" />
                          <span>{f.note}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {lesson.keyVocabs && lesson.keyVocabs.length > 0 && (
              <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                    <KeyRound className="size-4" />
                  </div>
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Từ vựng chìa khóa ({lesson.topic})
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {lesson.keyVocabs.map((v, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {v.word}
                        </div>
                        {v.phonetic && (
                          <div className="text-[11px] font-mono text-slate-500">{v.phonetic}</div>
                        )}
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {v.meaning}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(v.word)}
                        aria-label={`Nghe phát âm ${v.word}`}
                        className="size-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Volume2 className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setPhase("practice");
                }}
                className="h-12 px-8 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
              >
                <span>Bắt đầu luyện dịch ({totalSentences} câu)</span>
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* =================================================== */}
        {/* BƯỚC 2: MÀN HÌNH LUYỆN DỊCH TẬP TRUNG               */}
        {/* =================================================== */}
        {phase === "practice" && currentSentence && (
          <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
            {/* Thanh điều hướng câu gọn 1 hàng duy nhất (hỗ trợ cuộn ngang mượt khi có 20-30 câu) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => goToSentence(currentIdx - 1)}
                  disabled={currentIdx === 0}
                  aria-label="Câu trước"
                  className="size-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="size-4" />
                </button>

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                  {lesson.sentences.map((_, idx) => {
                    const isDone = completedIndices.includes(idx);
                    const isCurrent = idx === currentIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => goToSentence(idx)}
                        className={`h-8 min-w-8 px-2.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer inline-flex items-center justify-center gap-1 shrink-0 ${
                          isCurrent
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : isDone
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                        }`}
                      >
                        <span>{idx + 1}</span>
                        {isDone && !isCurrent && <CheckCircle2 className="size-3" />}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => goToSentence(currentIdx + 1)}
                  disabled={currentIdx >= totalSentences - 1}
                  aria-label="Câu sau"
                  className="size-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {hasPrepContent && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setShowCheatSheet((v) => !v);
                  }}
                  className={`h-8 px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                    showCheatSheet
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  }`}
                >
                  <BookOpen className="size-3.5" />
                  <span className="hidden sm:inline">
                    {showCheatSheet ? "Ẩn công thức" : "Công thức"}
                  </span>
                </button>
              )}
            </div>

            {/* Bảng tra nhanh công thức & từ khóa (đóng/mở gọn không mất chữ đang gõ) */}
            {showCheatSheet && (
              <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-150">
                {lesson.formulas.length > 0 && (
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 mb-1.5">
                      Công thức nhanh
                    </div>
                    <ul className="space-y-1">
                      {lesson.formulas.map((f, i) => (
                        <li key={i} className="text-xs text-slate-700 dark:text-slate-200">
                          <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                            {f.pattern}
                          </strong>{" "}
                          — {f.meaning}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {lesson.keyVocabs.length > 0 && (
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-300 mb-1.5">
                      Từ khóa chủ đề
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {lesson.keyVocabs.map((v, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => speakText(v.word)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:border-blue-400 cursor-pointer transition-colors"
                        >
                          <strong className="text-blue-700 dark:text-blue-300">{v.word}</strong>
                          <span>({v.meaning})</span>
                          <Volume2 className="size-3 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bố cục song song Trái (Đoạn cần dịch) – Phải (Khu vực viết dịch) ở chế độ Đoạn văn */}
            <div
              className={
                lesson.mode === "paragraph"
                  ? "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
                  : "flex flex-col gap-4"
              }
            >
              {/* CỘT TRÁI: Đoạn văn nguồn & bản ghép tiếng Anh (chế độ Đoạn văn) */}
              {lesson.mode === "paragraph" && (
                <div className="lg:col-span-5 lg:sticky lg:top-20 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlignLeft className="size-4 text-emerald-600 shrink-0" />
                      <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                        Đoạn văn cần dịch
                      </h2>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500">
                      Câu {currentIdx + 1}/{totalSentences}
                    </span>
                  </div>

                  {/* Đoạn tiếng Việt mạch lạc, tự nhiên */}
                  <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60">
                    <p className="text-sm leading-8 text-slate-700 dark:text-slate-200">
                      {lesson.sentences.map((s, idx) => {
                        const isCurrent = idx === currentIdx;
                        const isDone = completedIndices.includes(idx);
                        return (
                          <span
                            key={idx}
                            onClick={() => goToSentence(idx)}
                            title={`Chuyển sang câu ${idx + 1}`}
                            className={`cursor-pointer rounded-md px-1 py-0.5 transition-colors inline ${
                              isCurrent
                                ? "bg-emerald-200/90 dark:bg-emerald-800/80 text-slate-950 dark:text-white font-bold"
                                : isDone
                                  ? "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/50"
                            }`}
                          >
                            {s.vi}{" "}
                          </span>
                        );
                      })}
                    </p>
                  </div>

                  {/* Bản dịch tiếng Anh đang ghép dần */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                        Bản dịch của bạn
                      </span>
                      {assembledEnglishParagraph && (
                        <button
                          type="button"
                          onClick={() => speakText(assembledEnglishParagraph)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Volume2 className="size-3.5" /> Nghe
                        </button>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50/35 dark:bg-emerald-950/15 border border-emerald-200/60 dark:border-emerald-900/40 min-h-[76px]">
                      <p className="text-sm leading-7 text-slate-800 dark:text-slate-100">
                        {lesson.sentences.map((_, idx) => {
                          const passed = passedAnswers[String(idx)];
                          if (passed) {
                            return (
                              <span
                                key={idx}
                                onClick={() => goToSentence(idx)}
                                className={`cursor-pointer rounded px-0.5 transition-colors ${
                                  idx === currentIdx
                                    ? "bg-emerald-200/70 dark:bg-emerald-800/60 font-semibold"
                                    : "text-emerald-800 dark:text-emerald-300"
                                }`}
                              >
                                {passed}{" "}
                              </span>
                            );
                          }
                          if (idx === currentIdx && userInput.trim()) {
                            return (
                              <span
                                key={idx}
                                className="text-teal-700 dark:text-teal-300 italic underline decoration-dashed underline-offset-4"
                              >
                                {userInput.trim()}{" "}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={idx}
                              onClick={() => goToSentence(idx)}
                              className={`cursor-pointer text-xs italic ${
                                idx === currentIdx
                                  ? "text-emerald-600 dark:text-emerald-400 font-bold"
                                  : "text-slate-400"
                              }`}
                            >
                              […]{" "}
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* CỘT PHẢI (hoặc Toàn chiều rộng ở chế độ từng câu): Khu vực viết & kiểm tra */}
              <div
                className={`${
                  lesson.mode === "paragraph" ? "lg:col-span-7" : ""
                } p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5`}
              >
                {/* Tiêu đề câu & Ghi chú ngữ pháp */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    Câu {currentIdx + 1} / {totalSentences}
                  </span>
                  {currentSentence.grammarNote && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-0.5 rounded-full">
                      <Sparkles className="size-3 shrink-0" />
                      <span>{currentSentence.grammarNote}</span>
                    </span>
                  )}
                </div>

                {/* Câu tiếng Việt cần dịch (ở chế độ Đoạn văn trên Desktop chỉ hiện trên mobile để tránh lặp lại cột trái) */}
                <div
                  className={`${
                    lesson.mode === "paragraph" ? "lg:hidden" : ""
                  } p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700`}
                >
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-relaxed">
                    {currentSentence.vi}
                  </p>
                </div>

                {/* Hộp Gợi ý 3 nấc gọn sạch (chỉ 1 nút Ẩn duy nhất) */}
                {hintLevel > 0 && isHintVisible && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 flex flex-col gap-2.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                        <Lightbulb className="size-3.5" />
                        <span>Gợi ý Nấc {hintLevel}/3</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setIsHintVisible(false);
                        }}
                        aria-label="Ẩn gợi ý"
                        className="px-2 py-0.5 rounded-lg text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-200/60 dark:hover:bg-amber-900/50 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <X className="size-3.5" /> Ẩn
                      </button>
                    </div>

                    {hintLevel >= 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {currentSentence.hints && currentSentence.hints.length > 0 ? (
                          currentSentence.hints.map((h, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200"
                            >
                              {h}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-amber-800 dark:text-amber-300">
                            Xem thêm trong mục Công thức ở góc trên.
                          </span>
                        )}
                      </div>
                    )}

                    {hintLevel >= 2 && (
                      <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/40 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-mono text-amber-900 dark:text-amber-200 tracking-wide">
                          {level2Hint.maskedSkeleton}
                        </p>
                        {level2Hint.nextWord && (
                          <button
                            type="button"
                            onClick={handleInsertNextWord}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer transition-colors shrink-0"
                          >
                            + Chèn &quot;{level2Hint.nextWord}&quot;
                          </button>
                        )}
                      </div>
                    )}

                    {hintLevel >= 3 && (
                      <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between gap-3">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {currentSentence.enSample}
                        </p>
                        <button
                          type="button"
                          onClick={() => speakText(currentSentence.enSample)}
                          aria-label="Nghe đáp án mẫu"
                          className="size-8 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <Volume2 className="size-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Form gõ tiếng Anh */}
                <form onSubmit={handleCheck} className="flex flex-col gap-3">
                  <textarea
                    ref={textareaRef}
                    rows={3}
                    value={userInput}
                    onChange={(e) => {
                      setUserInput(e.target.value);
                      if (lastResult) setLastResult(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (lastResult?.isCorrect) {
                          handleNextOrFinish();
                        } else {
                          handleCheck();
                        }
                      }
                    }}
                    placeholder="Gõ bản dịch tiếng Anh tại đây… (Enter để kiểm tra)"
                    aria-label="Ô nhập bản dịch tiếng Anh"
                    className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-200 dark:border-slate-700 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none text-base font-medium text-slate-900 dark:text-white resize-none transition-colors"
                  />

                  {/* Khung kiểm tra trực tiếp *** gọn tối giản */}
                  <div className="p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-extrabold">
                          {liveMask.correctWordsCount}/{liveMask.totalWords} từ
                        </span>
                        <span className="hidden sm:inline-flex items-center gap-2 text-slate-500 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <span className="size-2 rounded-full bg-emerald-500" /> Đúng
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="size-2 rounded-full bg-rose-500" /> Sai
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {showLiveMask && hasPeekedAnyWord && (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setPeekedWords({});
                            }}
                            className="font-bold text-amber-600 hover:text-amber-700 dark:text-amber-400 cursor-pointer"
                          >
                            Ẩn từ hé lộ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setShowLiveMask((v) => !v);
                          }}
                          className="font-bold text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {showLiveMask ? (
                            <>
                              <EyeOff className="size-3.5" /> Ẩn ***
                            </>
                          ) : (
                            <>
                              <Eye className="size-3.5" /> Hiện ***
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {showLiveMask && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {liveMask.slots.map((slot) => {
                          const chipStyle =
                            slot.status === "correct"
                              ? "bg-emerald-100/90 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-700"
                              : slot.status === "wrong" || slot.status === "active-wrong"
                                ? "bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-700"
                                : slot.status === "active-ok"
                                  ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 ring-2 ring-emerald-400/25"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-amber-400";

                          return (
                            <button
                              key={slot.wordIndex}
                              type="button"
                              onClick={() => handlePeekWord(slot.wordIndex)}
                              title={
                                slot.status === "correct"
                                  ? "Từ chính xác"
                                  : "Bấm để hé lộ chữ đầu → cả từ → ẩn lại"
                              }
                              className={`px-2 py-0.5 rounded-lg border font-mono text-xs sm:text-sm font-bold tracking-wider transition-colors cursor-pointer inline-flex items-center ${chipStyle}`}
                            >
                              {slot.cells.map((cell, ci) => (
                                <span
                                  key={ci}
                                  className={
                                    cell.state === "correct"
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : cell.state === "wrong"
                                        ? "text-rose-600 dark:text-rose-400"
                                        : cell.state === "peek"
                                          ? "text-amber-600 dark:text-amber-400"
                                          : "text-slate-400 dark:text-slate-500"
                                  }
                                >
                                  {cell.char}
                                </span>
                              ))}
                              {slot.punct && (
                                <span className="text-slate-400 dark:text-slate-500 ml-0.5">
                                  {slot.punct}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Thanh hành động chính: Gợi ý bên trái — Kiểm tra / Tiếp theo bên phải */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRevealHint}
                        disabled={hintLevel >= 3 && isHintVisible}
                        className="h-10 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 disabled:opacity-45 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Lightbulb className="size-4" />
                        <span>
                          {hintLevel === 0
                            ? "Gợi ý (1/3)"
                            : hintLevel === 1
                              ? "Gợi ý thêm (2/3)"
                              : hintLevel === 2
                                ? "Xem đáp án (3/3)"
                                : "Đáp án mẫu"}
                        </span>
                      </button>

                      {hintLevel > 0 && !isHintVisible && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setIsHintVisible(true);
                          }}
                          className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                          <span>Mở lại Nấc {hintLevel}</span>
                        </button>
                      )}
                    </div>

                    {lastResult?.isCorrect ? (
                      <button
                        type="button"
                        onClick={handleNextOrFinish}
                        className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        <span>
                          {currentIdx + 1 < totalSentences ? "Câu tiếp theo (Enter)" : "Xem tổng kết"}
                        </span>
                        <ArrowRight className="size-4" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={checking || !userInput.trim()}
                        className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        {checking ? (
                          <>
                            <Loader2 className="size-4 animate-spin" />
                            <span>Đang chấm…</span>
                          </>
                        ) : (
                          <>
                            <Send className="size-4" />
                            <span>Kiểm tra</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </form>

                {/* Phản hồi chấm bài gọn rõ */}
                {lastResult && (
                  <div
                    className={`p-4 rounded-2xl border flex flex-col gap-2.5 animate-in fade-in duration-150 ${
                      lastResult.isCorrect
                        ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800"
                        : lastResult.verdict === "almost"
                          ? "bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800"
                          : "bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {lastResult.isCorrect ? (
                          <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="size-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        )}
                        <span
                          className={`text-sm font-black ${
                            lastResult.isCorrect
                              ? "text-emerald-800 dark:text-emerald-300"
                              : lastResult.verdict === "almost"
                                ? "text-amber-800 dark:text-amber-300"
                                : "text-rose-800 dark:text-rose-300"
                          }`}
                        >
                          {lastResult.verdict === "exact"
                            ? "Chính xác!"
                            : lastResult.verdict === "correct_alternative"
                              ? "Đúng ý & Tự nhiên!"
                              : lastResult.verdict === "almost"
                                ? "Gần đúng — chỉnh nhẹ nhé"
                                : "Chưa chính xác — thử lại nhé"}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 text-xs font-extrabold text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700">
                        {lastResult.score}/100
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {lastResult.feedback}
                    </p>

                    {!lastResult.isCorrect && lastResult.wordDiff.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {lastResult.wordDiff.map((tok, i) => (
                          <span
                            key={i}
                            className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${
                              tok.status === "correct"
                                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                : tok.status === "missing"
                                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-dashed border-amber-400"
                                  : "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800 line-through"
                            }`}
                          >
                            {tok.status === "missing"
                              ? `+ ${tok.word}`
                              : tok.expected
                                ? `${tok.word} → ${tok.expected}`
                                : tok.word}
                          </span>
                        ))}
                      </div>
                    )}

                    {(() => {
                      const primaryAnswer = lastResult.isCorrect
                        ? lastResult.naturalAlternative || lastResult.sampleAnswer
                        : lastResult.correctedSuggestion || lastResult.sampleAnswer;
                      const equivalentList = getEquivalentTranslations(
                        primaryAnswer,
                        currentSentence.enSample,
                        currentSentence.acceptedVariants,
                      );

                      return (
                        <div className="flex flex-col gap-2">
                          <div className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-[10px] font-extrabold uppercase text-slate-500">
                                {lastResult.isCorrect ? "Đáp án mẫu" : "Gợi ý sửa chuẩn"}
                              </div>
                              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                {primaryAnswer}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakText(primaryAnswer)}
                              aria-label="Nghe câu chuẩn"
                              className="size-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              <Volume2 className="size-4" />
                            </button>
                          </div>

                          {equivalentList.length > 0 && (
                            <div className="p-3 rounded-xl bg-white/65 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 flex flex-col gap-1.5">
                              <div className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <Sparkles className="size-3" />
                                <span>
                                  Các cách dịch tương đương khác ({equivalentList.length})
                                </span>
                              </div>
                              <ul className="flex flex-col gap-1.5">
                                {equivalentList.map((variant, vIdx) => (
                                  <li
                                    key={vIdx}
                                    className="flex items-start justify-between gap-2 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-200/60 dark:border-slate-800/80 first:pt-0 first:border-t-0"
                                  >
                                    <div className="flex items-start gap-2 min-w-0">
                                      <span className="mt-0.5 size-4 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                                        {vIdx + 1}
                                      </span>
                                      <span className="leading-relaxed font-medium">{variant}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => speakText(variant)}
                                      aria-label={`Nghe cách dịch tương đương ${vIdx + 1}`}
                                      className="size-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                    >
                                      <Volume2 className="size-3.5" />
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =================================================== */}
        {/* BƯỚC 3: TỔNG KẾT HOÀN THÀNH & ÔN TẬP SONG NGỮ       */}
        {/* =================================================== */}
        {phase === "summary" && (
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-5 animate-in fade-in duration-200">
            <div className="flex flex-col items-center text-center gap-2 py-2">
              <div className="size-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <Trophy className="size-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Hoàn thành bài luyện dịch!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Đạt <strong>{completedCount}/{totalSentences}</strong> câu · Chủ đề{" "}
                <strong>{lesson.topic}</strong>
                {xpAwardedThisSession > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-extrabold">
                    <Sparkles className="size-3" /> +{xpAwardedThisSession} XP
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                  Ôn tập song ngữ
                </h3>
                {assembledEnglishParagraph && (
                  <button
                    type="button"
                    onClick={() => speakText(assembledEnglishParagraph)}
                    className="px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Volume2 className="size-3.5" /> Nghe toàn bài
                  </button>
                )}
              </div>
              {lesson.sentences.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 mr-1.5">
                        #{idx + 1}
                      </span>
                      {s.vi}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {passedAnswers[String(idx)] || s.enSample}
                    </div>
                    {passedAnswers[String(idx)] &&
                      passedAnswers[String(idx)].toLowerCase().trim() !==
                        s.enSample.toLowerCase().trim() && (
                        <div className="text-[11px] text-slate-500 italic">
                          Mẫu: {s.enSample}
                        </div>
                      )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(s.enSample)}
                    aria-label={`Nghe câu ${idx + 1}`}
                    className="size-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Volume2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleRestartLesson}
                className="h-10 px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="size-4" /> Luyện lại từ đầu
              </button>
              <Link
                href="/translations"
                className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Languages className="size-4" /> Chọn bài dịch khác
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export default function TranslationPracticePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-slate-500 bg-slate-50 dark:bg-slate-950">
          <Loader2 className="size-8 animate-spin text-emerald-600" />
          <span className="text-xs font-bold">Đang tải bài luyện dịch...</span>
        </div>
      }
    >
      <TranslationPracticeContent />
    </Suspense>
  );
}
