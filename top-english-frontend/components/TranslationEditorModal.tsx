/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Modal cho Giáo viên / Admin tạo mới hoặc chỉnh sửa bài luyện dịch theo chủ đề, tích hợp AI tự động tạo nháp
 */

"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Languages,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { fetchApi } from "../lib/api-client";
import {
  EnglishLevelCode,
  TranslationDraftResponse,
  TranslationFormulaItem,
  TranslationKeyVocabItem,
  TranslationLesson,
  TranslationMode,
} from "../lib/translation-types";

interface EditableSentence {
  vi: string;
  enSample: string;
  acceptedVariantsText: string;
  hintsText: string;
  grammarNote: string;
}

interface TranslationEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLesson: TranslationLesson | null;
  onSaved: (message: string) => void;
}

const LEVELS: EnglishLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PRESET_TOPICS = ["Office", "Daily Life", "Travel", "IT & Tech", "Interview", "IELTS"];

export function TranslationEditorModal({
  isOpen,
  onClose,
  initialLesson,
  onSaved,
}: TranslationEditorModalProps) {
  const [activeTab, setActiveTab] = useState<"info" | "prep" | "sentences">("info");
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("Office");
  const [level, setLevel] = useState<EnglishLevelCode>("A2");
  const [mode, setMode] = useState<TranslationMode>("sentences");
  const [status, setStatus] = useState<"draft" | "published">("published");
  const [description, setDescription] = useState("");

  const [formulas, setFormulas] = useState<TranslationFormulaItem[]>([]);
  const [keyVocabs, setKeyVocabs] = useState<TranslationKeyVocabItem[]>([]);
  const [sentences, setSentences] = useState<EditableSentence[]>([]);

  // AI Draft state
  const [aiContext, setAiContext] = useState("");
  const [aiCount, setAiCount] = useState(10);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAppending, setAiAppending] = useState(false);

  // Trạng thái thu gọn / mở rộng từng thẻ câu khi bài dài 15-30 câu
  const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiInfoMsg, setAiInfoMsg] = useState<string | null>(null);
  const [aiIsFallback, setAiIsFallback] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab("info");
    setErrorMsg(null);
    setAiInfoMsg(null);
    setAiIsFallback(false);
    setCollapsedMap({});

    if (initialLesson) {
      setTitle(initialLesson.title || "");
      setTopic(initialLesson.topic || "Office");
      setLevel(initialLesson.level || "A2");
      setMode(initialLesson.mode || "sentences");
      setStatus(initialLesson.status || "published");
      setDescription(initialLesson.description || "");
      setFormulas(initialLesson.formulas || []);
      setKeyVocabs(initialLesson.keyVocabs || []);
      setSentences(
        (initialLesson.sentences || []).map((s) => ({
          vi: s.vi,
          enSample: s.enSample,
          acceptedVariantsText: (s.acceptedVariants || []).join("\n"),
          hintsText: (s.hints || []).join(", "),
          grammarNote: s.grammarNote || "",
        })),
      );
    } else {
      setTitle("");
      setTopic("Office");
      setLevel("A2");
      setMode("sentences");
      setStatus("published");
      setDescription("");
      setFormulas([
        {
          pattern: "Could you please + V(bare) + ...?",
          meaning: "Bạn có thể vui lòng ... được không?",
          example: "Could you please send me the report?",
          note: "Dùng trong môi trường công sở lịch sự",
        },
      ]);
      setKeyVocabs([{ word: "deadline", phonetic: "/ˈded.laɪn/", meaning: "hạn chót" }]);
      setSentences([
        {
          vi: "",
          enSample: "",
          acceptedVariantsText: "",
          hintsText: "",
          grammarNote: "",
        },
      ]);
    }
  }, [isOpen, initialLesson]);

  if (!isOpen) return null;

  const handleAiGenerateDraft = async () => {
    if (!topic.trim()) {
      setErrorMsg("Vui lòng nhập tên chủ đề trước khi dùng AI tạo nháp.");
      return;
    }
    try {
      setAiLoading(true);
      setErrorMsg(null);
      setAiInfoMsg(null);
      const res = await fetchApi<TranslationDraftResponse>("/translations/ai-generate-draft", {
        method: "POST",
        body: JSON.stringify({
          topic: topic.trim(),
          context: aiContext.trim() || undefined,
          level,
          mode,
          sentenceCount: aiCount,
        }),
      });

      if (res.success && res.data) {
        const d = res.data;
        setTitle(d.title);
        setDescription(d.description);
        setFormulas(d.formulas || []);
        setKeyVocabs(d.keyVocabs || []);
        const generatedSentences = (d.sentences || []).map((s) => ({
          vi: s.vi,
          enSample: s.enSample,
          acceptedVariantsText: (s.acceptedVariants || []).join("\n"),
          hintsText: (s.hints || []).join(", "),
          grammarNote: s.grammarNote || "",
        }));
        setSentences(generatedSentences);
        // Nếu sinh > 8 câu, giữ mở 3 câu đầu và thu gọn các câu sau để dễ quan sát
        if (generatedSentences.length > 8) {
          const initialCollapsed: Record<number, boolean> = {};
          generatedSentences.forEach((_, idx) => {
            if (idx >= 3) initialCollapsed[idx] = true;
          });
          setCollapsedMap(initialCollapsed);
        } else {
          setCollapsedMap({});
        }
        const isOfflineFallback = d.provider.toLowerCase().includes("offline");
        setAiIsFallback(isOfflineFallback);
        setAiInfoMsg(
          isOfflineFallback
            ? `⚠️ Google Gemini đang quá tải tạm thời (503) nên hệ thống tạm trả về ${generatedSentences.length} câu mẫu Offline. Bạn hãy bấm "Tạo nháp bằng AI" lại sau vài giây để nhận nội dung chuẩn theo chủ đề "${topic.trim()}".`
            : `✨ ${d.provider} đã tạo xong ${d.formulas.length} công thức, ${d.keyVocabs.length} từ khóa và ${generatedSentences.length} câu dịch theo chủ đề "${topic.trim()}"!`,
        );
        // Tự động chuyển sang tab Danh sách câu để giáo viên xem kết quả ngay
        setActiveTab("sentences");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể tạo nháp bằng AI.");
    } finally {
      setAiLoading(false);
    }
  };

  /**
   * AI tạo thêm câu nối tiếp vào cuối danh sách mà không ghi đè các câu giáo viên đã soạn
   */
  const handleAiAppendSentences = async (extraCount: number) => {
    if (!topic.trim()) {
      setErrorMsg("Vui lòng nhập tên chủ đề trước khi dùng AI tạo thêm câu.");
      return;
    }
    try {
      setAiAppending(true);
      setErrorMsg(null);
      const existingVi = sentences.map((s) => s.vi.trim()).filter(Boolean);
      const res = await fetchApi<TranslationDraftResponse>("/translations/ai-generate-draft", {
        method: "POST",
        body: JSON.stringify({
          topic: topic.trim(),
          context: aiContext.trim() || undefined,
          level,
          mode,
          sentenceCount: extraCount,
          existingSentences: existingVi,
        }),
      });

      if (res.success && res.data && res.data.sentences.length > 0) {
        const added = res.data.sentences.map((s) => ({
          vi: s.vi,
          enSample: s.enSample,
          acceptedVariantsText: (s.acceptedVariants || []).join("\n"),
          hintsText: (s.hints || []).join(", "),
          grammarNote: s.grammarNote || "",
        }));
        setSentences((prev) => {
          // Bỏ dòng trống mặc định ban đầu nếu chưa nhập gì
          const base = prev.filter((item) => item.vi.trim() || item.enSample.trim());
          return [...base, ...added];
        });
        const isOfflineFallback = res.data.provider.toLowerCase().includes("offline");
        setAiIsFallback(isOfflineFallback);
        setAiInfoMsg(
          isOfflineFallback
            ? `⚠️ Google Gemini đang quá tải tạm thời — đã nối thêm ${added.length} câu mẫu Offline. Bạn có thể thử bấm lại sau vài giây.`
            : `✨ ${res.data.provider} đã nối thêm ${added.length} câu dịch mới theo chủ đề "${topic.trim()}" (không trùng câu cũ)!`,
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể tạo thêm câu bằng AI.");
    } finally {
      setAiAppending(false);
    }
  };

  const toggleSentenceCollapse = (idx: number) => {
    setCollapsedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const setAllCollapsed = (collapsed: boolean) => {
    const next: Record<number, boolean> = {};
    if (collapsed) {
      sentences.forEach((_, idx) => {
        next[idx] = true;
      });
    }
    setCollapsedMap(next);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim() || !topic.trim()) {
      setErrorMsg("Vui lòng nhập đầy đủ Tiêu đề và Chủ đề.");
      setActiveTab("info");
      return;
    }

    const cleanedSentences = sentences
      .filter((s) => s.vi.trim() && s.enSample.trim())
      .map((s) => ({
        vi: s.vi.trim(),
        enSample: s.enSample.trim(),
        acceptedVariants: s.acceptedVariantsText
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter(Boolean),
        hints: s.hintsText
          .split(/[,;|]/)
          .map((x) => x.trim())
          .filter(Boolean),
        grammarNote: s.grammarNote.trim(),
      }));

    if (cleanedSentences.length === 0) {
      setErrorMsg("Vui lòng nhập ít nhất 1 cặp câu Tiếng Việt – Tiếng Anh.");
      setActiveTab("sentences");
      return;
    }

    const cleanedFormulas = formulas
      .filter((f) => f.pattern.trim() && f.meaning.trim())
      .map((f) => ({
        pattern: f.pattern.trim(),
        meaning: f.meaning.trim(),
        example: f.example.trim() || f.pattern.trim(),
        note: (f.note || "").trim(),
      }));

    const cleanedVocabs = keyVocabs
      .filter((v) => v.word.trim() && v.meaning.trim())
      .map((v) => ({
        word: v.word.trim(),
        phonetic: (v.phonetic || "").trim(),
        meaning: v.meaning.trim(),
      }));

    const payload = {
      title: title.trim(),
      topic: topic.trim(),
      level,
      mode,
      status,
      description: description.trim(),
      formulas: cleanedFormulas,
      keyVocabs: cleanedVocabs,
      sentences: cleanedSentences,
    };

    try {
      setSaving(true);
      if (initialLesson) {
        await fetchApi(`/translations/${initialLesson._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onSaved(`Đã cập nhật bài luyện dịch "${payload.title}"!`);
      } else {
        await fetchApi("/translations", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onSaved(`Đã tạo mới bài luyện dịch "${payload.title}"!`);
      }
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lưu bài luyện dịch thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-sm">
              <Languages className="size-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                {initialLesson ? "Chỉnh sửa Bài Luyện Dịch" : "Tạo Bài Luyện Dịch Theo Chủ Đề"}
              </h3>
              <p className="text-xs text-slate-500">
                Thiết kế công thức chuẩn bị, từ khóa gợi ý và danh sách câu / đoạn văn dịch
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* AI Quick Draft Bar */}
        <div className="px-5 py-3 bg-gradient-to-r from-purple-50 via-indigo-50 to-teal-50 dark:from-purple-950/40 dark:via-indigo-950/30 dark:to-teal-950/30 border-b border-purple-200/70 dark:border-purple-900/50 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-purple-700 dark:text-purple-300 shrink-0">
              <Sparkles className="size-4" />
              <span>AI Tạo nháp:</span>
            </div>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Chủ đề (VD: Office, Travel...)"
              className="sm:w-36 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-xs font-bold text-slate-900 dark:text-white"
              title="Chủ đề chính để AI biên soạn bài dịch"
            />
            <input
              type="text"
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
              placeholder="Ngữ cảnh chi tiết (VD: Xin nghỉ phép, đặt phòng khách sạn...)"
              className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-xs text-slate-800 dark:text-slate-100"
            />
            <select
              value={aiCount}
              onChange={(e) => setAiCount(Number(e.target.value))}
              className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              {[4, 5, 6, 8, 10, 15, 20, 25, 30].map((n) => (
                <option key={n} value={n}>
                  {n} câu
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAiGenerateDraft}
              disabled={aiLoading}
              className="h-9 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Đang tạo nháp...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" />
                  <span>Tạo nháp bằng AI</span>
                </>
              )}
            </button>
          </div>
          {aiInfoMsg && (
            <p
              className={`mt-2 text-[11px] font-semibold ${
                aiIsFallback
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {aiInfoMsg}
            </p>
          )}
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`pb-2.5 px-3 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "info"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <FileText className="size-3.5" /> 1. Thông tin & Chủ đề
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("prep")}
            className={`pb-2.5 px-3 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "prep"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <BookOpen className="size-3.5" /> 2. Công thức & Từ khóa ({formulas.length + keyVocabs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sentences")}
            className={`pb-2.5 px-3 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "sentences"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Languages className="size-3.5" /> 3. Danh sách câu dịch ({sentences.length})
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {activeTab === "info" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tiêu đề bài luyện dịch *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Office – Giao tiếp & Xin nghỉ phép"
                  className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Chủ đề (Topic) *
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Office, Daily Life, Travel..."
                  className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {PRESET_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        topic === t
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Trình độ CEFR
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as EnglishLevelCode)}
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Trạng thái
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "draft" | "published")}
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="published">Đã xuất bản</option>
                    <option value="draft">Bản nháp</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Chế độ luyện dịch
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMode("sentences")}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      mode === "sentences"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/30"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Từng câu theo chủ đề
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Các câu giao tiếp độc lập theo chủ đề, độ khó tăng dần.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("paragraph")}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      mode === "paragraph"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/30"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Đoạn văn liền mạch (tách từng câu)
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Hiển thị nguyên đoạn ngữ cảnh và dịch nối tiếp câu 1 → câu cuối.
                    </div>
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mô tả ngắn
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Giới thiệu mục tiêu bài dịch để học viên nắm rõ trước khi bắt đầu..."
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>
            </div>
          )}

          {activeTab === "prep" && (
            <div className="flex flex-col gap-6">
              {/* Formulas */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    Công thức / Mẫu câu học trước khi dịch
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setFormulas((prev) => [
                        ...prev,
                        { pattern: "", meaning: "", example: "", note: "" },
                      ])
                    }
                    className="h-8 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" /> Thêm công thức
                  </button>
                </div>

                {formulas.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Chưa có công thức gợi ý nào. Bấm &quot;Thêm công thức&quot; hoặc dùng AI Tạo nháp.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {formulas.map((f, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2.5 relative"
                      >
                        <button
                          type="button"
                          onClick={() => setFormulas((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-2.5 right-2.5 size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                          title="Xóa công thức"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                        <input
                          type="text"
                          value={f.pattern}
                          onChange={(e) =>
                            setFormulas((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, pattern: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Công thức (VD: Could you please + V...?)"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white pr-8"
                        />
                        <input
                          type="text"
                          value={f.meaning}
                          onChange={(e) =>
                            setFormulas((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, meaning: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Nghĩa tiếng Việt"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white mr-7"
                        />
                        <input
                          type="text"
                          value={f.example}
                          onChange={(e) =>
                            setFormulas((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, example: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Câu ví dụ tiếng Anh"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={f.note || ""}
                          onChange={(e) =>
                            setFormulas((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, note: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Lưu ý sử dụng (tùy chọn)"
                          className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Key Vocabs */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                    Từ vựng chìa khóa chủ đề
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setKeyVocabs((prev) => [...prev, { word: "", phonetic: "", meaning: "" }])
                    }
                    className="h-8 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" /> Thêm từ khóa
                  </button>
                </div>

                {keyVocabs.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Chưa có từ vựng chìa khóa nào.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {keyVocabs.map((v, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                      >
                        <input
                          type="text"
                          value={v.word}
                          onChange={(e) =>
                            setKeyVocabs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, word: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Từ / cụm tiếng Anh"
                          className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={v.phonetic || ""}
                          onChange={(e) =>
                            setKeyVocabs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, phonetic: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Phiên âm (/.../)"
                          className="sm:col-span-3 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                        />
                        <input
                          type="text"
                          value={v.meaning}
                          onChange={(e) =>
                            setKeyVocabs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, meaning: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Nghĩa tiếng Việt"
                          className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setKeyVocabs((prev) => prev.filter((_, i) => i !== idx))}
                          className="sm:col-span-1 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                          title="Xóa từ"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "sentences" && (
            <div className="flex flex-col gap-3">
              {/* Thanh công cụ Tab 3: Thu gọn/Mở rộng + AI tạo nối tiếp + Thêm câu thủ công */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    Tổng: {sentences.length} câu
                  </span>
                  {sentences.length > 2 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setAllCollapsed(true)}
                        className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 cursor-pointer"
                      >
                        Thu gọn tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllCollapsed(false)}
                        className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 cursor-pointer"
                      >
                        Mở rộng tất cả
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={aiAppending || aiLoading}
                    onClick={() => handleAiAppendSentences(5)}
                    className="h-8 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 dark:hover:bg-purple-950/80 disabled:opacity-50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    title="AI sinh thêm 5 câu mới nối tiếp vào cuối (không ghi đè câu cũ)"
                  >
                    {aiAppending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    <span>+5 câu AI</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiAppending || aiLoading}
                    onClick={() => handleAiAppendSentences(10)}
                    className="h-8 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    title="AI sinh thêm 10 câu mới nối tiếp vào cuối (không ghi đè câu cũ)"
                  >
                    {aiAppending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="size-3.5" />
                    )}
                    <span>+10 câu AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = sentences.length;
                      setSentences((prev) => [
                        ...prev,
                        {
                          vi: "",
                          enSample: "",
                          acceptedVariantsText: "",
                          hintsText: "",
                          grammarNote: "",
                        },
                      ]);
                      setCollapsedMap((prev) => ({ ...prev, [nextIdx]: false }));
                    }}
                    className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="size-3.5" /> Thêm câu
                  </button>
                </div>
              </div>

              {sentences.map((s, idx) => {
                const isCollapsed = Boolean(collapsedMap[idx]);
                return (
                  <div
                    key={idx}
                    className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col gap-3"
                  >
                    {/* Header thẻ câu: hỗ trợ bấm thu gọn / mở rộng nhanh */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSentenceCollapse(idx)}
                        className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer group"
                      >
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">
                          Câu #{idx + 1}
                        </span>
                        {isCollapsed ? (
                          <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            <strong className="text-slate-800 dark:text-slate-100">
                              {s.vi || "(Chưa nhập tiếng Việt)"}
                            </strong>
                            <span className="mx-1.5 text-emerald-600">→</span>
                            <span>{s.enSample || "(Chưa nhập tiếng Anh)"}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400 group-hover:text-emerald-600 transition">
                            Nhấn để thu gọn
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleSentenceCollapse(idx)}
                          className="size-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 flex items-center justify-center cursor-pointer"
                          title={isCollapsed ? "Mở rộng để chỉnh sửa" : "Thu gọn"}
                        >
                          {isCollapsed ? (
                            <ChevronDown className="size-3.5" />
                          ) : (
                            <ChevronUp className="size-3.5" />
                          )}
                        </button>
                        {sentences.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSentences((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-xs text-rose-500 hover:text-rose-600 inline-flex items-center gap-1 font-bold cursor-pointer"
                          >
                            <Trash2 className="size-3.5" /> Xóa
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Bố cục 2 cột đối xứng: Trái (Đề Việt + Gợi ý) | Phải (Đáp án Anh + Cách dịch tương đương) */}
                    {!isCollapsed && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {/* CỘT TRÁI: Đề tiếng Việt & Gợi ý học tập */}
                        <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                              Câu tiếng Việt *
                            </label>
                            <textarea
                              rows={2}
                              value={s.vi}
                              onChange={(e) =>
                                setSentences((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, vi: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Nhập câu tiếng Việt cần dịch..."
                              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white resize-none"
                            />
                          </div>

                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              Gợi ý từ khóa (Nấc 1 – ngăn cách dấu phẩy)
                            </label>
                            <input
                              type="text"
                              value={s.hintsText}
                              onChange={(e) =>
                                setSentences((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, hintsText: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="VD: báo cáo = report, hạn chót = deadline"
                              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                            />
                          </div>

                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              Ghi chú công thức / ngữ pháp
                            </label>
                            <input
                              type="text"
                              value={s.grammarNote}
                              onChange={(e) =>
                                setSentences((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, grammarNote: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="VD: Dùng Could you please + V(bare)?"
                              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        {/* CỘT PHẢI: Toàn bộ Đáp án tiếng Anh & Các cách dịch tương đương */}
                        <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                              Đáp án tiếng Anh mẫu *
                            </label>
                            <textarea
                              rows={2}
                              value={s.enSample}
                              onChange={(e) =>
                                setSentences((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, enSample: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Nhập câu tiếng Anh chuẩn..."
                              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold text-slate-900 dark:text-white resize-none"
                            />
                          </div>

                          <div className="flex flex-col gap-1 flex-1">
                            <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300/90">
                              Các cách dịch tương đương khác (mỗi dòng 1 câu)
                            </label>
                            <textarea
                              rows={4}
                              value={s.acceptedVariantsText}
                              onChange={(e) =>
                                setSentences((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, acceptedVariantsText: e.target.value }
                                      : item,
                                  ),
                                )
                              }
                              placeholder="Mỗi dòng nhập 1 câu tiếng Anh đồng nghĩa được chấp nhận ngay lập tức..."
                              className="flex-1 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 text-xs text-slate-900 dark:text-white resize-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800 mt-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Save className="size-3.5" />
              <span>{saving ? "Đang lưu..." : initialLesson ? "Lưu thay đổi" : "Tạo bài dịch"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
