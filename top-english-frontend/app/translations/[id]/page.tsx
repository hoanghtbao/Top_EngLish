/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Trang Luyện dịch câu / đoạn văn tương tác:
 *              Bước 1 Ôn công thức & từ khóa chủ đề -> Bước 2 Dịch từng câu (gợi ý 3 nấc + AI chấm ngữ nghĩa + tô màu từng từ) -> Bước 3 Tổng kết & thưởng XP
 */

"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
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

/**
 * Tạo gợi ý Nấc 2 thông minh:
 * - Tìm đúng TỪ KẾ TIẾP dựa trên phần tiếng Anh học viên đã gõ
 * - Đồng thời tạo khung che chữ cái đầu cho toàn bộ câu mẫu (VD: I w____ l___ to...)
 */
function buildLevel2Hint(userInput: string, sampleAnswer: string): {
  nextWord: string | null;
  maskedSkeleton: string;
} {
  const cleanTokens = (str: string) =>
    str
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

  const sampleRawWords = sampleAnswer.trim().split(/\s+/).filter(Boolean);
  const sampleNorm = cleanTokens(sampleAnswer);
  const userNorm = cleanTokens(userInput);

  // Tìm từ đầu tiên học viên chưa gõ khớp theo thứ tự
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
 * Tạo khung ký tự *** theo từng từ của câu mẫu và tô màu xanh/đỏ theo thời gian thực khi người học gõ.
 * - Tự động nhận diện biến thể đồng nghĩa (acceptedVariants) khớp nhất với những gì học viên đang gõ.
 * - Hỗ trợ hé lộ cục bộ từng ô *** khi người học bấm trực tiếp vào từ đang bí.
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
  const rawUserWords = userInput.trim() ? userInput.trim().split(/\s+/) : [];
  const normUserWords = rawUserWords.map(normalizeWord);

  // Chọn câu đích (mẫu chính hoặc biến thể) khớp nhiều từ đầu nhất với phần người dùng đã gõ
  let bestTarget = sampleAnswer;
  if (normUserWords.length > 0 && candidates.length > 1) {
    let bestScore = -1;
    for (const cand of candidates) {
      const candWords = cand.trim().split(/\s+/).map(normalizeWord);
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

  const targetRawWords = bestTarget.trim().split(/\s+/).filter(Boolean);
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
        if (peekLevel >= 2) {
          return { char: ch, state: "peek" };
        }
        if (peekLevel === 1 && ci === 0) {
          return { char: ch, state: "peek" };
        }
        return { char: "*", state: "pending" };
      });
      return { wordIndex: idx, punct, status: "pending", cells };
    }

    const typedRaw = rawUserWords[idx];
    const typedCore = typedRaw.replace(/[^a-zA-Z0-9'’`-]/g, "");
    const typedNorm = normalizeWord(typedCore);

    // Khớp hoàn toàn từ này
    if (typedNorm === targetCoreNorm && targetCoreNorm.length > 0) {
      correctWordsCount++;
      return {
        wordIndex: idx,
        punct,
        status: "correct",
        cells: core.split("").map((ch) => ({ char: ch, state: "correct" })),
      };
    }

    // So từng ký tự để sáng xanh ký tự đúng, sáng đỏ ký tự sai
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
          // Đã sang từ kế tiếp nhưng từ này bị thiếu ký tự -> báo đỏ vị trí thiếu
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

    // Nếu người dùng gõ dư ký tự so với độ dài từ gốc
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

  const [lesson, setLesson] = useState<TranslationLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<PracticePhase>("prep");

  const [currentIdx, setCurrentIdx] = useState(0);
  const [completedIndices, setCompletedIndices] = useState<number[]>([]);
  const [passedAnswers, setPassedAnswers] = useState<Record<string, string>>({});

  const [userInput, setUserInput] = useState("");
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [isHintVisible, setIsHintVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastResult, setLastResult] = useState<CheckTranslationResult | null>(null);
  const [xpAwardedThisSession, setXpAwardedThisSession] = useState(0);

  // Toggle bảng ôn lại công thức ngay trong màn hình luyện tập
  const [showCheatSheet, setShowCheatSheet] = useState(false);

  // Toggle khung ký tự *** phản hồi xanh/đỏ trực tiếp và lưu các ô từ người học bấm hé lộ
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

        // Tìm câu đầu tiên chưa hoàn thành để học viên tiếp tục ngay
        const firstPending = data.sentences.findIndex((_, i) => !done.includes(i));
        setCurrentIdx(firstPending >= 0 ? firstPending : 0);

        // Nếu bài không có công thức & từ khóa chuẩn bị, vào thẳng bước luyện dịch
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

  const goToSentence = (idx: number) => {
    if (!lesson || idx < 0 || idx >= lesson.sentences.length) return;
    setCurrentIdx(idx);
    setUserInput(passedAnswers[String(idx)] || "");
    setHintLevel(0);
    setIsHintVisible(false);
    setPeekedWords({});
    setLastResult(null);
  };

  const handlePeekWord = (wordIndex: number) => {
    playClickSound();
    setPeekedWords((prev) => {
      const current = prev[wordIndex] || 0;
      // Bấm lần 1: hé lộ chữ đầu, lần 2: xem cả từ, lần 3: ẩn lại thành *** để tự gõ
      const next = current >= 2 ? 0 : current + 1;
      return { ...prev, [wordIndex]: next };
    });
  };

  const handleRevealHint = () => {
    playClickSound();
    setHintLevel((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : 3));
    setIsHintVisible(true);
  };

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

  const handleInsertNextWord = () => {
    if (!level2Hint.nextWord) return;
    playClickSound();
    const trimmed = userInput.trimEnd();
    const cleanedWord = level2Hint.nextWord.replace(/[.,!?]+$/, "");
    setUserInput(trimmed ? `${trimmed} ${cleanedWord} ` : `${cleanedWord} `);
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
      const res = await fetchApi<CheckTranslationResult>(
        `/translations/${lesson._id}/check`,
        {
          method: "POST",
          body: JSON.stringify({
            sentenceIndex: currentIdx,
            userAnswer: userInput.trim(),
            hintLevelUsed: hintLevel,
          }),
        },
      );

      if (res.success && res.data) {
        const result = res.data;
        setLastResult(result);
        setCompletedIndices(result.progress.completedSentenceIndices);

        if (result.isCorrect) {
          playSuccessSound();
          setPassedAnswers((prev) => ({
            ...prev,
            [String(currentIdx)]: userInput.trim(),
          }));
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

  return (
    <AppLayout>
      <div
        className={`${
          lesson.mode === "paragraph" && phase === "practice"
            ? "max-w-6xl"
            : "max-w-4xl"
        } mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 transition-all duration-200`}
      >
        {/* Top Navigation & Title */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/translations"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
          >
            <ArrowLeft className="size-4" /> Quay lại danh sách bài dịch
          </Link>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              {lesson.topic}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
              {lesson.level}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {lesson.mode === "paragraph" ? "Đoạn văn" : "Từng câu"}
            </span>
          </div>
        </div>

        {/* Lesson Header Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug">
                {lesson.title}
              </h1>
              {lesson.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {lesson.description}
                </p>
              )}
            </div>

            {/* Phase Switcher */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0 self-start">
              <button
                type="button"
                onClick={() => setPhase("prep")}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  phase === "prep"
                    ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                1. Ôn công thức
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase("practice");
                  setUserInput(passedAnswers[String(currentIdx)] || userInput);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  phase === "practice"
                    ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                2. Luyện dịch ({completedCount}/{totalSentences})
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              {completedCount}/{totalSentences} câu đạt
            </span>
          </div>
        </div>

        {/* =================================================== */}
        {/* BƯỚC 1: ÔN CÔNG THỨC & TỪ KHÓA TRƯỚC KHI DỊCH       */}
        {/* =================================================== */}
        {phase === "prep" && (
          <div className="flex flex-col gap-5 animate-in fade-in duration-200">
            {/* Formulas Section */}
            {lesson.formulas && lesson.formulas.length > 0 && (
              <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                      <BookOpen className="size-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Công thức & Mẫu câu trọng tâm
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Nắm nhanh các cấu trúc này trước khi dịch để gõ tự nhiên và ít mắc lỗi hơn
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lesson.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 flex flex-col gap-2"
                    >
                      <div className="text-sm font-black text-emerald-800 dark:text-emerald-300 font-mono">
                        {f.pattern}
                      </div>
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        → {f.meaning}
                      </div>
                      <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-emerald-200/50 dark:border-emerald-900/40">
                        <p className="text-xs italic text-slate-600 dark:text-slate-300">
                          &quot;{f.example}&quot;
                        </p>
                        <button
                          type="button"
                          onClick={() => speakText(f.example)}
                          className="size-7 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                          title="Nghe phát âm ví dụ"
                        >
                          <Volume2 className="size-3.5" />
                        </button>
                      </div>
                      {f.note && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          💡 {f.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Key Vocabs Section */}
            {lesson.keyVocabs && lesson.keyVocabs.length > 0 && (
              <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5">
                <div className="flex items-center gap-2">
                  <div className="size-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
                    <KeyRound className="size-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Từ vựng chìa khóa chủ đề ({lesson.topic})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Bấm vào biểu tượng loa để nghe phát âm chuẩn trước khi bắt đầu dịch
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {lesson.keyVocabs.map((v, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {v.word}
                        </div>
                        {v.phonetic && (
                          <div className="text-[10px] font-mono text-slate-400">{v.phonetic}</div>
                        )}
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          {v.meaning}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(v.word)}
                        className="size-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                        title={`Nghe phát âm "${v.word}"`}
                      >
                        <Volume2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Start CTA */}
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setPhase("practice");
                  setUserInput(passedAnswers[String(currentIdx)] || "");
                }}
                className="h-12 px-8 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-600/25 transition cursor-pointer"
              >
                <span>Bắt đầu luyện dịch ngay ({totalSentences} câu)</span>
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* =================================================== */}
        {/* BƯỚC 2: MÀN HÌNH LUYỆN DỊCH TƯƠNG TÁC               */}
        {/* =================================================== */}
        {phase === "practice" && currentSentence && (
          <div className="flex flex-col gap-4 animate-in fade-in duration-200">
            {/* Sentence Navigator + Cheat Sheet Button */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {lesson.sentences.map((_, idx) => {
                  const isDone = completedIndices.includes(idx);
                  const isCurrent = idx === currentIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToSentence(idx)}
                      className={`h-8 min-w-8 px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                        isCurrent
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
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

              {(lesson.formulas.length > 0 || lesson.keyVocabs.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    setShowCheatSheet((v) => !v);
                  }}
                  className={`h-8 px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    showCheatSheet
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  }`}
                >
                  <BookOpen className="size-3.5" />
                  <span>{showCheatSheet ? "Ẩn công thức" : "Xem lại công thức & từ khóa"}</span>
                </button>
              )}
            </div>

            {/* Inline Cheat Sheet Panel (không mất chữ đang gõ!) */}
            {showCheatSheet && (
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-150">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 mb-2">
                    Công thức nhanh
                  </div>
                  <ul className="space-y-1.5">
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
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-300 mb-2">
                    Từ khóa chủ đề
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {lesson.keyVocabs.map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => speakText(v.word)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:border-blue-400 cursor-pointer"
                        title="Bấm để nghe phát âm"
                      >
                        <strong className="text-blue-700 dark:text-blue-300">{v.word}</strong>
                        <span>({v.meaning})</span>
                        <Volume2 className="size-3 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Bố cục song song Trái (Đoạn cần dịch) – Phải (Khu vực viết dịch) khi ở chế độ Đoạn văn */}
            <div
              className={
                lesson.mode === "paragraph"
                  ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                  : "flex flex-col gap-4"
              }
            >
              {/* CỘT TRÁI: Đoạn văn cần dịch & Bản ghép kết quả (chỉ hiện ở chế độ Đoạn văn) */}
              {lesson.mode === "paragraph" && (
                <div className="lg:col-span-5 lg:sticky lg:top-20 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="size-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                        <AlignLeft className="size-4" />
                      </div>
                      <div>
                        <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                          Đoạn văn cần dịch
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          Bấm trực tiếp vào từng câu để chuyển nhanh
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">
                      Câu {currentIdx + 1}/{totalSentences}
                    </span>
                  </div>

                  {/* Đoạn tiếng Việt đầy đủ (highlight câu đang dịch) */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                    <p className="text-xs sm:text-sm leading-7 text-slate-700 dark:text-slate-200">
                      {lesson.sentences.map((s, idx) => {
                        const isCurrent = idx === currentIdx;
                        const isDone = completedIndices.includes(idx);
                        return (
                          <span
                            key={idx}
                            onClick={() => goToSentence(idx)}
                            title={`Chuyển tới câu ${idx + 1}`}
                            className={`cursor-pointer rounded-md px-1.5 py-0.5 transition inline ${
                              isCurrent
                                ? "bg-emerald-200/90 dark:bg-emerald-800/80 text-slate-950 dark:text-white font-extrabold ring-1 ring-emerald-500/40"
                                : isDone
                                  ? "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
                            }`}
                          >
                            <span className="text-[10px] font-black opacity-70 mr-1">
                              [{idx + 1}]
                            </span>
                            {s.vi}{" "}
                          </span>
                        );
                      })}
                    </p>
                  </div>

                  {/* Bản dịch tiếng Anh ghép liền mạch */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                        Bản dịch tiếng Anh của bạn
                      </span>
                      {assembledEnglishParagraph && (
                        <button
                          type="button"
                          onClick={() => speakText(assembledEnglishParagraph)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          title="Nghe phần đoạn văn đã dịch"
                        >
                          <Volume2 className="size-3.5" /> Nghe đoạn đã dịch
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 min-h-[84px]">
                      <p className="text-xs sm:text-sm leading-7 text-slate-800 dark:text-slate-100 font-medium">
                        {lesson.sentences.map((_, idx) => {
                          const passed = passedAnswers[String(idx)];
                          if (passed) {
                            return (
                              <span
                                key={idx}
                                onClick={() => goToSentence(idx)}
                                className={`cursor-pointer rounded px-1 transition ${
                                  idx === currentIdx
                                    ? "bg-emerald-200/70 dark:bg-emerald-800/60 font-bold"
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
                              className={`cursor-pointer italic ${
                                idx === currentIdx
                                  ? "text-emerald-600 dark:text-emerald-400 font-bold"
                                  : "text-slate-400"
                              }`}
                            >
                              [Câu {idx + 1}...]{" "}
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* CỘT PHẢI: Khu vực viết & kiểm tra câu dịch */}
              <div
                className={`${
                  lesson.mode === "paragraph" ? "lg:col-span-7" : ""
                } p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col gap-4`}
              >
              {/* Vietnamese Prompt */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    Câu {currentIdx + 1} / {totalSentences} — Dịch sang tiếng Anh
                  </span>
                  {currentSentence.grammarNote && (
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-0.5 rounded-full">
                      💡 {currentSentence.grammarNote}
                    </span>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-emerald-50/40 dark:from-slate-800/80 dark:to-emerald-950/20 border border-slate-200 dark:border-slate-700">
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-relaxed">
                    {currentSentence.vi}
                  </p>
                </div>
              </div>

              {/* Progressive 3-Level Hint Box */}
              {hintLevel > 0 && isHintVisible && (
                <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-col gap-2.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-amber-200/70 dark:border-amber-800/50">
                    <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                      <Lightbulb className="size-3.5" />
                      <span>Gợi ý đang mở (Nấc {hintLevel}/3) — lướt nhanh rồi ẩn đi để tự nhớ nhé!</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setIsHintVisible(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/90 hover:bg-amber-100 dark:bg-slate-900 dark:hover:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-[11px] font-extrabold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                    >
                      <EyeOff className="size-3.5" /> Ẩn gợi ý
                    </button>
                  </div>

                  {/* Nấc 1: Từ khóa */}
                  {hintLevel >= 1 && (
                    <div className="flex flex-col gap-1">
                      <div className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 uppercase">
                        Gợi ý Nấc 1 – Từ khóa quan trọng
                      </div>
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
                            Hãy áp dụng các từ khóa trong mục &quot;Xem lại công thức & từ khóa&quot;.
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Nấc 2: Từ tiếp theo & Khung chữ cái đầu */}
                  {hintLevel >= 2 && (
                    <div className="pt-2 border-t border-amber-200/70 dark:border-amber-800/50 flex flex-col gap-1.5">
                      <div className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 uppercase">
                        Gợi ý Nấc 2 – Từ tiếp theo & Khung chữ
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {level2Hint.nextWord && (
                          <button
                            type="button"
                            onClick={handleInsertNextWord}
                            className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
                            title="Bấm để chèn nhanh từ này vào ô gõ"
                          >
                            <span>Từ kế tiếp: &quot;{level2Hint.nextWord}&quot;</span>
                            <span>(+ Chèn)</span>
                          </button>
                        )}
                      </div>
                      <p className="text-xs font-mono text-amber-900 dark:text-amber-200 tracking-wide">
                        {level2Hint.maskedSkeleton}
                      </p>
                    </div>
                  )}

                  {/* Nấc 3: Đáp án mẫu */}
                  {hintLevel >= 3 && (
                    <div className="pt-2 border-t border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 uppercase">
                          Gợi ý Nấc 3 – Đáp án mẫu (hãy nghe & gõ lại để ghi nhớ)
                        </div>
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                          {currentSentence.enSample}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(currentSentence.enSample)}
                        className="size-9 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                        title="Nghe đáp án mẫu"
                      >
                        <Volume2 className="size-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* English Typing Form */}
              <form onSubmit={handleCheck} className="flex flex-col gap-3">
                <textarea
                  rows={3}
                  value={userInput}
                  onChange={(e) => {
                    setUserInput(e.target.value);
                    if (lastResult) setLastResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleCheck();
                    }
                  }}
                  placeholder="Gõ bản dịch tiếng Anh của bạn tại đây... (Nhấn Enter để kiểm tra)"
                  className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border-2 border-slate-200 dark:border-slate-700 focus:border-emerald-500 focus:outline-none text-sm sm:text-base font-semibold text-slate-900 dark:text-white resize-none transition"
                />

                {/* Khung ký tự *** theo từng từ — sáng Xanh khi gõ đúng, sáng Đỏ khi gõ sai */}
                <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span className="text-slate-700 dark:text-slate-200 font-extrabold">
                        Khung kiểm tra trực tiếp (***):
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-extrabold">
                        {liveMask.correctWordsCount}/{liveMask.totalWords} từ đúng
                      </span>
                      <span className="hidden sm:inline text-slate-400">
                        • Xanh: đúng · Đỏ: sai · Bấm vào ô *** để hé lộ từ
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {showLiveMask && hasPeekedAnyWord && (
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setPeekedWords({});
                          }}
                          className="text-[11px] font-bold text-amber-600 hover:text-amber-700 dark:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <EyeOff className="size-3.5" /> Ẩn từ đã hé lộ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setShowLiveMask((v) => !v);
                        }}
                        className="text-[11px] font-bold text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showLiveMask ? (
                          <>
                            <EyeOff className="size-3.5" /> Ẩn khung ***
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5" /> Hiện khung ***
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
                            ? "bg-emerald-100 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-700 shadow-xs"
                            : slot.status === "wrong" || slot.status === "active-wrong"
                              ? "bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-700 ring-1 ring-rose-400/30"
                              : slot.status === "active-ok"
                                ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 ring-2 ring-emerald-400/30"
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-amber-400";

                        return (
                          <button
                            key={slot.wordIndex}
                            type="button"
                            onClick={() => handlePeekWord(slot.wordIndex)}
                            title={
                              slot.status === "correct"
                                ? "Từ này bạn đã gõ chính xác!"
                                : "Bấm lần 1: hé lộ chữ đầu · Lần 2: xem cả từ · Lần 3: ẩn lại thành ***"
                            }
                            className={`px-2.5 py-1 rounded-xl border font-mono text-xs sm:text-sm font-extrabold tracking-wider transition-all cursor-pointer inline-flex items-center ${chipStyle}`}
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

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRevealHint}
                      disabled={hintLevel >= 3}
                      className="h-10 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 disabled:opacity-50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {hintLevel < 2 ? (
                        <Lightbulb className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                      <span>
                        {hintLevel === 0
                          ? "Gợi ý Nấc 1 (Từ khóa)"
                          : hintLevel === 1
                            ? "Gợi ý Nấc 2 (Từ kế tiếp)"
                            : hintLevel === 2
                              ? "Gợi ý Nấc 3 (Đáp án mẫu)"
                              : "Đã mở tối đa 3 nấc gợi ý"}
                      </span>
                    </button>

                    {hintLevel > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          setIsHintVisible((v) => !v);
                        }}
                        className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {isHintVisible ? (
                          <>
                            <EyeOff className="size-3.5" />
                            <span>Ẩn gợi ý</span>
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5" />
                            <span>Xem lại gợi ý (Nấc {hintLevel})</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={checking || !userInput.trim()}
                      className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      {checking ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          <span>Đang chấm bài...</span>
                        </>
                      ) : (
                        <>
                          <Send className="size-4" />
                          <span>Kiểm tra câu dịch</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>

              {/* Result Feedback Panel */}
              {lastResult && (
                <div
                  className={`p-4 sm:p-5 rounded-2xl border flex flex-col gap-3 animate-in fade-in duration-200 ${
                    lastResult.isCorrect
                      ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800"
                      : lastResult.verdict === "almost"
                        ? "bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800"
                        : "bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {lastResult.isCorrect ? (
                        <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="size-5 text-rose-600 dark:text-rose-400" />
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
                          ? "Chính xác tuyệt đối!"
                          : lastResult.verdict === "correct_alternative"
                            ? "Đúng ý & Tự nhiên (AI chấp nhận cách diễn đạt khác)!"
                            : lastResult.verdict === "almost"
                              ? "Gần đúng rồi — sửa nhẹ một chút nhé!"
                              : "Chưa đúng ý — hãy thử lại nhé!"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        Điểm: {lastResult.score}/100
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/70 dark:bg-slate-900/70 text-[10px] font-bold text-slate-500">
                        {lastResult.provider}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {lastResult.feedback}
                  </p>

                  {/* Word-by-word Diff Badges (hiển thị khi chưa exact match) */}
                  {lastResult.verdict !== "exact" &&
                    lastResult.verdict !== "correct_alternative" &&
                    lastResult.wordDiff.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <div className="text-[11px] font-bold text-slate-500">
                          So khớp từng từ với câu mẫu (xanh: đúng · đỏ: sai/dư · gạch đứt: còn thiếu):
                        </div>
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
                      </div>
                    )}

                  {/* Suggested Sample / Natural Sentence + Audio */}
                  <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase text-slate-400">
                        {lastResult.isCorrect ? "Câu mẫu tham khảo" : "Gợi ý sửa chuẩn"}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {lastResult.isCorrect
                          ? lastResult.naturalAlternative || lastResult.sampleAnswer
                          : lastResult.correctedSuggestion || lastResult.sampleAnswer}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakText(
                          lastResult.isCorrect
                            ? lastResult.naturalAlternative || lastResult.sampleAnswer
                            : lastResult.correctedSuggestion || lastResult.sampleAnswer,
                        )
                      }
                      className="size-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                      title="Nghe phát âm chuẩn"
                    >
                      <Volume2 className="size-4" />
                    </button>
                  </div>

                  {lastResult.isCorrect && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextOrFinish}
                        className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <span>
                          {currentIdx + 1 < totalSentences
                            ? "Sang câu tiếp theo"
                            : "Xem tổng kết bài dịch"}
                        </span>
                        <ArrowRight className="size-4" />
                      </button>
                    </div>
                  )}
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
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col gap-5 animate-in fade-in duration-200">
            <div className="flex flex-col items-center text-center gap-2 py-2">
              <div className="size-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <Trophy className="size-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Chúc mừng bạn đã hoàn thành bài luyện dịch!
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Bạn đã dịch đạt <strong>{completedCount}/{totalSentences}</strong> câu trong chủ đề{" "}
                <strong>{lesson.topic}</strong>
                {xpAwardedThisSession > 0 && (
                  <span className="ml-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-extrabold">
                    <Sparkles className="size-3" /> +{xpAwardedThisSession} XP
                  </span>
                )}
              </p>
            </div>

            {/* Bilingual Review List */}
            <div className="flex flex-col gap-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Ôn lại toàn bộ câu song ngữ & Nghe phát âm
              </h3>
              {lesson.sentences.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 mr-1.5">
                        #{idx + 1}
                      </span>
                      {s.vi}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {passedAnswers[String(idx)] || s.enSample}
                    </div>
                    {passedAnswers[String(idx)] &&
                      passedAnswers[String(idx)].toLowerCase().trim() !==
                        s.enSample.toLowerCase().trim() && (
                        <div className="text-[11px] text-slate-500 italic">
                          Câu mẫu: {s.enSample}
                        </div>
                      )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(s.enSample)}
                    className="size-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                    title="Nghe phát âm chuẩn"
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
                className="h-10 px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="size-4" /> Luyện dịch lại từ đầu
              </button>
              <Link
                href="/translations"
                className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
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
