/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Mongoose Schema định nghĩa bài luyện dịch câu / đoạn văn theo chủ đề (TranslationLesson)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { EnglishLevel } from '../../topics/enums/english-level.enum';
import { User } from '../../users/schemas/user.schema';

export type TranslationLessonDocument = TranslationLesson & Document;

export type TranslationMode = 'sentences' | 'paragraph';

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

@Schema({ timestamps: true, collection: 'translation_lessons' })
export class TranslationLesson {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  slug: string;

  // Chủ đề bài dịch (ví dụ: Office, Daily Life, Travel, IT & Tech, IELTS...)
  @Prop({ required: true, trim: true, index: true })
  topic: string;

  @Prop({ type: String, enum: EnglishLevel, default: EnglishLevel.A2, index: true })
  level: EnglishLevel;

  // Chế độ luyện tập: từng câu rời (sentences) hoặc đoạn văn tách từng câu (paragraph)
  @Prop({ type: String, enum: ['sentences', 'paragraph'], default: 'sentences' })
  mode: TranslationMode;

  @Prop({ type: String, enum: ['draft', 'published'], default: 'published', index: true })
  status: 'draft' | 'published';

  @Prop({ default: '', trim: true })
  description: string;

  // Các công thức / mẫu câu gợi ý học trước khi dịch
  @Prop({
    type: [
      {
        pattern: { type: String, required: true },
        meaning: { type: String, required: true },
        example: { type: String, required: true },
        note: { type: String, default: '' },
      },
    ],
    default: [],
  })
  formulas: TranslationFormulaItem[];

  // Từ vựng chìa khóa theo chủ đề học trước khi dịch
  @Prop({
    type: [
      {
        word: { type: String, required: true },
        phonetic: { type: String, default: '' },
        meaning: { type: String, required: true },
      },
    ],
    default: [],
  })
  keyVocabs: TranslationKeyVocabItem[];

  // Danh sách các câu cần dịch (nếu mode = paragraph sẽ nối liền nhau theo ngữ cảnh đoạn văn)
  @Prop({
    type: [
      {
        vi: { type: String, required: true },
        enSample: { type: String, required: true },
        acceptedVariants: { type: [String], default: [] },
        hints: { type: [String], default: [] },
        grammarNote: { type: String, default: '' },
      },
    ],
    default: [],
  })
  sentences: TranslationSentenceItem[];

  @Prop({ default: 0 })
  order: number;

  @Prop({ type: Types.ObjectId, ref: User.name })
  createdBy?: Types.ObjectId;
}

export const TranslationLessonSchema = SchemaFactory.createForClass(TranslationLesson);
