/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Mongoose Schema lưu tiến độ luyện dịch câu của từng học viên (UserTranslationProgress)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { User } from '../../users/schemas/user.schema';
import { TranslationLesson } from './translation-lesson.schema';

export type UserTranslationProgressDocument = UserTranslationProgress & Document;

@Schema({ timestamps: true, collection: 'user_translation_progress' })
export class UserTranslationProgress {
  @Prop({ type: Types.ObjectId, ref: User.name, required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: TranslationLesson.name, required: true, index: true })
  lessonId: Types.ObjectId;

  // Danh sách chỉ số (index) các câu đã dịch đạt yêu cầu
  @Prop({ type: [Number], default: [] })
  completedSentenceIndices: number[];

  // Lưu bản dịch đạt gần nhất của từng câu (key là index dạng chuỗi)
  @Prop({ type: Object, default: {} })
  passedAnswers: Record<string, string>;

  // Điểm số cao nhất (0 - 100)
  @Prop({ type: Number, default: null })
  bestScore: number | null;

  // Điểm số lượt gần nhất (0 - 100)
  @Prop({ type: Number, default: null })
  lastScore: number | null;

  // Tổng số lần kiểm tra câu
  @Prop({ type: Number, default: 0 })
  attempts: number;

  // Tổng số lần dùng gợi ý trong bài này
  @Prop({ type: Number, default: 0 })
  hintsUsedTotal: number;

  // Trạng thái đã hoàn thành trọn vẹn bài dịch hay chưa
  @Prop({ type: Boolean, default: false })
  isCompleted: boolean;

  // Đã cộng điểm XP hoàn thành lần đầu hay chưa (tránh farm XP)
  @Prop({ type: Boolean, default: false })
  xpRewarded: boolean;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;
}

export const UserTranslationProgressSchema =
  SchemaFactory.createForClass(UserTranslationProgress);

UserTranslationProgressSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
