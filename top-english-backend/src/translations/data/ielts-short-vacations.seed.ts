/**
 * @project TopEnglish - Nền tảng học tiếng Anh trực tuyến
 * @author HoangBao
 * @description Dữ liệu bài luyện dịch đoạn văn IELTS (18 câu) tích hợp song song cách diễn đạt Đơn giản & Nâng cao
 */

import { EnglishLevel } from '../../topics/enums/english-level.enum';
import { TranslationLesson } from '../schemas/translation-lesson.schema';

export const IELTS_SHORT_VACATIONS_LESSON: Partial<TranslationLesson> = {
  title: 'IELTS Essay – Short Vacations vs. One Long Vacation',
  slug: 'ielts-short-vacations-vs-long-vacation-paragraph',
  topic: 'IELTS',
  level: EnglishLevel.B2,
  mode: 'paragraph',
  status: 'published',
  description:
    'Bài luận hoàn chỉnh 18 câu (Mở bài – 3 đoạn Thân bài – Kết bài) chủ đề nghỉ phép & du lịch. Học viên có thể dịch theo cách diễn đạt đơn giản hoặc nâng cao chuẩn IELTS đều được chấp nhận.',
  formulas: [
    {
      pattern: 'Personally, I prefer + V-ing + because...',
      meaning: 'Cá nhân tôi thích làm gì hơn vì...',
      example:
        'Personally, I prefer taking several short vacations because they help workers rest regularly.',
      note: 'Câu luận điểm (Thesis Statement) nêu rõ lập trường ngay cuối Mở bài.',
    },
    {
      pattern: 'Instead of + V-ing, S + can + V(bare)',
      meaning: 'Thay vì làm việc A, ai đó có thể làm việc B',
      example:
        'Instead of waiting twelve months for one big break, workers can take a few days off.',
      note: 'Cấu trúc đối chiếu hiệu quả giúp câu văn mạch lạc và tự nhiên.',
    },
    {
      pattern: 'In contrast, S + V...',
      meaning: 'Ngược lại, ...',
      example:
        'In contrast, a short getaway of two or three days causes fewer problems for the team.',
      note: 'Cụm từ nối chuyển ý tương phản chuẩn văn phong học thuật.',
    },
    {
      pattern: 'S + makes it + adj + to V(bare)',
      meaning: 'Điều gì đó khiến cho việc làm gì trở nên ... hơn',
      example: 'Taking several short trips makes it easier to control travel expenses.',
      note: 'Chủ ngữ là V-ing (Taking...) luôn chia động từ số ít (makes).',
    },
    {
      pattern: 'In conclusion, I firmly believe that + S + is preferable to + ...',
      meaning: 'Tóm lại, tôi tin chắc rằng A tốt hơn / đáng chọn hơn so với B',
      example:
        'In conclusion, I firmly believe that taking several short vacations is preferable to taking one long vacation.',
      note: 'Lưu ý tính từ "preferable" luôn đi với giới từ "to" (không dùng "than").',
    },
  ],
  keyVocabs: [
    { word: 'annual leave', phonetic: '/ˈæn.ju.əl liːv/', meaning: 'thời gian nghỉ phép năm' },
    { word: 'short getaway', phonetic: '/ʃɔːrt ˈɡet.ə.weɪ/', meaning: 'chuyến đi ngắn ngày' },
    { word: 'job burnout', phonetic: '/dʒɒb ˈbɜːr.naʊt/', meaning: 'tình trạng kiệt sức vì công việc' },
    {
      word: 'maintain high productivity',
      phonetic: '/meɪnˈteɪn haɪ ˌprɒd.ʌkˈtɪv.ə.ti/',
      meaning: 'duy trì năng suất cao',
    },
    { word: 'accumulate', phonetic: '/əˈkjuː.mjə.leɪt/', meaning: 'dồn ứ, tích tụ' },
    {
      word: 'advance preparation',
      phonetic: '/ədˈvɑːns ˌprep.əˈreɪ.ʃən/',
      meaning: 'sự chuẩn bị trước',
    },
    {
      word: 'disrupt office operations',
      phonetic: '/dɪsˈrʌpt ˈɒf.ɪs ˌɒp.əˈreɪ.ʃənz/',
      meaning: 'làm gián đoạn vận hành văn phòng',
    },
    {
      word: 'cost-effective',
      phonetic: '/ˌkɒst.ɪˈfek.tɪv/',
      meaning: 'tiết kiệm chi phí, hiệu quả kinh tế',
    },
    {
      word: 'accommodation fees',
      phonetic: '/əˌkɒm.əˈdeɪ.ʃən fiːz/',
      meaning: 'chi phí lưu trú / khách sạn',
    },
    { word: 'preferable to', phonetic: '/ˈpref.ər.ə.bəl tuː/', meaning: 'tốt hơn so với' },
  ],
  sentences: [
    {
      vi: 'Trong thế giới bận rộn ngày nay, mọi người có những ý kiến khác nhau về cách sử dụng thời gian nghỉ phép.',
      enSample:
        "In today's busy world, people have different ideas about how to spend their holiday time.",
      acceptedVariants: [
        "In today's busy world, people have different opinions about how to spend their annual leave.",
        "In today's busy world, people have different opinions about how to spend their holiday time.",
        "In today's busy world, people have different ideas about how to spend their annual leave.",
      ],
      hints: [
        'ý kiến khác nhau = different ideas / different opinions',
        'thời gian nghỉ phép = holiday time / annual leave',
      ],
      grammarNote:
        'Cặp nâng cao: "different ideas" → "different opinions", "holiday time" → "annual leave".',
    },
    {
      vi: 'Một số người thích đi một kỳ nghỉ dài mỗi năm, trong khi những người khác chọn nhiều chuyến đi ngắn.',
      enSample:
        'Some people like to take one long vacation each year, while others choose several short trips.',
      acceptedVariants: [
        'Some people like to take one long vacation each year, while others choose multiple short getaways.',
        'Some people like to take one long vacation each year, while others choose several short getaways.',
        'Some people like to take one long vacation each year, while others choose multiple short trips.',
      ],
      hints: [
        'một kỳ nghỉ dài = one long vacation',
        'nhiều chuyến đi ngắn = several short trips / multiple short getaways',
      ],
      grammarNote: 'Dùng "Some people..., while others..." để giới thiệu hai lựa chọn đối lập.',
    },
    {
      vi: 'Cá nhân tôi thích đi nhiều kỳ nghỉ ngắn hơn vì chúng giúp người lao động nghỉ ngơi đều đặn, dễ quản lý công việc và tiết kiệm tiền bạc.',
      enSample:
        'Personally, I prefer taking several short vacations because they help workers rest regularly, manage work easily, and save money.',
      acceptedVariants: [
        'Personally, I prefer taking several short vacations because they help workers rest regularly, handle workload more effectively, and save money.',
      ],
      hints: [
        'cá nhân tôi thích = Personally, I prefer + V-ing',
        'dễ quản lý công việc = manage work easily / handle workload more effectively',
      ],
      grammarNote: 'Cặp nâng cao: "manage work easily" → "handle workload more effectively".',
    },
    {
      vi: 'Trước hết, đi nhiều kỳ nghỉ ngắn giúp mọi người được nghỉ ngơi thường xuyên hơn trong suốt cả năm.',
      enSample:
        'First, taking several short vacations helps people rest more often throughout the year.',
      acceptedVariants: [
        'First, taking several short vacations helps people recharge regularly throughout the year.',
      ],
      hints: [
        'nghỉ ngơi thường xuyên hơn = rest more often / recharge regularly',
        'suốt cả năm = throughout the year',
      ],
      grammarNote: 'Chủ ngữ V-ing ("taking...") chia động từ số ít ("helps").',
    },
    {
      vi: 'Thay vì chờ đợi 12 tháng cho một kỳ nghỉ lớn, người lao động có thể nghỉ vài ngày sau mỗi vài tháng để thư giãn và nạp lại năng lượng.',
      enSample:
        'Instead of waiting twelve months for one big break, workers can take a few days off every few months to relax and get energy back.',
      acceptedVariants: [
        'Instead of waiting twelve months for one big break, workers can take a few days off every few months to relax and recharge their energy.',
        'Instead of waiting 12 months for one big break, workers can take a few days off every few months to relax and get energy back.',
        'Instead of waiting 12 months for one big break, workers can take a few days off every few months to relax and recharge their energy.',
      ],
      hints: [
        'thay vì = Instead of + V-ing',
        'nghỉ vài ngày = take a few days off',
        'nạp lại năng lượng = get energy back / recharge their energy',
      ],
      grammarNote: 'Cặp nâng cao: "get energy back" → "recharge their energy".',
    },
    {
      vi: 'Ví dụ, một chuyến đi ba ngày đến bãi biển hoặc thị trấn miền núi gần nhà có thể nhanh chóng làm mới tâm trí và ngăn người lao động khỏi tình trạng kiệt sức.',
      enSample:
        'For example, a three-day trip to a nearby beach or mountain town can quickly refresh the mind and stop workers from feeling too tired.',
      acceptedVariants: [
        'For example, a three-day trip to a nearby beach or mountain town can quickly refresh the mind and stop workers from experiencing job burnout.',
        'For example, a 3-day trip to a nearby beach or mountain town can quickly refresh the mind and stop workers from feeling too tired.',
        'For example, a 3-day trip to a nearby beach or mountain town can quickly refresh the mind and stop workers from experiencing job burnout.',
      ],
      hints: [
        'làm mới tâm trí = refresh the mind',
        'kiệt sức = feeling too tired / experiencing job burnout',
      ],
      grammarNote: 'Cặp nâng cao: "feeling too tired" → "experiencing job burnout".',
    },
    {
      vi: 'Do đó, những kỳ nghỉ ngắn giúp nhân viên khỏe mạnh và duy trì năng suất cao quanh năm.',
      enSample:
        'Therefore, short breaks help employees stay healthy and keep high work quality all year round.',
      acceptedVariants: [
        'Therefore, short breaks help employees stay healthy and maintain high productivity all year round.',
      ],
      hints: [
        'do đó = Therefore',
        'duy trì năng suất cao = keep high work quality / maintain high productivity',
        'quanh năm = all year round',
      ],
      grammarNote: 'Cặp nâng cao: "keep high work quality" → "maintain high productivity".',
    },
    {
      vi: 'Thứ hai, những kỳ nghỉ ngắn dễ sắp xếp và quản lý trong công việc hơn nhiều.',
      enSample: 'Second, short vacations are much easier to plan and handle at work.',
      acceptedVariants: [
        'Second, short vacations are much easier to organize and manage at work.',
        'Second, short vacations are much easier to plan and manage at work.',
        'Second, short vacations are much easier to organize and handle at work.',
      ],
      hints: [
        'dễ hơn nhiều = much easier to',
        'sắp xếp và quản lý = plan and handle / organize and manage',
      ],
      grammarNote: 'Cặp nâng cao: "plan and handle" → "organize and manage".',
    },
    {
      vi: 'Khi nhân viên rời văn phòng từ hai đến ba tuần, công việc nhanh chóng dồn ứ và đồng nghiệp phải chịu thêm áp lực làm thay.',
      enSample:
        'When employees leave the office for two or three weeks, tasks quickly pile up and coworkers feel extra stress covering their jobs.',
      acceptedVariants: [
        'When employees leave the office for two or three weeks, tasks quickly accumulate and coworkers feel extra stress covering their jobs.',
      ],
      hints: [
        'dồn ứ = pile up / accumulate',
        'đồng nghiệp = coworkers',
        'làm thay công việc = covering their jobs',
      ],
      grammarNote: 'Cặp nâng cao: "pile up" → "accumulate".',
    },
    {
      vi: 'Ngược lại, một chuyến đi ngắn hai hoặc ba ngày gây ít xáo trộn hơn cho nhóm và đòi hỏi ít sự chuẩn bị trước hơn.',
      enSample:
        'In contrast, a short getaway of two or three days causes fewer problems for the team and requires much less planning beforehand.',
      acceptedVariants: [
        'In contrast, a short getaway of two or three days causes fewer problems for the team and requires much less advance preparation.',
      ],
      hints: [
        'ngược lại = In contrast',
        'chuyến đi ngắn = short getaway',
        'chuẩn bị trước = planning beforehand / advance preparation',
      ],
      grammarNote: 'Cặp nâng cao: "planning beforehand" → "advance preparation".',
    },
    {
      vi: 'Chẳng hạn, nhân viên có thể hoàn thành các việc gấp vào thứ Năm và tận hưởng cuối tuần dài mà không lo bị chậm tiến độ.',
      enSample:
        'For instance, workers can finish urgent tasks on Thursday and enjoy a long weekend without worrying about falling behind.',
      acceptedVariants: [
        'For example, workers can finish urgent tasks on Thursday and enjoy a long weekend without worrying about falling behind.',
      ],
      hints: [
        'chẳng hạn = For instance',
        'việc gấp = urgent tasks',
        'chậm tiến độ = falling behind',
      ],
      grammarNote: 'Sau giới từ "without" dùng V-ing ("without worrying about...").',
    },
    {
      vi: 'Vì vậy, những chuyến đi ngắn giúp người lao động thực sự nghỉ ngơi mà không ảnh hưởng đến công việc.',
      enSample: 'Thus, short trips help workers enjoy real rest without hurting their work.',
      acceptedVariants: [
        'Thus, short trips help workers enjoy real rest without disrupting office operations.',
      ],
      hints: [
        'vì vậy = Thus',
        'không ảnh hưởng đến công việc = without hurting their work / without disrupting office operations',
      ],
      grammarNote: 'Cặp nâng cao: "hurting their work" → "disrupting office operations".',
    },
    {
      vi: 'Cuối cùng, đi nhiều chuyến ngắn giúp kiểm soát chi phí du lịch dễ dàng hơn.',
      enSample: 'Finally, taking several short trips makes it easier to control travel costs.',
      acceptedVariants: [
        'Finally, taking several short trips makes it easier to control travel expenses.',
      ],
      hints: [
        'giúp ... dễ dàng hơn = makes it easier to + V',
        'chi phí du lịch = travel costs / travel expenses',
      ],
      grammarNote: 'Cặp nâng cao: "travel costs" → "travel expenses".',
    },
    {
      vi: 'Một kỳ nghỉ dài ở nước ngoài thường đòi hỏi vé máy bay đắt đỏ, chi phí khách sạn cao và phải tiết kiệm một khoản lớn cùng lúc.',
      enSample:
        'A long international holiday often requires expensive flight tickets, big hotel bills, and large savings at one time.',
      acceptedVariants: [
        'A long international holiday often requires expensive flight tickets, high accommodation fees, and large savings at one time.',
      ],
      hints: [
        'vé máy bay đắt đỏ = expensive flight tickets',
        'chi phí khách sạn cao = big hotel bills / high accommodation fees',
        'cùng lúc = at one time',
      ],
      grammarNote: 'Cặp nâng cao: "big hotel bills" → "high accommodation fees".',
    },
    {
      vi: 'Tuy nhiên, các chuyến đi ngắn trong nước thường tiết kiệm chi phí hơn nhiều vì du khách có thể tự lái xe hoặc đi xe buýt ngắn và đặt khách sạn giá phải chăng.',
      enSample:
        'However, short local trips are usually much cheaper because travelers can drive or take a short bus ride and book affordable hotels.',
      acceptedVariants: [
        'However, short local trips are usually far more cost-effective because travelers can drive or take a short bus ride and book affordable hotels.',
      ],
      hints: [
        'tiết kiệm chi phí hơn nhiều = much cheaper / far more cost-effective',
        'khách sạn giá phải chăng = affordable hotels',
      ],
      grammarNote: 'Cặp nâng cao: "much cheaper" → "far more cost-effective".',
    },
    {
      vi: 'Do đó, mọi người có thể đi nhiều chuyến hơn và khám phá nhiều địa điểm hơn trong năm mà không tốn quá nhiều tiền một lần.',
      enSample:
        'Because of this, people can enjoy more trips and visit more places throughout the year without spending too much money at once.',
      acceptedVariants: [
        'Consequently, people can enjoy more trips and visit more places throughout the year without spending too much money at once.',
      ],
      hints: ['do đó = Because of this / Consequently', 'một lần = at once'],
      grammarNote: 'Cặp nâng cao: "Because of this" → "Consequently".',
    },
    {
      vi: 'Tóm lại, tôi tin chắc rằng đi nhiều kỳ nghỉ ngắn tốt hơn so với đi một kỳ nghỉ dài mỗi năm.',
      enSample:
        'In conclusion, I strongly believe that taking several short vacations is better than taking one long vacation each year.',
      acceptedVariants: [
        'In conclusion, I firmly believe that taking several short vacations is preferable to taking one long vacation each year.',
        'In conclusion, I firmly believe that taking several short vacations is better than taking one long vacation each year.',
        'In conclusion, I strongly believe that taking several short vacations is preferable to taking one long vacation each year.',
      ],
      hints: [
        'tin chắc rằng = strongly believe / firmly believe',
        'tốt hơn so với = better than / preferable to',
      ],
      grammarNote:
        'Cặp nâng cao: "strongly believe" → "firmly believe", "better than" → "preferable to".',
    },
    {
      vi: 'Cách này giúp ngăn ngừa kiệt sức, giữ cho công việc vận hành trôi chảy và giúp mọi người quản lý ngân sách hợp lý.',
      enSample:
        'It prevents stress, keeps work running smoothly, and helps people manage their budgets wisely.',
      acceptedVariants: [
        'It prevents burnout, keeps work running smoothly, and helps people manage their budgets wisely.',
      ],
      hints: [
        'ngăn ngừa kiệt sức = prevents stress / prevents burnout',
        'vận hành trôi chảy = running smoothly',
        'quản lý ngân sách hợp lý = manage their budgets wisely',
      ],
      grammarNote: 'Cặp nâng cao: "prevents stress" → "prevents burnout".',
    },
  ],
};
