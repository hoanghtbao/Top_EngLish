/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Module Luyện dịch câu / đoạn văn theo chủ đề tích hợp AI chấm ngữ nghĩa và Giao bài lớp học
 */

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TranslationLesson,
  TranslationLessonSchema,
} from './schemas/translation-lesson.schema';
import {
  UserTranslationProgress,
  UserTranslationProgressSchema,
} from './schemas/user-translation-progress.schema';
import { TranslationsService } from './translations.service';
import { TranslationsController } from './translations.controller';
import { User, UserSchema } from '../users/schemas/user.schema';
import { ClassroomsModule } from '../classrooms/classrooms.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TranslationLesson.name, schema: TranslationLessonSchema },
      { name: UserTranslationProgress.name, schema: UserTranslationProgressSchema },
      { name: User.name, schema: UserSchema },
    ]),
    ClassroomsModule,
    AiModule,
  ],
  controllers: [TranslationsController],
  providers: [TranslationsService],
  exports: [TranslationsService, MongooseModule],
})
export class TranslationsModule {}
