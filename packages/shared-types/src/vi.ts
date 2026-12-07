import type { Scenario } from './index.ts';

const scenarios: Record<string, { title: string; summary: string; role: string; objectives: string[] }> = {
  renting: { title: 'Thuê nhà', summary: 'Hỏi tiền thuê, chi phí điện nước và tiền cọc.', role: 'Chủ nhà', objectives: ['Hỏi giá điện', 'Hỏi về tiền cọc', 'Xin biên nhận'] },
  doctor: { title: 'Đi khám bệnh', summary: 'Mô tả triệu chứng và nghe lời dặn.', role: 'Bác sĩ', objectives: ['Mô tả triệu chứng', 'Nói triệu chứng kéo dài bao lâu', 'Xác nhận lời dặn của bác sĩ'] },
  visa: { title: 'Thị thực và tạm trú', summary: 'Hỏi về thủ tục tại phường.', role: 'Cán bộ phường', objectives: ['Hỏi cần giấy tờ gì', 'Hỏi thời gian xử lý', 'Xác nhận cần mang gì lần sau'] },
  banking: { title: 'Giao dịch ngân hàng', summary: 'Hỏi cách mở tài khoản và các khoản phí.', role: 'Giao dịch viên', objectives: ['Hỏi cách mở tài khoản', 'Hỏi về phí', 'Hỏi cần giấy tờ gì'] },
  market: { title: 'Trả giá ở chợ', summary: 'Hỏi giá và trả giá lịch sự.', role: 'Người bán ở chợ', objectives: ['Hỏi giá', 'Trả giá lịch sự', 'Thống nhất giá cuối cùng'] },
  neighbors: { title: 'Gặp hàng xóm', summary: 'Giới thiệu bản thân và trò chuyện làm quen.', role: 'Hàng xóm', objectives: ['Giới thiệu bản thân', 'Nói bạn sống ở đâu', 'Trò chuyện làm quen'] },
  weddings: { title: 'Đám cưới và đám giỗ', summary: 'Chào chủ nhà và tham gia buổi gặp mặt gia đình.', role: 'Chủ nhà', objectives: ['Chào chủ nhà', 'Đáp lại lời mời ăn hoặc tham gia', 'Chào tạm biệt lịch sự'] },
  street_food: { title: 'Gọi món ở hàng quán', summary: 'Gọi món, điều chỉnh món và thanh toán.', role: 'Người bán đồ ăn', objectives: ['Gọi món', 'Yêu cầu điều chỉnh món', 'Thanh toán và xác nhận tổng tiền'] },
};

export function scenarioVi(scenario: Scenario) {
  return scenarios[scenario.id] ?? {
    title: scenario.title, summary: scenario.summary, role: scenario.character.roleLabel, objectives: scenario.objectives,
  };
}

export const scenarioTitleVi = (id: string) => scenarios[id]?.title ?? id;

const relations: Record<string, string> = {
  landlord: 'chủ nhà', doctor: 'bác sĩ', official: 'cán bộ', bank_teller: 'giao dịch viên',
  seller: 'người bán', neighbor: 'hàng xóm', family_host: 'chủ nhà',
};

export const relationshipVi = (value: string) => relations[value] ?? value;
export const characterGenderVi = (value: string) => value === 'male' ? 'Nam' : value === 'female' ? 'Nữ' : 'Không rõ';
