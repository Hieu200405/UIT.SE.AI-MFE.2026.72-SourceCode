export interface Note { title: string; explanation: string }

// Content is reviewed for these specific practice contexts. The model does not author these cards.
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
type NoteContext = { learner: string; previousReply: string };
export interface CulturalNoteDef {
  id: string;
  scenarios: string[];
  matches: (context: NoteContext) => boolean;
  note: Note;
  source: { ref: string; verified: boolean };
}

const gift = /\b(?:qua|mon qua)\b/;
const wedding = /\b(?:dam cuoi|le cuoi|mung cuoi|tiec cuoi)\b/;
const memorial = /\b(?:dam gio|le gio|ngay gio|tiec gio)\b/;
const explicitInvitation = /\b(?:moi .{1,45}(?:qua|sang|den|an|uong|du)|(?:qua|sang) nha .{0,28}(?:an|choi|uong))\b/;
const negatedInvitation = /\b(?:khong|chua)\s+moi\b/;
const declined = /\b(?:ban mat roi|ban nen|khong (?:qua|sang|toi|den|du|di|tham gia)(?: .{0,25})? duoc|khong the (?:qua|sang|toi|den|du|di|tham gia|nhan loi))\b/;
const giftOffer = /\b(?:tang|gui|cho)\b[^.!?]{0,28}\b(?:mon qua|qua nay)\b/;

export const CULTURAL_NOTES: CulturalNoteDef[] = [
  { id: 'cash-handover', scenarios: ['renting', 'market', 'street_food', 'banking'],
    matches: ({ learner }) => !learner.includes('?') &&
      !/\b(?:khong|se|muon|dinh|can)\b.{0,24}\b(?:gui|dua|tra|nop)\b/.test(learner) &&
      (/\b(?:gui|dua|nop)\b[^.!?]{0,28}\b(?:tien mat|tien coc|tien day)\b/.test(learner) ||
        /\btra\b[^.!?]{0,28}\btien\b[^.!?]{0,16}\bday\b/.test(learner)),
    note: { title: 'Handing over money', explanation: 'When handing over cash, you can use both hands as a polite gesture.' },
    source: { ref: 'Vietnam Tourism – Vietnamese etiquette for travellers, Use your hands wisely (S3; applied editorially to cash)', verified: true } },
  { id: 'declining-invitation', scenarios: ['neighbors'],
    matches: ({ learner, previousReply }) => explicitInvitation.test(previousReply) && !negatedInvitation.test(previousReply) && declined.test(learner),
    note: { title: 'Declining an invitation', explanation: 'If you can’t make it, thank the host and say you can’t come. You can give a brief reason if you like. For example: “Dạ, cháu cảm ơn cô. Tối nay cháu bận mất rồi ạ.”' },
    source: { ref: 'Vương Thị Hải Yến (2022), §4.2.1, p. 121; Nguyễn & Lê (2021), §3.2, pp. 85–86', verified: true } },
  { id: 'receiving-gift', scenarios: ['neighbors'],
    matches: ({ learner, previousReply }) => !learner.includes('?') &&
      !/\b(?:khong|chua|dinh|se) (?:dam |the |xin )?nhan\b/.test(learner) &&
      (/\b(?:xin nhan|nhan mon qua nay)\b/.test(learner) && gift.test(learner) ||
        /\b(?:chau|em|toi|minh) xin a\b/.test(learner) && giftOffer.test(previousReply) &&
          !/\b(?:khong|chua)\s+(?:tang|gui|cho)\b/.test(previousReply)),
    note: { title: 'Receiving a gift', explanation: 'When you accept a gift, a short, warm response is enough. Choose words that fit your relationship with the giver. For example: “Dạ, cháu xin ạ. Cháu cảm ơn cô!”' },
    source: { ref: 'Đặng Thị Thu Hương & Bùi Thị Kiều Giang, Communication Contexts in Vietnamese Culture, p. 192', verified: true } },
  { id: 'wedding-envelope', scenarios: ['weddings'],
    matches: ({ learner, previousReply }) => !memorial.test(learner) &&
      !/\b(?:xin )?nhan (?:mon )?(?:qua|phong bi)\b/.test(learner) &&
      (wedding.test(learner) || wedding.test(previousReply) && !memorial.test(previousReply)) &&
      /\b(?:qua mung|phong bi|tien mung|mung cuoi)\b/.test(learner),
    note: { title: 'Wedding gifts', explanation: 'At many weddings, guests give money in an envelope. If you’re unsure, ask someone close to the couple. For example: “Dạ, cháu gửi chút quà mừng ạ.”' },
    source: { ref: 'Peter Cowan, Viet Nam News, A survival guide for Vietnamese weddings, Gifts (S5)', verified: true } },
];

export function pickCulturalNote(scenarioId: string, context: NoteContext, shown: Set<string>): CulturalNoteDef | null {
  const normalized = { learner: fold(context.learner), previousReply: fold(context.previousReply) };
  return CULTURAL_NOTES.find(note => note.scenarios.includes(scenarioId) && !shown.has(note.id) && note.matches(normalized)) ?? null;
}
