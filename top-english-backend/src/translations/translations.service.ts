/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Service xử lý nghiệp vụ Luyện dịch câu / đoạn văn theo chủ đề: chấm 2 tầng (Khớp nhanh + Gemini AI),
 *              tạo dữ liệu mẫu Office/Daily Life, tính XP/tiến độ và giao bài cho lớp học
 */

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  TranslationLesson,
  TranslationLessonDocument,
  TranslationMode,
} from './schemas/translation-lesson.schema';
import {
  UserTranslationProgress,
  UserTranslationProgressDocument,
} from './schemas/user-translation-progress.schema';
import { CreateTranslationLessonDto } from './dto/create-translation-lesson.dto';
import { UpdateTranslationLessonDto } from './dto/update-translation-lesson.dto';
import { CheckTranslationDto } from './dto/check-translation.dto';
import { GenerateTranslationDraftDto } from './dto/generate-translation-draft.dto';
import { AssignTranslationClassroomsDto } from './dto/assign-translation-classrooms.dto';
import { EnglishLevel } from '../topics/enums/english-level.enum';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Role } from '../users/enums/role.enum';
import { Classroom, ClassroomDocument } from '../classrooms/schemas/classroom.schema';
import {
  Assignment,
  AssignmentDocument,
  AssignmentType,
} from '../classrooms/schemas/assignment.schema';
import {
  Submission,
  SubmissionDocument,
  SubmissionStatus,
} from '../classrooms/schemas/submission.schema';
import { AiService, TranslationDraftResponse } from '../ai/ai.service';
import { IELTS_SHORT_VACATIONS_LESSON } from './data/ielts-short-vacations.seed';

export interface WordDiffToken {
  word: string;
  status: 'correct' | 'wrong' | 'missing' | 'extra';
  expected?: string;
}

export interface CheckTranslationResult {
  sentenceIndex: number;
  verdict: 'exact' | 'correct_alternative' | 'almost' | 'incorrect';
  isCorrect: boolean;
  score: number;
  feedback: string;
  sampleAnswer: string;
  correctedSuggestion: string;
  naturalAlternative: string;
  wordDiff: WordDiffToken[];
  provider: string;
  progress: {
    completedCount: number;
    totalSentences: number;
    isLessonCompleted: boolean;
    xpEarned: number;
    completedSentenceIndices: number[];
  };
}

export interface TranslationLessonView {
  _id: string;
  title: string;
  slug: string;
  topic: string;
  level: EnglishLevel;
  mode: TranslationMode;
  status: 'draft' | 'published';
  description: string;
  formulas: TranslationLesson['formulas'];
  keyVocabs: TranslationLesson['keyVocabs'];
  sentences: TranslationLesson['sentences'];
  order: number;
  createdBy?: { _id?: string; fullName?: string; email?: string } | Types.ObjectId;
  isCompleted: boolean;
  completedSentenceIndices: number[];
  passedAnswers: Record<string, string>;
  bestScore: number | null;
  lastScore: number | null;
  attempts: number;
}

const CONTRACTION_MAP: ReadonlyArray<[RegExp, string]> = [
  [/\bi'm\b/g, 'i am'],
  [/\bi'd\b/g, 'i would'],
  [/\bi'll\b/g, 'i will'],
  [/\bi've\b/g, 'i have'],
  [/\byou're\b/g, 'you are'],
  [/\byou'll\b/g, 'you will'],
  [/\byou've\b/g, 'you have'],
  [/\byou'd\b/g, 'you would'],
  [/\bwe're\b/g, 'we are'],
  [/\bwe'll\b/g, 'we will'],
  [/\bwe've\b/g, 'we have'],
  [/\bthey're\b/g, 'they are'],
  [/\bthey'll\b/g, 'they will'],
  [/\bthey've\b/g, 'they have'],
  [/\bhe's\b/g, 'he is'],
  [/\bshe's\b/g, 'she is'],
  [/\bit's\b/g, 'it is'],
  [/\bthat's\b/g, 'that is'],
  [/\bthere's\b/g, 'there is'],
  [/\blet's\b/g, 'let us'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bcannot\b/g, 'cannot'],
  [/\bwon't\b/g, 'will not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bp\.m\./g, 'pm'],
  [/\ba\.m\./g, 'am'],
];

@Injectable()
export class TranslationsService implements OnModuleInit {
  private readonly logger = new Logger(TranslationsService.name);

  constructor(
    @InjectModel(TranslationLesson.name)
    private readonly lessonModel: Model<TranslationLessonDocument>,
    @InjectModel(UserTranslationProgress.name)
    private readonly progressModel: Model<UserTranslationProgressDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    @InjectModel(Classroom.name)
    private readonly classroomModel: Model<ClassroomDocument>,
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<SubmissionDocument>,
    private readonly aiService: AiService,
  ) {}

  /**
   * Tự động khởi tạo bộ bài luyện dịch mẫu theo chủ đề Office, Daily Life & IELTS nếu chưa có
   */
  async onModuleInit(): Promise<void> {
    const creator =
      (await this.userModel.findOne({ role: Role.ADMIN })) ||
      (await this.userModel.findOne({ role: Role.TEACHER }));

    const count = await this.lessonModel.countDocuments();
    if (count === 0) {
      const sampleLessons: Partial<TranslationLesson>[] = [
      {
        title: 'Office – Giao tiếp & Trao đổi Công việc Hàng ngày',
        slug: 'office-daily-workplace-communication',
        topic: 'Office',
        level: EnglishLevel.A2,
        mode: 'sentences',
        status: 'published',
        description:
          'Luyện dịch 6 câu giao tiếp công sở phổ biến nhất: đặt lịch họp, gửi báo cáo, xác nhận hạn chót và phối hợp với đồng nghiệp.',
        formulas: [
          {
            pattern: 'Could you please + V(bare) + ...?',
            meaning: 'Bạn có thể vui lòng ... được không?',
            example: 'Could you please send me the report before 5 PM?',
            note: 'Mẫu câu nhờ vả lịch sự, chuyên nghiệp trong môi trường văn phòng.',
          },
          {
            pattern: 'I would like to + V(bare) + ...',
            meaning: 'Tôi muốn ... (trang trọng hơn "I want to")',
            example: 'I would like to schedule a meeting tomorrow morning.',
            note: 'Có thể viết tắt thành "I\'d like to + V".',
          },
          {
            pattern: 'S + be responsible for + V-ing / Noun',
            meaning: 'Ai đó chịu trách nhiệm về việc gì',
            example: 'She is responsible for preparing the weekly slides.',
            note: 'Sau giới từ "for" luôn dùng động từ thêm -ing hoặc danh từ.',
          },
        ],
        keyVocabs: [
          { word: 'schedule a meeting', phonetic: '/ˈskedʒ.uːl ə ˈmiː.tɪŋ/', meaning: 'đặt lịch họp' },
          { word: 'report', phonetic: '/rɪˈpɔːrt/', meaning: 'báo cáo' },
          { word: 'deadline', phonetic: '/ˈded.laɪn/', meaning: 'hạn chót' },
          { word: 'colleague', phonetic: '/ˈkɒl.iːɡ/', meaning: 'đồng nghiệp' },
          { word: 'confirm', phonetic: '/kənˈfɜːrm/', meaning: 'xác nhận' },
          { word: 'on time', phonetic: '/ɒn taɪm/', meaning: 'đúng giờ, đúng hạn' },
        ],
        sentences: [
          {
            vi: 'Tôi muốn đặt một cuộc họp với nhóm vào sáng mai.',
            enSample: 'I would like to schedule a meeting with the team tomorrow morning.',
            acceptedVariants: [
              'I want to schedule a meeting with the team tomorrow morning.',
              'I would like to arrange a meeting with the team tomorrow morning.',
            ],
            hints: ['đặt lịch họp = schedule a meeting', 'với nhóm = with the team', 'sáng mai = tomorrow morning'],
            grammarNote: 'Áp dụng công thức: I would like to + V(bare).',
          },
          {
            vi: 'Bạn có thể vui lòng gửi báo cáo cho tôi trước 5 giờ chiều được không?',
            enSample: 'Could you please send me the report before 5 PM?',
            acceptedVariants: [
              'Could you please send the report to me before 5 PM?',
              'Can you please send me the report before 5 PM?',
            ],
            hints: ['gửi báo cáo = send the report', 'trước 5 giờ chiều = before 5 PM'],
            grammarNote: 'Áp dụng công thức: Could you please + V(bare)...?',
          },
          {
            vi: 'Chúng ta cần hoàn thành dự án này trước hạn chót.',
            enSample: 'We need to finish this project before the deadline.',
            acceptedVariants: [
              'We need to complete this project before the deadline.',
              'We have to finish this project before the deadline.',
            ],
            hints: ['cần = need to', 'hoàn thành = finish / complete', 'hạn chót = the deadline'],
            grammarNote: 'Cấu trúc: S + need to + V(bare).',
          },
          {
            vi: 'Cô ấy chịu trách nhiệm chuẩn bị bài thuyết trình cho khách hàng.',
            enSample: 'She is responsible for preparing the presentation for the client.',
            acceptedVariants: [
              'She is responsible for preparing a presentation for the client.',
              'She is in charge of preparing the presentation for the client.',
            ],
            hints: ['chịu trách nhiệm = be responsible for', 'chuẩn bị = preparing', 'bài thuyết trình = presentation'],
            grammarNote: 'Sau "be responsible for" dùng V-ing (preparing).',
          },
          {
            vi: 'Vui lòng xác nhận lịch trình bằng email sớm nhất có thể.',
            enSample: 'Please confirm the schedule by email as soon as possible.',
            acceptedVariants: [
              'Please confirm the schedule via email as soon as possible.',
              'Could you please confirm the schedule by email as soon as possible?',
            ],
            hints: ['xác nhận = confirm', 'lịch trình = the schedule', 'sớm nhất có thể = as soon as possible'],
            grammarNote: 'Câu mệnh lệnh lịch sự bắt đầu bằng "Please + V(bare)".',
          },
          {
            vi: 'Cảm ơn đồng nghiệp của tôi đã hỗ trợ tôi hoàn thành công việc đúng hạn.',
            enSample: 'Thank you to my colleague for helping me finish the work on time.',
            acceptedVariants: [
              'Thanks to my colleague for helping me finish the work on time.',
              'I thank my colleague for helping me complete the work on time.',
            ],
            hints: ['đồng nghiệp = colleague', 'hỗ trợ = helping', 'đúng hạn = on time'],
            grammarNote: 'Sau giới từ "for" dùng V-ing (helping).',
          },
        ],
        order: 1,
        createdBy: creator?._id,
      },
      {
        title: 'Office – Viết Email Xin Nghỉ Phép (Dịch Đoạn Văn)',
        slug: 'office-request-day-off-paragraph',
        topic: 'Office',
        level: EnglishLevel.B1,
        mode: 'paragraph',
        status: 'published',
        description:
          'Thực hành dịch trọn vẹn một đoạn email xin nghỉ phép chuyên nghiệp theo từng câu nối tiếp nhau để nắm rõ mạch ngữ cảnh.',
        formulas: [
          {
            pattern: 'I am writing to + V(bare) + ...',
            meaning: 'Tôi viết email này để ...',
            example: 'I am writing to request a day off this Friday.',
            note: 'Câu mở đầu chuẩn mực cho mọi email công sở.',
          },
          {
            pattern: 'due to + Noun / Noun Phrase',
            meaning: 'bởi vì / do ... (trang trọng hơn "because of")',
            example: 'I need to take a day off due to a personal matter.',
            note: 'Theo sau "due to" là danh từ hoặc cụm danh từ, không phải mệnh đề.',
          },
          {
            pattern: 'Please feel free to + V(bare) + if ...',
            meaning: 'Xin đừng ngại ... nếu ...',
            example: 'Please feel free to contact me if anything urgent comes up.',
            note: 'Thể hiện sự chuyên nghiệp và tinh thần trách nhiệm.',
          },
        ],
        keyVocabs: [
          { word: 'take a day off', phonetic: '/teɪk ə deɪ ɒf/', meaning: 'xin nghỉ phép một ngày' },
          { word: 'personal matter', phonetic: '/ˈpɜːr.sən.əl ˈmæt.ər/', meaning: 'việc cá nhân' },
          { word: 'hand over', phonetic: '/hænd ˈoʊ.vər/', meaning: 'bàn giao (công việc)' },
          { word: 'urgent', phonetic: '/ˈɜːr.dʒənt/', meaning: 'khẩn cấp, gấp' },
          { word: 'return to work', phonetic: '/rɪˈtɜːrn tuː wɜːrk/', meaning: 'quay lại làm việc' },
        ],
        sentences: [
          {
            vi: 'Tôi viết email này để xin nghỉ phép vào thứ Sáu tuần này.',
            enSample: 'I am writing to request a day off this Friday.',
            acceptedVariants: [
              'I am writing this email to request a day off this Friday.',
              'I am writing to ask for a day off this Friday.',
            ],
            hints: ['viết để xin = writing to request', 'nghỉ phép một ngày = a day off'],
            grammarNote: 'Mẫu câu mở đầu email: I am writing to + V(bare).',
          },
          {
            vi: 'Tôi cần giải quyết một việc cá nhân quan trọng cùng gia đình.',
            enSample: 'I need to handle an important personal matter with my family.',
            acceptedVariants: [
              'I need to take care of an important personal matter with my family.',
              'I have to deal with an important personal matter with my family.',
            ],
            hints: ['giải quyết = handle / deal with', 'việc cá nhân = personal matter'],
            grammarNote: 'Đứng trước danh từ bắt đầu bằng nguyên âm (important) dùng mạo từ "an".',
          },
          {
            vi: 'Trước khi nghỉ, tôi sẽ hoàn thành các nhiệm vụ gấp và bàn giao công việc cho Nam.',
            enSample: 'Before my leave, I will finish the urgent tasks and hand over my work to Nam.',
            acceptedVariants: [
              'Before taking leave, I will complete the urgent tasks and hand over my work to Nam.',
              'Before my day off, I will finish the urgent tasks and hand over the work to Nam.',
            ],
            hints: ['nhiệm vụ gấp = urgent tasks', 'bàn giao công việc = hand over my work'],
            grammarNote: 'Thì Tương lai đơn (will + V) diễn tả cam kết bàn giao.',
          },
          {
            vi: 'Xin đừng ngại liên hệ với tôi qua điện thoại nếu có việc gì khẩn cấp.',
            enSample: 'Please feel free to contact me by phone if there is anything urgent.',
            acceptedVariants: [
              'Please feel free to call me if anything urgent comes up.',
              'Feel free to contact me by phone if there is anything urgent.',
            ],
            hints: ['đừng ngại = feel free to', 'liên hệ qua điện thoại = contact me by phone'],
            grammarNote: 'Áp dụng công thức: Please feel free to + V(bare).',
          },
          {
            vi: 'Tôi sẽ quay lại làm việc bình thường vào sáng thứ Hai.',
            enSample: 'I will return to work as usual on Monday morning.',
            acceptedVariants: [
              'I will come back to work as usual on Monday morning.',
              'I will be back at work as usual on Monday morning.',
            ],
            hints: ['quay lại làm việc = return to work', 'như bình thường = as usual'],
            grammarNote: 'Dùng giới từ "on" trước thứ/buổi của ngày cụ thể (on Monday morning).',
          },
        ],
        order: 2,
        createdBy: creator?._id,
      },
      {
        title: 'Daily Life – Giao tiếp tại Quán Cà Phê & Nhà Hàng',
        slug: 'daily-life-coffee-shop-and-ordering',
        topic: 'Daily Life',
        level: EnglishLevel.A1,
        mode: 'sentences',
        status: 'published',
        description:
          'Bài luyện dịch nhập môn trình độ A1 giúp học viên tự tin gọi đồ uống, hỏi giá và thanh toán bằng tiếng Anh tự nhiên.',
        formulas: [
          {
            pattern: 'Can I have + Noun, please?',
            meaning: 'Cho tôi gọi/lấy ... nhé?',
            example: 'Can I have an iced latte, please?',
            note: 'Cách gọi món tự nhiên và phổ biến nhất của người bản xứ.',
          },
          {
            pattern: 'How much is / are + Noun?',
            meaning: '... giá bao nhiêu tiền?',
            example: 'How much is this cup of coffee?',
            note: 'Dùng "is" với danh từ số ít và "are" với danh từ số nhiều.',
          },
        ],
        keyVocabs: [
          { word: 'iced coffee', phonetic: '/aɪst ˈkɒf.i/', meaning: 'cà phê đá' },
          { word: 'less sugar', phonetic: '/les ˈʃʊɡ.ər/', meaning: 'ít đường' },
          { word: 'take away', phonetic: '/teɪk əˈweɪ/', meaning: 'mang đi' },
          { word: 'by card', phonetic: '/baɪ kɑːrd/', meaning: 'bằng thẻ' },
          { word: 'receipt', phonetic: '/rɪˈsiːt/', meaning: 'hóa đơn' },
        ],
        sentences: [
          {
            vi: 'Cho tôi gọi một ly cà phê đá ít đường nhé.',
            enSample: 'Can I have an iced coffee with less sugar, please?',
            acceptedVariants: [
              'I would like an iced coffee with less sugar, please.',
              'May I have an iced coffee with less sugar, please?',
            ],
            hints: ['cà phê đá = iced coffee', 'ít đường = with less sugar'],
            grammarNote: 'Áp dụng công thức gọi món: Can I have + ..., please?',
          },
          {
            vi: 'Tôi muốn mang đi, cảm ơn bạn.',
            enSample: 'I would like to take it away, thank you.',
            acceptedVariants: [
              'To go, please, thank you.',
              'I want to take it away, thank you.',
            ],
            hints: ['mang đi = take it away / to go'],
            grammarNote: 'Dùng "would like to + V" để nói lịch sự.',
          },
          {
            vi: 'Tổng cộng hết bao nhiêu tiền vậy?',
            enSample: 'How much is it in total?',
            acceptedVariants: [
              'How much is the total?',
              'How much does it cost in total?',
            ],
            hints: ['bao nhiêu tiền = How much', 'tổng cộng = in total'],
            grammarNote: 'Dùng "How much is..." để hỏi giá.',
          },
          {
            vi: 'Tôi có thể thanh toán bằng thẻ được không?',
            enSample: 'Can I pay by card?',
            acceptedVariants: [
              'Could I pay by card?',
              'May I pay by credit card?',
            ],
            hints: ['thanh toán = pay', 'bằng thẻ = by card'],
            grammarNote: 'Cấu trúc xin phép: Can I + V(bare)?',
          },
          {
            vi: 'Bạn có thể cho tôi xin hóa đơn được không?',
            enSample: 'Could you give me the receipt, please?',
            acceptedVariants: [
              'Can I have the receipt, please?',
              'Can you give me the receipt, please?',
            ],
            hints: ['hóa đơn = the receipt'],
            grammarNote: 'Lưu ý chữ "p" trong "receipt" là âm câm (/rɪˈsiːt/).',
          },
        ],
        order: 3,
        createdBy: creator?._id,
      },
    ];

      await this.lessonModel.insertMany(sampleLessons);
      this.logger.log(
        `🌱 Đã tự động khởi tạo ${sampleLessons.length} bài Luyện dịch câu mẫu (Office & Daily Life)`,
      );
    }

    // Đảm bảo bài luận đoạn văn IELTS (18 câu song song Đơn giản + Nâng cao) luôn tồn tại theo slug
    const hasIeltsEssay = await this.lessonModel.exists({
      slug: IELTS_SHORT_VACATIONS_LESSON.slug,
    });
    if (!hasIeltsEssay) {
      const last = await this.lessonModel.findOne().sort({ order: -1 }).select('order').lean();
      await this.lessonModel.create({
        ...IELTS_SHORT_VACATIONS_LESSON,
        order: (last?.order || 0) + 1,
        createdBy: creator?._id,
      });
      this.logger.log(
        `🌱 Đã tự động thêm bài luyện dịch đoạn văn "${IELTS_SHORT_VACATIONS_LESSON.title}" (18 câu)`,
      );
    }
  }

  private generateSlug(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
  }

  private async generateUniqueSlug(text: string, excludeId?: string): Promise<string> {
    const base = this.generateSlug(text) || `translation-lesson-${Date.now()}`;
    let candidate = base;
    let suffix = 1;
    while (true) {
      const query: Record<string, unknown> = { slug: candidate };
      if (excludeId && Types.ObjectId.isValid(excludeId)) {
        query._id = { $ne: new Types.ObjectId(excludeId) };
      }
      const exists = await this.lessonModel.exists(query);
      if (!exists) return candidate;
      candidate = `${base}-${suffix++}`;
    }
  }

  private isStaffRole(role?: string): boolean {
    return role === Role.ADMIN || role === Role.TEACHER;
  }

  /**
   * Chuẩn hóa câu tiếng Anh trước khi so khớp (bỏ hoa/thường, dấu câu, bung viết tắt phổ biến)
   * @param text Chuỗi tiếng Anh gốc
   * @returns Chuỗi đã chuẩn hóa gọn sạch
   */
  private normalizeEnglish(text: string): string {
    let s = text
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    for (const [regex, replacement] of CONTRACTION_MAP) {
      s = s.replace(regex, replacement);
    }

    return s
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Thuật toán so khớp từng từ dựa trên LCS (Longest Common Subsequence) để tô màu đúng/sai/thiếu
   * @param userAnswer Câu tiếng Anh học viên nhập
   * @param sampleAnswer Câu tiếng Anh mẫu
   * @returns Danh sách token diff và tỷ lệ khớp (0..1)
   */
  private computeWordDiff(
    userAnswer: string,
    sampleAnswer: string,
  ): { diff: WordDiffToken[]; similarity: number } {
    const userWords = this.normalizeEnglish(userAnswer).split(' ').filter(Boolean);
    const sampleWords = this.normalizeEnglish(sampleAnswer).split(' ').filter(Boolean);

    if (sampleWords.length === 0) {
      return { diff: [], similarity: 0 };
    }

    const m = userWords.length;
    const n = sampleWords.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (userWords[i] === sampleWords[j]) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const diff: WordDiffToken[] = [];
    let i = 0;
    let j = 0;
    let matchedCount = 0;

    while (i < m && j < n) {
      if (userWords[i] === sampleWords[j]) {
        diff.push({ word: userWords[i], status: 'correct' });
        matchedCount++;
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        // Nếu cả 2 bên đều lệch cùng vị trí, đánh dấu từ học viên gõ là sai và đính kèm từ kỳ vọng
        if (i + 1 < m && j + 1 < n && dp[i + 1][j + 1] === dp[i][j]) {
          diff.push({ word: userWords[i], status: 'wrong', expected: sampleWords[j] });
          i++;
          j++;
        } else {
          diff.push({ word: userWords[i], status: 'extra' });
          i++;
        }
      } else {
        diff.push({ word: sampleWords[j], status: 'missing' });
        j++;
      }
    }

    while (i < m) {
      diff.push({ word: userWords[i], status: 'extra' });
      i++;
    }
    while (j < n) {
      diff.push({ word: sampleWords[j], status: 'missing' });
      j++;
    }

    const denom = Math.max(m, n, 1);
    const similarity = matchedCount / denom;
    return { diff, similarity };
  }

  /**
   * Lấy danh sách chủ đề bài luyện dịch kèm số lượng bài
   */
  async getTopics(role?: string): Promise<Array<{ topic: string; count: number }>> {
    const matchStage = this.isStaffRole(role)
      ? []
      : [{ $match: { status: { $ne: 'draft' } } }];

    const result = await this.lessonModel.aggregate<{ topic: string; count: number }>([
      ...matchStage,
      { $group: { _id: '$topic', count: { $sum: 1 } } },
      { $project: { topic: '$_id', count: 1, _id: 0 } },
      { $sort: { count: -1, topic: 1 } },
    ]);
    return result;
  }

  /**
   * Lấy danh sách bài luyện dịch theo bộ lọc (chủ đề, trình độ, chế độ, từ khóa)
   */
  async findAll(query?: {
    topic?: string;
    level?: EnglishLevel;
    mode?: TranslationMode;
    search?: string;
    userId?: string;
    role?: string;
  }): Promise<TranslationLessonView[]> {
    const filter: Record<string, unknown> = {};

    if (!this.isStaffRole(query?.role)) {
      filter.status = { $ne: 'draft' };
    }
    if (query?.topic && query.topic.trim() !== '') {
      filter.topic = query.topic.trim();
    }
    if (query?.level) {
      filter.level = query.level;
    }
    if (query?.mode) {
      filter.mode = query.mode;
    }
    if (query?.search && query.search.trim() !== '') {
      const regex = new RegExp(query.search.trim(), 'i');
      filter.$or = [{ title: regex }, { topic: regex }, { description: regex }];
    }

    const lessons = await this.lessonModel
      .find(filter)
      .populate('createdBy', 'fullName email')
      .sort({ order: 1, createdAt: -1 })
      .exec();

    const progressMap = new Map<string, UserTranslationProgressDocument>();
    if (query?.userId && Types.ObjectId.isValid(query.userId)) {
      const progresses = await this.progressModel
        .find({ userId: new Types.ObjectId(query.userId) })
        .exec();
      for (const p of progresses) {
        progressMap.set(p.lessonId.toString(), p);
      }
    }

    return lessons.map((lesson) => {
      const obj = lesson.toObject();
      const prog = progressMap.get(lesson._id.toString());
      return {
        ...obj,
        _id: lesson._id.toString(),
        status: lesson.status || 'published',
        isCompleted: !!prog?.isCompleted,
        completedSentenceIndices: prog?.completedSentenceIndices || [],
        passedAnswers: prog?.passedAnswers || {},
        bestScore: prog?.bestScore ?? null,
        lastScore: prog?.lastScore ?? null,
        attempts: prog?.attempts ?? 0,
      };
    });
  }

  /**
   * Xem chi tiết bài luyện dịch theo ID hoặc Slug kèm tiến độ học viên hiện tại
   */
  async findByIdOrSlug(
    idOrSlug: string,
    userId?: string,
    role?: string,
  ): Promise<TranslationLessonView> {
    let lesson: TranslationLessonDocument | null = null;
    if (Types.ObjectId.isValid(idOrSlug)) {
      lesson = await this.lessonModel
        .findById(idOrSlug)
        .populate('createdBy', 'fullName email')
        .exec();
    }
    if (!lesson) {
      lesson = await this.lessonModel
        .findOne({ slug: idOrSlug })
        .populate('createdBy', 'fullName email')
        .exec();
    }
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài luyện dịch "${idOrSlug}"`);
    }
    if (lesson.status === 'draft' && !this.isStaffRole(role)) {
      throw new NotFoundException('Bài luyện dịch này đang ở chế độ nháp và chưa được mở khóa');
    }

    let prog: UserTranslationProgressDocument | null = null;
    if (userId && Types.ObjectId.isValid(userId)) {
      prog = await this.progressModel.findOne({
        userId: new Types.ObjectId(userId),
        lessonId: lesson._id,
      });
    }

    return {
      ...lesson.toObject(),
      _id: lesson._id.toString(),
      status: lesson.status || 'published',
      isCompleted: !!prog?.isCompleted,
      completedSentenceIndices: prog?.completedSentenceIndices || [],
      passedAnswers: prog?.passedAnswers || {},
      bestScore: prog?.bestScore ?? null,
      lastScore: prog?.lastScore ?? null,
      attempts: prog?.attempts ?? 0,
    };
  }

  /**
   * Kiểm tra bản dịch câu của học viên theo kiến trúc chấm 2 tầng:
   * - Tầng 1: So khớp nhanh chuẩn hóa chữ viết tắt & dấu câu (0ms, không tốn quota AI)
   * - Tầng 2: Đánh giá ngữ nghĩa bằng Google Gemini AI (chấp nhận câu đồng nghĩa tự nhiên)
   * Tự động cập nhật tiến độ, cộng XP khi hoàn thành bài và đồng bộ điểm bài tập lớp học.
   */
  async checkSentence(
    lessonId: string,
    userId: string,
    dto: CheckTranslationDto,
  ): Promise<CheckTranslationResult> {
    if (!Types.ObjectId.isValid(lessonId) || !Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('ID bài luyện dịch hoặc học viên không hợp lệ');
    }

    const lesson = await this.lessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài luyện dịch');
    }

    const sentence = lesson.sentences[dto.sentenceIndex];
    if (!sentence) {
      throw new BadRequestException(`Câu số ${dto.sentenceIndex + 1} không tồn tại trong bài dịch`);
    }

    const userAnswer = dto.userAnswer.trim();
    const normUser = this.normalizeEnglish(userAnswer);
    const candidates = [sentence.enSample, ...(sentence.acceptedVariants || [])].filter(Boolean);

    // Tìm biến thể mẫu gần nhất với câu người dùng để hiển thị wordDiff sát nhất
    let bestDiffResult = this.computeWordDiff(userAnswer, sentence.enSample);
    let exactMatched = false;

    for (const cand of candidates) {
      if (this.normalizeEnglish(cand) === normUser && normUser.length > 0) {
        exactMatched = true;
        bestDiffResult = this.computeWordDiff(userAnswer, cand);
        break;
      }
      const candidateDiff = this.computeWordDiff(userAnswer, cand);
      if (candidateDiff.similarity > bestDiffResult.similarity) {
        bestDiffResult = candidateDiff;
      }
    }

    let verdict: CheckTranslationResult['verdict'];
    let score: number;
    let feedback: string;
    let correctedSuggestion = sentence.enSample;
    let naturalAlternative = sentence.enSample;
    let provider = 'Instant Matcher';

    if (exactMatched) {
      // Tầng 1: Khớp chính xác 100% đáp án mẫu hoặc biến thể hợp lệ
      verdict = 'exact';
      score = 100;
      feedback = 'Tuyệt vời! Bản dịch của bạn chính xác hoàn toàn.';
    } else {
      // Tầng 2: Nhờ Gemini AI đánh giá ngữ nghĩa và cấu trúc ngữ pháp
      const aiEval = await this.aiService.evaluateTranslation({
        viSentence: sentence.vi,
        sampleAnswer: sentence.enSample,
        acceptedVariants: sentence.acceptedVariants,
        userAnswer,
        level: lesson.level,
      });

      if (aiEval) {
        verdict = aiEval.verdict;
        score = aiEval.score;
        feedback = aiEval.feedback;
        correctedSuggestion = aiEval.correctedSuggestion || sentence.enSample;
        naturalAlternative = aiEval.naturalAlternative || sentence.enSample;
        provider = aiEval.provider;
      } else {
        // Fallback offline thông minh dựa trên tỷ lệ khớp từ (LCS)
        provider = 'Smart Offline Matcher';
        const pct = Math.round(bestDiffResult.similarity * 100);
        score = pct;
        if (pct >= 85) {
          verdict = 'almost';
          feedback =
            'Rất gần đúng! Hãy kiểm tra lại các từ được tô đỏ/vàng (thiếu từ, dư từ hoặc sai chính tả nhẹ).';
        } else if (pct >= 55) {
          verdict = 'almost';
          feedback =
            'Bạn đã nắm được một phần ý chính. Hãy đối chiếu từng từ bên dưới hoặc dùng gợi ý để hoàn thiện câu.';
        } else {
          verdict = 'incorrect';
          feedback =
            'Câu dịch chưa khớp với ý của câu gốc. Bạn có thể bấm "Gợi ý" hoặc xem lại công thức mẫu trước khi thử lại.';
        }
      }
    }

    const isCorrect = verdict === 'exact' || verdict === 'correct_alternative';

    // Cập nhật tiến độ học viên & thưởng XP khi hoàn thành trọn vẹn bài dịch lần đầu
    const userObjId = new Types.ObjectId(userId);
    let prog = await this.progressModel.findOne({
      userId: userObjId,
      lessonId: lesson._id,
    });

    if (!prog) {
      prog = new this.progressModel({
        userId: userObjId,
        lessonId: lesson._id,
        completedSentenceIndices: [],
        passedAnswers: {},
        attempts: 0,
        hintsUsedTotal: 0,
      });
    }

    prog.attempts = (prog.attempts || 0) + 1;
    if (dto.hintLevelUsed && dto.hintLevelUsed > 0) {
      prog.hintsUsedTotal = (prog.hintsUsedTotal || 0) + 1;
    }

    const completedSet = new Set<number>(prog.completedSentenceIndices || []);
    const passedAnswers: Record<string, string> = { ...(prog.passedAnswers || {}) };

    if (isCorrect) {
      completedSet.add(dto.sentenceIndex);
      passedAnswers[String(dto.sentenceIndex)] = userAnswer;
    }

    const completedIndices = Array.from(completedSet).sort((a, b) => a - b);
    prog.completedSentenceIndices = completedIndices;
    prog.passedAnswers = passedAnswers;
    prog.markModified('passedAnswers');

    const totalSentences = lesson.sentences.length;
    const lessonScore =
      totalSentences > 0 ? Math.round((completedIndices.length / totalSentences) * 100) : 0;
    prog.lastScore = lessonScore;
    prog.bestScore =
      prog.bestScore === null ? lessonScore : Math.max(prog.bestScore, lessonScore);

    let xpEarned = 0;
    const isLessonCompleted = totalSentences > 0 && completedIndices.length >= totalSentences;

    if (isLessonCompleted) {
      prog.isCompleted = true;
      if (!prog.completedAt) {
        prog.completedAt = new Date();
      }
      // Thưởng XP lần đầu hoàn thành bài: +30 XP nếu ít dùng gợi ý, +20 XP nếu dùng nhiều gợi ý
      if (!prog.xpRewarded) {
        xpEarned = prog.hintsUsedTotal <= Math.ceil(totalSentences / 2) ? 30 : 20;
        prog.xpRewarded = true;
        await this.userModel.findByIdAndUpdate(userId, { $inc: { totalXP: xpEarned } });
      }
    }

    await prog.save();

    // Nếu bài dịch này đang được giao làm bài tập trong lớp học thì tự động đồng bộ điểm nộp bài
    if (isLessonCompleted) {
      await this.syncClassroomAssignmentSubmission(lesson, userId, prog.bestScore ?? 100);
    }

    return {
      sentenceIndex: dto.sentenceIndex,
      verdict,
      isCorrect,
      score,
      feedback,
      sampleAnswer: sentence.enSample,
      correctedSuggestion,
      naturalAlternative,
      wordDiff: bestDiffResult.diff,
      provider,
      progress: {
        completedCount: completedIndices.length,
        totalSentences,
        isLessonCompleted,
        xpEarned,
        completedSentenceIndices: completedIndices,
      },
    };
  }

  /**
   * Đồng bộ kết quả hoàn thành bài dịch sang bảng Submission của lớp học nếu giáo viên đã giao bài
   */
  private async syncClassroomAssignmentSubmission(
    lesson: TranslationLessonDocument,
    userId: string,
    scorePct: number,
  ): Promise<void> {
    const assignments = await this.assignmentModel.find({
      type: AssignmentType.TRANSLATION,
      targetId: lesson._id.toString(),
      isActive: true,
    });

    if (assignments.length === 0) return;

    const studentObjId = new Types.ObjectId(userId);
    for (const asg of assignments) {
      const classroom = await this.classroomModel.findOne({
        _id: asg.classroom,
        students: studentObjId,
      });
      if (!classroom) continue;

      const scaledScore = Math.round(((asg.maxScore || 100) * scorePct) / 100);
      await this.submissionModel.findOneAndUpdate(
        { assignment: asg._id, student: studentObjId },
        {
          $set: {
            classroom: asg.classroom,
            content: `Đã hoàn thành bài luyện dịch "${lesson.title}" (${scorePct}%).`,
            score: scaledScore,
            status: SubmissionStatus.GRADED,
            submittedAt: new Date(),
            teacherFeedback: 'Hệ thống tự động ghi nhận hoàn thành bài luyện dịch.',
          },
        },
        { upsert: true, new: true },
      );
    }
  }

  /**
   * Cho phép học viên luyện tập lại từ câu 1 (giữ nguyên bestScore và không cấp lại XP)
   */
  async resetLessonProgress(
    lessonId: string,
    userId: string,
  ): Promise<{ reset: boolean; message: string }> {
    if (!Types.ObjectId.isValid(lessonId) || !Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('ID không hợp lệ');
    }

    await this.progressModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), lessonId: new Types.ObjectId(lessonId) },
      { $set: { completedSentenceIndices: [], passedAnswers: {} } },
    );

    return { reset: true, message: 'Đã đặt lại phiên luyện dịch, bạn có thể làm lại từ câu 1.' };
  }

  /**
   * Tổng quan tiến độ luyện dịch của học viên hiện tại
   */
  async getUserProgress(userId: string): Promise<{
    completedCount: number;
    totalLessons: number;
    completionPercentage: number;
    completedLessonIds: string[];
  }> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('ID học viên không hợp lệ');
    }

    const totalLessons = await this.lessonModel.countDocuments({ status: { $ne: 'draft' } });
    const completed = await this.progressModel.find({
      userId: new Types.ObjectId(userId),
      isCompleted: true,
    });

    const completedCount = completed.length;
    const completionPercentage =
      totalLessons > 0 ? Math.min(100, Math.round((completedCount / totalLessons) * 100)) : 0;

    return {
      completedCount,
      totalLessons,
      completionPercentage,
      completedLessonIds: completed.map((p) => p.lessonId.toString()),
    };
  }

  /**
   * Tạo bài luyện dịch mới (Giáo viên / Admin)
   */
  async create(
    dto: CreateTranslationLessonDto,
    userId: string,
  ): Promise<TranslationLessonDocument> {
    const slug = dto.slug?.trim()
      ? dto.slug.trim().toLowerCase()
      : await this.generateUniqueSlug(dto.title);

    const existing = await this.lessonModel.findOne({ slug });
    if (existing) {
      throw new BadRequestException(`Slug "${slug}" đã tồn tại trên hệ thống`);
    }

    let order = dto.order;
    if (typeof order !== 'number' || order <= 0) {
      const last = await this.lessonModel.findOne().sort({ order: -1 }).select('order').lean();
      order = (last?.order || 0) + 1;
    }

    const lesson = new this.lessonModel({
      ...dto,
      slug,
      order,
      status: dto.status || 'published',
      createdBy: new Types.ObjectId(userId),
    });

    return lesson.save();
  }

  /**
   * Cập nhật bài luyện dịch (Giáo viên / Admin)
   */
  async update(
    id: string,
    dto: UpdateTranslationLessonDto,
  ): Promise<TranslationLessonDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID bài luyện dịch không hợp lệ');
    }

    if (dto.slug) {
      const existing = await this.lessonModel.findOne({
        slug: dto.slug,
        _id: { $ne: new Types.ObjectId(id) },
      });
      if (existing) {
        throw new BadRequestException(`Slug "${dto.slug}" đã tồn tại`);
      }
    }

    const updated = await this.lessonModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .exec();

    if (!updated) {
      throw new NotFoundException(`Không tìm thấy bài luyện dịch ID ${id}`);
    }
    return updated;
  }

  /**
   * Chuyển đổi trạng thái Nháp / Đã xuất bản
   */
  async updateStatus(
    id: string,
    status: 'draft' | 'published',
  ): Promise<TranslationLessonDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID bài luyện dịch không hợp lệ');
    }
    if (status !== 'draft' && status !== 'published') {
      throw new BadRequestException('Trạng thái chỉ chấp nhận "draft" hoặc "published"');
    }

    const updated = await this.lessonModel
      .findByIdAndUpdate(id, { $set: { status } }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy bài luyện dịch ID ${id}`);
    }
    return updated;
  }

  /**
   * Nhân bản một bài luyện dịch sang bản nháp mới
   */
  async duplicate(id: string, userId: string): Promise<TranslationLessonDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID bài luyện dịch không hợp lệ');
    }

    const source = await this.lessonModel.findById(id).lean();
    if (!source) {
      throw new NotFoundException(`Không tìm thấy bài luyện dịch ID ${id}`);
    }

    const newTitle = `${source.title} (Bản sao)`;
    const newSlug = await this.generateUniqueSlug(newTitle);
    const last = await this.lessonModel.findOne().sort({ order: -1 }).select('order').lean();

    const cloned = new this.lessonModel({
      title: newTitle,
      slug: newSlug,
      topic: source.topic,
      level: source.level,
      mode: source.mode,
      status: 'draft',
      description: source.description || '',
      formulas: source.formulas || [],
      keyVocabs: source.keyVocabs || [],
      sentences: source.sentences || [],
      order: (last?.order || 0) + 1,
      createdBy: new Types.ObjectId(userId),
    });

    return cloned.save();
  }

  /**
   * Xóa bài luyện dịch và tiến độ liên quan
   */
  async remove(id: string): Promise<{ deleted: boolean; message: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID bài luyện dịch không hợp lệ');
    }

    const deleted = await this.lessonModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException(`Không tìm thấy bài luyện dịch ID ${id}`);
    }

    await this.progressModel.deleteMany({ lessonId: new Types.ObjectId(id) });
    return { deleted: true, message: `Đã xóa bài luyện dịch "${deleted.title}"` };
  }

  /**
   * Giao bài luyện dịch cho một hoặc nhiều lớp học (tạo Assignment loại TRANSLATION)
   */
  async assignToClassrooms(
    lessonId: string,
    teacherId: string,
    role: string,
    dto: AssignTranslationClassroomsDto,
  ): Promise<{ assignedCount: number; classroomNames: string[] }> {
    if (!Types.ObjectId.isValid(lessonId)) {
      throw new BadRequestException('ID bài luyện dịch không hợp lệ');
    }

    const lesson = await this.lessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài luyện dịch');
    }

    const dueDate = new Date(dto.dueDate);
    if (Number.isNaN(dueDate.getTime())) {
      throw new BadRequestException('Ngày hạn chót không hợp lệ');
    }

    const teacherObjId = new Types.ObjectId(teacherId);
    const classroomNames: string[] = [];

    for (const cid of dto.classroomIds) {
      const classroom = await this.classroomModel.findById(cid);
      if (!classroom) continue;

      if (role !== Role.ADMIN && classroom.teacher.toString() !== teacherId) {
        throw new ForbiddenException(`Bạn không có quyền giao bài cho lớp "${classroom.name}"`);
      }

      await this.assignmentModel.findOneAndUpdate(
        {
          classroom: classroom._id,
          type: AssignmentType.TRANSLATION,
          targetId: lesson._id.toString(),
        },
        {
          $set: {
            title: `Luyện dịch (${lesson.topic}): ${lesson.title}`,
            description:
              dto.description?.trim() ||
              `Ôn công thức, từ khóa và hoàn thành toàn bộ ${lesson.sentences.length} câu trong bài "${lesson.title}".`,
            targetTitle: lesson.title,
            teacher: teacherObjId,
            dueDate,
            maxScore: 100,
            isActive: true,
          },
        },
        { upsert: true, new: true },
      );

      classroomNames.push(classroom.name);
    }

    return { assignedCount: classroomNames.length, classroomNames };
  }

  /**
   * AI tự động soạn nháp bài luyện dịch theo chủ đề cho Giáo viên / Admin
   */
  async generateDraftWithAi(
    dto: GenerateTranslationDraftDto,
  ): Promise<TranslationDraftResponse> {
    return this.aiService.generateTranslationDraft({
      topic: dto.topic,
      context: dto.context,
      level: dto.level || EnglishLevel.A2,
      mode: dto.mode || 'sentences',
      sentenceCount: dto.sentenceCount || 6,
      existingSentences: dto.existingSentences,
    });
  }
}
