/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Trang danh sách bài Luyện dịch câu / đoạn văn theo chủ đề (Office, Daily Life...) dành cho Học viên & Giáo viên
 */

"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlignLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  ListChecks,
  PenLine,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import AppLayout from "../../components/AppLayout";
import PageHeaderBanner from "../../components/PageHeaderBanner";
import { TranslationEditorModal } from "../../components/TranslationEditorModal";
import { AssignTranslationModal } from "../../components/AssignTranslationModal";
import { useAuth } from "../../context/auth-context";
import { fetchApi } from "../../lib/api-client";
import {
  EnglishLevelCode,
  TranslationLesson,
  TranslationMode,
} from "../../lib/translation-types";

interface TopicSummary {
  topic: string;
  count: number;
}

interface UserTranslationStats {
  completedCount: number;
  totalLessons: number;
  completionPercentage: number;
}

const LEVELS: EnglishLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const LEVEL_COLORS: Record<string, string> = {
  A1: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  A2: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  B1: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  B2: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  C1: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800",
  C2: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800",
};

export default function TranslationsListPage() {
  const { user, isAuthenticated, showToast } = useAuth();
  const isStaff = user?.role === "teacher" || user?.role === "admin";

  const [lessons, setLessons] = useState<TranslationLesson[]>([]);
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [progress, setProgress] = useState<UserTranslationStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [selectedLevel, setSelectedLevel] = useState<string>("");
  const [selectedMode, setSelectedMode] = useState<string>("");
  const [search, setSearch] = useState("");

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<TranslationLesson | null>(null);
  const [assignLesson, setAssignLesson] = useState<TranslationLesson | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedTopic) params.set("topic", selectedTopic);
      if (selectedLevel) params.set("level", selectedLevel);
      if (selectedMode) params.set("mode", selectedMode);
      if (search.trim()) params.set("search", search.trim());

      const qs = params.toString() ? `?${params.toString()}` : "";
      const [lessonsRes, topicsRes] = await Promise.all([
        fetchApi<TranslationLesson[]>(`/translations${qs}`),
        fetchApi<TopicSummary[]>("/translations/topics"),
      ]);

      setLessons(Array.isArray(lessonsRes.data) ? lessonsRes.data : []);
      setTopics(Array.isArray(topicsRes.data) ? topicsRes.data : []);

      if (isAuthenticated) {
        try {
          const progRes = await fetchApi<UserTranslationStats>("/translations/progress");
          setProgress(progRes.data || null);
        } catch {
          setProgress(null);
        }
      } else {
        setProgress(null);
      }
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Lỗi tải dữ liệu",
        message: err instanceof Error ? err.message : "Không thể tải danh sách bài luyện dịch.",
      });
    } finally {
      setLoading(false);
    }
  }, [selectedTopic, selectedLevel, selectedMode, search, isAuthenticated, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleToggleStatus = async (lesson: TranslationLesson) => {
    const nextStatus = lesson.status === "draft" ? "published" : "draft";
    try {
      await fetchApi(`/translations/${lesson._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast({
        type: "success",
        title: nextStatus === "published" ? "Đã xuất bản" : "Đã chuyển về nháp",
        message: `Bài "${lesson.title}" hiện ở trạng thái ${
          nextStatus === "published" ? "Đã xuất bản" : "Bản nháp"
        }.`,
      });
      loadData();
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Thất bại",
        message: err instanceof Error ? err.message : "Không thể đổi trạng thái bài dịch.",
      });
    }
  };

  const handleDuplicate = async (lesson: TranslationLesson) => {
    try {
      await fetchApi(`/translations/${lesson._id}/duplicate`, { method: "POST" });
      showToast({
        type: "success",
        title: "Đã nhân bản",
        message: `Đã tạo bản nháp sao chép từ "${lesson.title}".`,
      });
      loadData();
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Nhân bản thất bại",
        message: err instanceof Error ? err.message : "Không thể nhân bản bài dịch.",
      });
    }
  };

  const handleDelete = async (lesson: TranslationLesson) => {
    if (!window.confirm(`Bạn có chắc muốn xóa bài luyện dịch "${lesson.title}"?`)) return;
    try {
      await fetchApi(`/translations/${lesson._id}`, { method: "DELETE" });
      showToast({
        type: "success",
        title: "Đã xóa",
        message: `Đã xóa bài luyện dịch "${lesson.title}".`,
      });
      loadData();
    } catch (err: unknown) {
      showToast({
        type: "error",
        title: "Xóa thất bại",
        message: err instanceof Error ? err.message : "Không thể xóa bài dịch.",
      });
    }
  };

  const totalSentencesCount = lessons.reduce((acc, l) => acc + (l.sentences?.length || 0), 0);

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {/* Banner Header */}
        <PageHeaderBanner
          pageKey="translations"
          badgeIcon={<Languages className="size-3.5" />}
          badgeText="Luyện Viết & Dịch Câu Chủ Động"
          title="Luyện Dịch Câu Theo Chủ Đề"
          description="Ôn trước công thức và từ khóa trọng tâm, sau đó dịch câu hoặc đoạn văn Việt → Anh với gợi ý 3 nấc và AI chấm ngữ nghĩa thông minh."
          stats={[
            {
              icon: <BookOpen className="size-3.5" />,
              label: "Bài dịch",
              value: lessons.length,
            },
            {
              icon: <ListChecks className="size-3.5" />,
              label: "Tổng câu",
              value: totalSentencesCount,
            },
            ...(progress
              ? [
                  {
                    icon: <CheckCircle2 className="size-3.5" />,
                    label: "Hoàn thành",
                    value: `${progress.completedCount}/${progress.totalLessons}`,
                  },
                ]
              : []),
          ]}
          actions={
            isStaff ? (
              <button
                type="button"
                onClick={() => {
                  setEditingLesson(null);
                  setEditorOpen(true);
                }}
                className="h-10 px-4 rounded-full bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md transition cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Tạo bài dịch mới</span>
              </button>
            ) : undefined
          }
        />

        {/* Student Progress Bar */}
        {isAuthenticated && progress && progress.totalLessons > 0 && (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Sparkles className="size-5" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Tiến độ Luyện dịch cá nhân
                </div>
                <div className="text-[11px] text-slate-500">
                  Đã hoàn thành {progress.completedCount}/{progress.totalLessons} bài dịch (thưởng +20–30 XP mỗi bài)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:w-64">
              <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                  style={{ width: `${progress.completionPercentage}%` }}
                />
              </div>
              <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 w-10 text-right">
                {progress.completionPercentage}%
              </span>
            </div>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-3.5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm bài dịch theo tên hoặc chủ đề (VD: Office, Email, Daily Life...)"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="">Tất cả trình độ</option>
                {LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    Trình độ {lv}
                  </option>
                ))}
              </select>

              <select
                value={selectedMode}
                onChange={(e) => setSelectedMode(e.target.value as TranslationMode | "")}
                className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="">Tất cả chế độ</option>
                <option value="sentences">Từng câu rời</option>
                <option value="paragraph">Đoạn văn liền mạch</option>
              </select>
            </div>
          </div>

          {/* Topic Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTopic("")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                selectedTopic === ""
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
              }`}
            >
              Tất cả chủ đề
            </button>
            {topics.map((t) => (
              <button
                key={t.topic}
                type="button"
                onClick={() => setSelectedTopic(t.topic === selectedTopic ? "" : t.topic)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  selectedTopic === t.topic
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                }`}
              >
                <span>{t.topic}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    selectedTopic === t.topic
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Lessons Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-60 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-5"
              />
            ))}
          </div>
        ) : lessons.length === 0 ? (
          <div className="p-12 rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center flex flex-col items-center gap-3">
            <Languages className="size-10 text-slate-300 dark:text-slate-700" />
            <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
              Chưa có bài luyện dịch nào khớp bộ lọc
            </div>
            <p className="text-xs text-slate-500 max-w-md">
              Thử bỏ bộ lọc tìm kiếm hoặc nếu bạn là Giáo viên, hãy bấm nút &quot;Tạo bài dịch mới&quot; để biên soạn bài dịch theo chủ đề cùng trợ lý AI.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {lessons.map((lesson) => {
              const total = lesson.sentences?.length || 0;
              const done = lesson.completedSentenceIndices?.length || 0;
              const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

              return (
                <div
                  key={lesson._id}
                  className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 shadow-xs hover:shadow-lg transition-all p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    {/* Top badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {lesson.topic}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            LEVEL_COLORS[lesson.level] || LEVEL_COLORS.A2
                          }`}
                        >
                          {lesson.level}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                          {lesson.mode === "paragraph" ? (
                            <>
                              <AlignLeft className="size-3" /> Đoạn văn
                            </>
                          ) : (
                            <>
                              <ListChecks className="size-3" /> Từng câu
                            </>
                          )}
                        </span>
                      </div>

                      {lesson.status === "draft" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                          Nháp
                        </span>
                      )}
                      {lesson.isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="size-4" /> Xong
                        </span>
                      )}
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition line-clamp-2">
                        {lesson.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {lesson.description ||
                          `Luyện dịch ${total} câu chủ đề ${lesson.topic} kèm công thức và từ khóa gợi ý.`}
                      </p>
                    </div>

                    {/* Metadata gọn tinh tế bằng SVG icon */}
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <PenLine className="size-3.5 text-emerald-500" />
                        {total} câu
                      </span>
                      {(lesson.formulas?.length || 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="size-3.5 text-teal-500" />
                          {lesson.formulas.length} công thức
                        </span>
                      )}
                      {(lesson.keyVocabs?.length || 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <KeyRound className="size-3.5 text-blue-500" />
                          {lesson.keyVocabs.length} từ khóa
                        </span>
                      )}
                    </div>

                    {/* Per-lesson student progress */}
                    {isAuthenticated && done > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {done}/{total}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                    <Link
                      href={`/translations/${lesson.slug || lesson._id}`}
                      className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
                    >
                      <span>{done > 0 && !lesson.isCompleted ? "Tiếp tục luyện dịch" : "Bắt đầu luyện dịch"}</span>
                      <ArrowRight className="size-3.5" />
                    </Link>

                    {isStaff && (
                      <div className="flex items-center justify-between gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLesson(lesson);
                            setEditorOpen(true);
                          }}
                          className="flex-1 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          aria-label={`Chỉnh sửa bài ${lesson.title}`}
                        >
                          <Edit3 className="size-3.5" /> Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssignLesson(lesson)}
                          className="flex-1 h-9 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          aria-label={`Giao bài ${lesson.title} cho lớp học`}
                        >
                          <Send className="size-3.5" /> Giao lớp
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(lesson)}
                          className="size-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
                          title={lesson.status === "draft" ? "Xuất bản" : "Chuyển về nháp"}
                          aria-label={lesson.status === "draft" ? "Xuất bản bài dịch" : "Chuyển bài dịch về nháp"}
                        >
                          {lesson.status === "draft" ? (
                            <Eye className="size-4" />
                          ) : (
                            <EyeOff className="size-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(lesson)}
                          className="size-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
                          title="Nhân bản"
                          aria-label={`Nhân bản bài ${lesson.title}`}
                        >
                          <Copy className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(lesson)}
                          className="size-9 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center cursor-pointer transition-colors"
                          title="Xóa bài"
                          aria-label={`Xóa bài ${lesson.title}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Teacher Modals */}
      <TranslationEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        initialLesson={editingLesson}
        onSaved={(msg) => {
          showToast({ type: "success", title: "Thành công", message: msg });
          loadData();
        }}
      />

      <AssignTranslationModal
        isOpen={Boolean(assignLesson)}
        onClose={() => setAssignLesson(null)}
        lesson={assignLesson}
        onAssigned={(msg) => {
          showToast({ type: "success", title: "Đã giao bài", message: msg });
        }}
      />
    </AppLayout>
  );
}
