/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description DTO giao nhanh bài luyện dịch câu cho một hoặc nhiều lớp học
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsISO8601, IsMongoId, IsOptional, IsString } from 'class-validator';

export class AssignTranslationClassroomsDto {
  @ApiProperty({ type: [String], description: 'Danh sách ID các lớp học cần giao bài' })
  @IsArray()
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất một lớp học' })
  @IsMongoId({ each: true, message: 'ID lớp học không hợp lệ' })
  classroomIds: string[];

  @ApiProperty({ example: '2026-12-20T23:59:00.000Z', description: 'Hạn chót nộp bài (ISO Date)' })
  @IsISO8601({}, { message: 'Ngày hạn chót không đúng định dạng' })
  dueDate: string;

  @ApiPropertyOptional({ example: 'Học kỹ công thức trước khi dịch và hoàn thành toàn bộ các câu.' })
  @IsOptional()
  @IsString()
  description?: string;
}
