import type { LessonQuestion, LessonSummary } from '@app/shared-types';

interface Exercise extends LessonQuestion {
  answer: number;
  hint: string;
  explanation: string;
}

const lessons: { id: string; title: string; xp: number; exercises: Exercise[] }[] = [
  { id: 'greeting-elder', title: 'Gặp người lớn', xp: 20, exercises: [
    { prompt: 'Bạn chào bà thế nào?', context: 'Sáng sớm, bạn gặp bà hàng xóm ngoài ngõ.', choices: ['Chào bạn!', 'Cháu chào bà ạ!', 'Tạm biệt bà!'], answer: 1,
      hint: 'Tìm câu dùng “cháu” để xưng hô với bà.', explanation: '“Cháu” và “ạ” giúp lời chào với người lớn nghe lễ phép.' },
    { prompt: 'Cô hàng xóm chào bạn. Bạn đáp sao?', context: 'Cô mỉm cười nói: “Chào cháu!”', choices: ['Cháu chào cô ạ!', 'Chào cậu nhé!', 'Cô chào cháu!'], answer: 0,
      hint: 'Chọn lời đáp có cách xưng hô với cô.', explanation: '“Cháu chào cô ạ!” là một lời chào lễ phép.' },
  ] },
  { id: 'greeting-peer', title: 'Chào bạn mới', xp: 20, exercises: [
    { prompt: 'Bạn tự giới thiệu với bạn mới ra sao?', context: 'Cu Tít dẫn bạn sang sân đình. Một bạn nhỏ vẫy tay làm quen.', choices: ['Chào bạn, mình là An!', 'Cháu chào ông ạ!', 'Tạm biệt cô ạ!'], answer: 0,
      hint: 'Bạn đang nói chuyện với người ngang tuổi.', explanation: '“Mình” và “bạn” hợp với lời chào làm quen.' },
    { prompt: 'Bạn ấy hỏi tên bạn. Bạn đáp thế nào?', context: 'Bạn mới mỉm cười hỏi: “Bạn tên gì?”', choices: ['Bạn khỏe không?', 'Mình tên An. Còn bạn?', 'Chúc bạn ngủ ngon!'], answer: 1,
      hint: 'Thử nói tên mình, rồi hỏi lại tên bạn ấy.', explanation: 'Câu này vừa trả lời vừa mở lời để trò chuyện tiếp.' },
  ] },
];

export function lessonSummaries(completed: Record<string, number>): LessonSummary[] {
  return lessons.map(({ id, title, xp }, index) => ({
    id, title, xp,
    status: completed[id] === lessons[index].exercises.length ? 'done'
      : index === 0 || completed[lessons[index - 1].id] === lessons[index - 1].exercises.length
        ? 'ready' : 'locked',
  }));
}

export function findLesson(id: string) {
  return lessons.find(lesson => lesson.id === id);
}
