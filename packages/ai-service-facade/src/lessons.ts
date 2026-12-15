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
  { id: 'market-quantity', title: 'Hỏi giá ở chợ', xp: 20, exercises: [
    { prompt: 'Bạn muốn hỏi giá một quả cam.', context: 'Bạn đang chọn trái cây và muốn biết giá trước khi mua.', choices: ['Quả cam này bao nhiêu tiền?', 'Quả cam này đi đâu?', 'Quả cam này tên gì?'], answer: 0,
      hint: 'Dùng câu hỏi “bao nhiêu tiền” để hỏi giá.', explanation: '“Quả cam này bao nhiêu tiền?” là cách hỏi giá trực tiếp.' },
    { prompt: 'Người bán nói “Mười nghìn đồng”. Bạn muốn mua hai quả.', context: 'Bạn đã biết giá và muốn nói số lượng.', choices: ['Cho tôi hai quả nhé.', 'Tôi ở hai quả nhé.', 'Hai quả bao giờ?'], answer: 0,
      hint: 'Nói “cho tôi” rồi nêu số lượng muốn mua.', explanation: '“Cho tôi hai quả nhé” nêu rõ món hàng và số lượng.' },
  ] },
  { id: 'market-payment', title: 'Thanh toán ở quầy', xp: 20, exercises: [
    { prompt: 'Bạn muốn trả tiền bằng tiền mặt.', context: 'Bạn đã chọn món và chuẩn bị thanh toán.', choices: ['Tôi gửi tiền mặt nhé.', 'Tôi hỏi tiền mặt nhé.', 'Tôi đi tiền mặt nhé.'], answer: 0,
      hint: 'Chọn câu cho biết cách bạn muốn thanh toán.', explanation: '“Tôi gửi tiền mặt nhé” diễn đạt ý muốn trả bằng tiền mặt.' },
    { prompt: 'Bạn cần một chiếc túi để đựng đồ.', context: 'Bạn đã thanh toán xong.', choices: ['Cho tôi xin một chiếc túi.', 'Tôi là một chiếc túi.', 'Một chiếc túi ở đâu tiền?'], answer: 0,
      hint: 'Dùng “cho tôi xin” để nhờ lấy một món đồ.', explanation: '“Cho tôi xin một chiếc túi” là lời nhờ lấy túi rõ ràng.' },
  ] },
  { id: 'riverside-direction', title: 'Hỏi đường ra bến', xp: 20, exercises: [
    { prompt: 'Bạn muốn hỏi đường đến bến sông.', context: 'Bạn đang ở gần một ngã rẽ và cần hỏi đường.', choices: ['Cho tôi hỏi, bến sông ở đâu?', 'Cho tôi hỏi, bến sông bao nhiêu?', 'Cho tôi hỏi, bến sông ăn gì?'], answer: 0,
      hint: 'Hỏi vị trí bằng cụm “ở đâu”.', explanation: '“Bến sông ở đâu?” là câu hỏi về vị trí.' },
    { prompt: 'Người đi đường chỉ “rẽ trái”. Bạn muốn xác nhận.', context: 'Bạn nghe hướng dẫn và muốn nhắc lại để chắc chắn.', choices: ['Tôi rẽ trái, đúng không ạ?', 'Tôi rẽ trái bao nhiêu?', 'Tôi rẽ trái tên gì?'], answer: 0,
      hint: 'Nhắc lại hướng dẫn và thêm “đúng không”.', explanation: 'Nhắc lại thông tin giúp bạn xác nhận mình nghe đúng.' },
  ] },
  { id: 'riverside-ticket', title: 'Hỏi chuyến đò', xp: 20, exercises: [
    { prompt: 'Bạn muốn hỏi chuyến tiếp theo khởi hành lúc nào.', context: 'Bạn đang xem lịch chuyến ở bến.', choices: ['Chuyến tiếp theo khởi hành lúc mấy giờ?', 'Chuyến tiếp theo khởi hành tên gì?', 'Chuyến tiếp theo khởi hành bao xa?'], answer: 0,
      hint: 'Hỏi thời gian bằng “lúc mấy giờ”.', explanation: '“Lúc mấy giờ?” dùng để hỏi thời điểm.' },
    { prompt: 'Bạn muốn mua một vé.', context: 'Bạn đã biết giờ khởi hành.', choices: ['Cho tôi mua một vé nhé.', 'Cho tôi đi một giờ nhé.', 'Cho tôi giờ một vé nhé.'], answer: 0,
      hint: 'Dùng “mua một vé” để nêu yêu cầu.', explanation: '“Cho tôi mua một vé nhé” nêu rõ việc bạn muốn làm.' },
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
