/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description DTO xác thực cập nhật bài luyện dịch câu
 */

import { PartialType } from '@nestjs/swagger';
import { CreateTranslationLessonDto } from './create-translation-lesson.dto';

export class UpdateTranslationLessonDto extends PartialType(CreateTranslationLessonDto) {}
