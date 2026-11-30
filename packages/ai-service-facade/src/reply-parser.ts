export type Section = 'user_en' | 'vi' | 'en' | 'ui';
export interface Piece { section: Section; text: string }

const OPEN = /^<(user_en|vi|en|ui)>/;
const OPENERS = ['<user_en>', '<vi>', '<en>', '<ui>'];
const SPOKEN_BOUNDARY = /<\/?(?:user_en|vi|en|ui)>/;
const SPOKEN_TAGS = [...OPENERS, ...OPENERS.map(tag => '</' + tag.slice(1))];
const partialOpener = (s: string) => OPENERS.some((o) => o.startsWith(s));
/** Độ dài hậu tố dài nhất của `s` là tiền tố của `closing` (để không cắt giữa thẻ đóng). */
function holdBack(s: string, closing: string): number {
  for (let n = Math.min(closing.length - 1, s.length); n > 0; n--) if (closing.startsWith(s.slice(s.length - n))) return n;
  return 0;
}

/**
 * Tách lời thoại, dịch và block `<ui>…</ui>` tùy chọn; chịu được thẻ bị cắt giữa chunk.
 * Model nhỏ hay lệch định dạng: nếu không có thẻ nào, toàn bộ văn bản được coi là câu trả lời tiếng Việt; chữ nằm ngoài thẻ bị bỏ.
 */
export class ReplyParser {
  viCompleted = 0;
  uiStarted = 0;
  uiCompleted = 0;
  private buf = ''; private section: Section | null = null; private sawTag = false; private fresh = false;

  private emit(out: Piece[], section: Section, text: string) {
    if (this.fresh) { text = text.trimStart(); if (text) this.fresh = false; }
    if (text) out.push({ section, text });
  }

  push(chunk: string): Piece[] {
    const out: Piece[] = [];
    this.buf += chunk;
    for (;;) {
      if (this.section === null) {
        const t = this.buf.trimStart();
        if (!t) return out;
        const m = t.match(OPEN);
        if (m) { this.section = m[1] as Section; if (this.section === 'ui') this.uiStarted++; this.sawTag = true; this.fresh = true; this.buf = t.slice(m[0].length); continue; }
        if (t[0] === '<' && partialOpener(t)) { this.buf = t; return out; }      // chờ thêm để biết có phải thẻ
        if (this.sawTag) { const i = t.indexOf('<', 1); if (i < 0) { this.buf = ''; return out; } this.buf = t.slice(i); continue; } // chữ ngoài thẻ: bỏ
        // Do not commit to plain mode until EOF: some providers prepend prose to tags.
        const opener = t.search(/<(user_en|vi|en|ui)>/);
        if (opener >= 0) { this.buf = t.slice(opener); continue; }
        this.buf = t.slice(-12000); return out; // bounded preamble; tags may arrive in a later chunk

      }
      const closing = `</${this.section}>`;
      const spokenBoundary = this.section === 'ui' ? null : this.buf.match(SPOKEN_BOUNDARY);
      const index = this.section === 'ui' ? this.buf.indexOf(closing) : spokenBoundary?.index ?? -1;
      if (index >= 0) {
        this.emit(out, this.section, this.buf.slice(0, index));
        if (this.section === 'ui') this.uiCompleted++;
        if (this.section === 'vi') this.viCompleted++;
        // An opener following unclosed dialogue starts its own section.
        // Inside UI, only the matching closer is a boundary.
        const boundary = spokenBoundary?.[0] ?? closing;
        this.buf = this.buf.slice(index + (boundary.startsWith('</') ? boundary.length : 0));
        this.section = null;
        continue;
      }
      const keep = this.section === 'ui' ? holdBack(this.buf, closing) :
        Math.max(...SPOKEN_TAGS.map(tag => holdBack(this.buf, tag)));
      this.emit(out, this.section, this.buf.slice(0, this.buf.length - keep)); this.buf = this.buf.slice(this.buf.length - keep);
      return out;
    }
  }
  /** Gọi khi luồng kết thúc: xả phần còn lại (thẻ đóng bị thiếu vẫn lấy được nội dung). */
  end(): Piece[] {
    const out: Piece[] = [];
    if (this.section) this.emit(out, this.section, this.buf);
    else if (!this.sawTag) this.emit(out, 'vi', this.buf);
    this.buf = ''; return out;
  }
}
