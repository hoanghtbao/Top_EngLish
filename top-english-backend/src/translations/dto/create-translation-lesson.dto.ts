/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description DTO xác thực dữ liệu tạo mới bài luyện dịch câu theo chủ đề
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { EnglishLevel } from '../../topics/enums/english-level.enum';

export class TranslationFormulaDto {
  @ApiProperty({ example: 'Could you please + V(bare)...?' })
  @IsString()
  @IsNotEmpty({ message: 'Mẫu công thức không được để trống' })
  pattern: string;

  @ApiProperty({ example: 'Bạn có thể vui lòng ... được không?' })
  @IsString()
  @IsNotEmpty({ message: 'Nghĩa công thức không được để trống' })
  meaning: string;

  @ApiProperty({ example: 'Could you please send me the report before 5 PM?' })
  @IsString()
  @IsNotEmpty({ message: 'Ví dụ minh họa không được để trống' })
  example: string;

  @ApiPropertyOptional({ example: 'Dùng trong giao tiếp công sở lịch sự' })
  @IsOptional()
  @IsString()
  note?: string;
}

export class TranslationKeyVocabDto {
  @ApiProperty({ example: 'take a day off' })
  @IsString()
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  word: string;

  @ApiPropertyOptional({ example: '/teɪk ə deɪ ɒf/' })
  @IsOptional()
  @IsString()
  phonetic?: string;

  @ApiProperty({ example: 'xin nghỉ phép một ngày' })
  @IsString()
  @IsNotEmpty({ message: 'Nghĩa từ vựng không được để trống' })
  meaning: string;
}

export class TranslationSentenceDto {
  @ApiProperty({ example: 'Bạn có thể vui lòng gửi báo cáo cho tôi trước 5 giờ chiều được không?' })
  @IsString()
  @IsNotEmpty({ message: 'Câu tiếng Việt không được để trống' })
  vi: string;

  @ApiProperty({ example: 'Could you please send me the report before 5 PM?' })
  @IsString()
  @IsNotEmpty({ message: 'Đáp án tiếng Anh mẫu không được để trống' })
  enSample: string;

  @ApiPropertyOptional({
    example: ['Could you please send the report to me before 5 PM?'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedVariants?: string[];

  @ApiPropertyOptional({
    example: ['báo cáo = report', 'trước 5 giờ chiều = before 5 PM'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hints?: string[];

  @ApiPropertyOptional({ example: 'Áp dụng mẫu câu yêu cầu lịch sự: Could you please + V(bare)?' })
  @IsOptional()
  @IsString()
  grammarNote?: string;
}

export class CreateTranslationLessonDto {
  @ApiProperty({ example: 'Giao tiếp Công sở – Trao đổi & Báo cáo' })
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề bài dịch không được để trống' })
  title: string;

  @ApiPropertyOptional({ example: 'office-communication-and-reports' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiProperty({ example: 'Office' })
  @IsString()
  @IsNotEmpty({ message: 'Chủ đề bài dịch không được để trống' })
  topic: string;

  @ApiPropertyOptional({ enum: EnglishLevel, default: EnglishLevel.A2 })
  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @ApiPropertyOptional({ enum: ['sentences', 'paragraph'], default: 'sentences' })
  @IsOptional()
  @IsIn(['sentences', 'paragraph'])
  mode?: 'sentences' | 'paragraph';

  @ApiPropertyOptional({ enum: ['draft', 'published'], default: 'published' })
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';

  @ApiPropertyOptional({ example: 'Luyện dịch các câu giao tiếp văn phòng phổ biến hàng ngày.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [TranslationFormulaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TranslationFormulaDto)
  formulas?: TranslationFormulaDto[];

  @ApiPropertyOptional({ type: [TranslationKeyVocabDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TranslationKeyVocabDto)
  keyVocabs?: TranslationKeyVocabDto[];

  @ApiProperty({ type: [TranslationSentenceDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Bài dịch cần có ít nhất 1 câu luyện tập' })
  @ValidateNested({ each: true })
  @Type(() => TranslationSentenceDto)
  sentences: TranslationSentenceDto[];

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  order?: number;
}
