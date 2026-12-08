/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description DTO xác thực yêu cầu kiểm tra bản dịch câu của học viên
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class CheckTranslationDto {
  @ApiProperty({ example: 0, description: 'Chỉ số câu trong bài dịch (bắt đầu từ 0)' })
  @IsInt({ message: 'Chỉ số câu phải là số nguyên' })
  @Min(0)
  sentenceIndex: number;

  @ApiProperty({ example: 'Could you please send me the report before 5 PM?' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập câu dịch tiếng Anh trước khi kiểm tra' })
  userAnswer: string;

  @ApiPropertyOptional({
    example: 0,
    description: 'Mức gợi ý cao nhất đã sử dụng cho câu này (0 = không dùng, 1 = từ khóa, 2 = khung chữ, 3 = đáp án mẫu)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  hintLevelUsed?: number;
}
