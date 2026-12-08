/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description DTO xác thực yêu cầu AI tạo nháp bài luyện dịch theo chủ đề cho Giáo viên / Admin
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { EnglishLevel } from '../../topics/enums/english-level.enum';

export class GenerateTranslationDraftDto {
  @ApiProperty({ example: 'Office', description: 'Chủ đề bài dịch (ví dụ: Office, Travel, IT Interview...)' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập chủ đề bài dịch' })
  topic: string;

  @ApiPropertyOptional({ example: 'Xin nghỉ phép và bàn giao công việc' })
  @IsOptional()
  @IsString()
  context?: string;

  @ApiPropertyOptional({ enum: EnglishLevel, default: EnglishLevel.A2 })
  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @ApiPropertyOptional({ enum: ['sentences', 'paragraph'], default: 'sentences' })
  @IsOptional()
  @IsIn(['sentences', 'paragraph'])
  mode?: 'sentences' | 'paragraph';

  @ApiPropertyOptional({ example: 6, minimum: 3, maximum: 12 })
  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(12)
  sentenceCount?: number;
}
