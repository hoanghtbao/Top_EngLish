/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Controller cung cấp REST API Luyện dịch câu theo chủ đề, chấm bài 2 tầng và quản trị cho Giáo viên
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { TranslationsService } from './translations.service';
import { CreateTranslationLessonDto } from './dto/create-translation-lesson.dto';
import { UpdateTranslationLessonDto } from './dto/update-translation-lesson.dto';
import { CheckTranslationDto } from './dto/check-translation.dto';
import { GenerateTranslationDraftDto } from './dto/generate-translation-draft.dto';
import { AssignTranslationClassroomsDto } from './dto/assign-translation-classrooms.dto';
import { EnglishLevel } from '../topics/enums/english-level.enum';
import type { TranslationMode } from './schemas/translation-lesson.schema';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../users/enums/role.enum';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Translations - Luyện dịch câu theo chủ đề')
@Controller('translations')
export class TranslationsController {
  constructor(private readonly translationsService: TranslationsService) {}

  @Get('topics')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Lấy danh sách các chủ đề luyện dịch kèm số lượng bài' })
  @ApiResponse({ status: 200, description: 'Danh sách chủ đề luyện dịch' })
  async getTopics(@CurrentUser('role') role?: string) {
    return this.translationsService.getTopics(role);
  }

  @Get('progress')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Lấy tổng quan tiến độ luyện dịch của học viên hiện tại' })
  @ApiResponse({ status: 200, description: 'Tổng quan tiến độ hoàn thành' })
  async getUserProgress(@CurrentUser('userId') userId: string) {
    return this.translationsService.getUserProgress(userId);
  }

  @Post('ai-generate-draft')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'AI tự động tạo nháp bài luyện dịch theo chủ đề (công thức + từ khóa + danh sách câu)',
  })
  async generateDraft(@Body() dto: GenerateTranslationDraftDto) {
    return this.translationsService.generateDraftWithAi(dto);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Lấy danh sách bài luyện dịch (lọc theo chủ đề, trình độ, chế độ và từ khóa)' })
  @ApiQuery({ name: 'topic', type: String, required: false })
  @ApiQuery({ name: 'level', enum: EnglishLevel, required: false })
  @ApiQuery({ name: 'mode', enum: ['sentences', 'paragraph'], required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  async findAll(
    @Query('topic') topic?: string,
    @Query('level') level?: EnglishLevel,
    @Query('mode') mode?: TranslationMode,
    @Query('search') search?: string,
    @CurrentUser('userId') userId?: string,
    @CurrentUser('role') role?: string,
  ) {
    return this.translationsService.findAll({ topic, level, mode, search, userId, role });
  }

  @Get(':idOrSlug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Xem chi tiết bài luyện dịch theo ID hoặc Slug' })
  async findOne(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser('userId') userId?: string,
    @CurrentUser('role') role?: string,
  ) {
    return this.translationsService.findByIdOrSlug(idOrSlug, userId, role);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo bài luyện dịch mới (Giáo viên / Admin)' })
  async create(
    @Body() dto: CreateTranslationLessonDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.translationsService.create(dto, userId);
  }

  @Post(':id/check')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kiểm tra câu dịch tiếng Anh của học viên (Chấm 2 tầng: Khớp nhanh + Gemini AI)' })
  async checkSentence(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CheckTranslationDto,
  ) {
    return this.translationsService.checkSentence(id, userId, dto);
  }

  @Post(':id/reset-progress')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt lại lượt luyện tập để học viên dịch lại từ câu đầu tiên' })
  async resetProgress(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.translationsService.resetLessonProgress(id, userId);
  }

  @Post(':id/duplicate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Nhân bản một bài luyện dịch sang bản nháp mới' })
  async duplicate(
    @Param('id') id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.translationsService.duplicate(id, userId);
  }

  @Post(':id/assign-classrooms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Giao nhanh bài luyện dịch cho một hoặc nhiều lớp học' })
  async assignClassrooms(
    @Param('id') id: string,
    @CurrentUser('userId') teacherId: string,
    @CurrentUser('role') role: string,
    @Body() dto: AssignTranslationClassroomsDto,
  ) {
    return this.translationsService.assignToClassrooms(id, teacherId, role, dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Đổi trạng thái Nháp / Đã xuất bản của bài luyện dịch' })
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: 'draft' | 'published',
  ) {
    return this.translationsService.updateStatus(id, status);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Cập nhật nội dung bài luyện dịch (Giáo viên / Admin)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTranslationLessonDto,
  ) {
    return this.translationsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.TEACHER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Xóa bài luyện dịch (Giáo viên / Admin)' })
  async remove(@Param('id') id: string) {
    return this.translationsService.remove(id);
  }
}
