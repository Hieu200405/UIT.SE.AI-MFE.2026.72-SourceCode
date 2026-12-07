import { copyVi } from './copyVi';
import React, { useState } from 'react';
import type { AddressCardData, CulturalNoteData, UICardSpec, FormInteraction } from '@app/shared-types';
import { ScenarioForm } from './ScenarioForm';
import { Icon } from './Icons';
import type { ChatItem, Suggestion } from '@app/chat-state';

export function AddressCard({ data }: { data: AddressCardData }) {
  return (
    <div data-testid="card-address" className="chat:ml-auto chat:w-full chat:max-w-md chat:rounded-2xl chat:border chat:border-blue-200 chat:bg-blue-50 chat:p-3 chat:text-blue-900">
      <div className="chat:mb-2 chat:flex chat:items-center chat:gap-2 chat:text-sm chat:font-semibold"><Icon name="speech" size={16} />Cách xưng hô</div>
      <div className="chat:text-xs chat:font-semibold">Bạn đã nói</div>
      <div className="chat:mb-2 chat:text-sm chat:line-through">{data.originalText}</div>
      <div className="chat:text-xs chat:font-semibold">Đề xuất</div>
      <div data-testid="address-suggested" className="chat:mb-2 chat:rounded-lg chat:border chat:border-blue-200 chat:bg-white chat:px-3 chat:py-2 chat:font-semibold">{data.suggestedText}</div>
      <p className="chat:text-sm"><strong>Lý do:</strong> {copyVi(data.explanation)}</p>
      {data.assumptions?.map((a) => <p key={a} data-testid="address-assumption" className="chat:mt-1 chat:text-xs">Giả định: {copyVi(a)}</p>)}
      <p className="chat:mt-1 chat:text-xs chat:text-blue-700">Cách dùng có thể khác nhau theo vùng và gia đình.</p>
    </div>
  );
}

export function CulturalNoteCard({ data }: { data: CulturalNoteData }) {
  const [open, setOpen] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 768px)').matches : true));
  return (
    <div data-testid="card-cultural" className="chat:w-full chat:max-w-md chat:rounded-2xl chat:border chat:border-amber-200 chat:bg-amber-50 chat:p-3 chat:text-amber-900">
      <button className="chat:flex chat:w-full chat:items-center chat:gap-2 chat:text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="bulb" size={16} /><span className="chat:text-sm chat:font-semibold">{open ? 'Ghi chú văn hóa' : copyVi(data.title)}</span>
        {!data.verified && <span data-testid="sample-badge" className="chat:ml-auto chat:rounded-full chat:bg-amber-200 chat:px-2 chat:text-xs chat:font-medium">Nội dung mẫu</span>}
        <Icon name="chevron" size={16} className={(data.verified ? 'chat:ml-auto ' : '') + (open ? 'chat:rotate-180' : '')} />
      </button>
      {open && (<><div className="chat:mt-2 chat:font-semibold">{copyVi(data.title)}</div><p className="chat:text-sm">{copyVi(data.explanation)}</p></>)}
    </div>
  );
}

export function renderCard(card: UICardSpec, form?: { disabled: boolean; submitted: boolean; onSubmit: (value: FormInteraction, summary: string) => void }): React.ReactNode {
  // UI registry đóng (Constitution #11): loại lạ đã bị client lọc, đây là lớp phòng thủ cuối.
  switch (card.type) {
    case 'scenario_form': return form ? <ScenarioForm data={card.data} {...form} /> : null;
    case 'address': return <AddressCard data={card.data} />;
    case 'cultural_note': return <CulturalNoteCard data={card.data} />;
    default: return null; // reply_suggestion hiển thị ở dải gợi ý, không nằm trong luồng tin nhắn
  }
}

export function ClarifyCard({ item, disabled, onPick }: { item: Extract<ChatItem, { kind: 'clarify' }>; disabled: boolean; onPick: (text: string) => void }) {
  return (
    <div data-testid="card-clarify" className="chat:w-full chat:max-w-md chat:rounded-2xl chat:bg-blue-50 chat:p-3 chat:text-blue-900">
      <div className="chat:text-sm chat:font-semibold">Câu hỏi làm rõ</div>
      <p className="chat:text-sm">{item.question}</p>
      {!item.answered && (
        <div className="chat:mt-2 chat:flex chat:flex-wrap chat:gap-2">
          {item.options.map((o) => (
            <button key={copyVi(o)} disabled={disabled} onClick={() => onPick(o)} className="chat:rounded-full chat:border chat:border-teal-700 chat:px-3 chat:py-1 chat:text-sm chat:font-semibold chat:text-teal-700 chat:disabled:opacity-50">{copyVi(o)}</button>))}
        </div>)}
      {item.assumptions.map((a) => <p key={a} className="chat:mt-2 chat:text-xs">Giả định tạm thời: {copyVi(a)}</p>)}
    </div>
  );
}

export function SuggestionsStrip({ suggestions, onPick }: { suggestions: Suggestion[]; onPick: (s: Suggestion) => void }) {
  return (
    <div data-testid="suggestions" className="chat:rounded-2xl chat:border chat:border-green-200 chat:bg-green-50 chat:p-3">
      <div className="chat:mb-2 chat:flex chat:items-center chat:gap-1 chat:text-sm chat:font-semibold chat:text-green-900"><Icon name="check" size={14} />Gợi ý trả lời</div>
      <div className="chat:flex chat:gap-2 chat:overflow-x-auto">
        {suggestions.map((s) => (
          <button key={s.text} onClick={() => onPick(s)} className="chat:min-w-48 chat:flex-1 chat:rounded-lg chat:border chat:border-green-200 chat:bg-white chat:px-3 chat:py-2 chat:text-left">
            <div className="chat:text-sm chat:font-semibold chat:text-green-900">{s.text}</div>
            <div className="chat:text-xs chat:text-stone-500">{s.translation}</div>
          </button>))}
      </div>
    </div>
  );
}

export function ErrorBanner({ message, retryable, onRetry }: { message: string; retryable: boolean; onRetry: () => void }) {
  return (
    <div role="alert" data-testid="chat-error" className="chat:rounded-2xl chat:bg-red-50 chat:p-3 chat:text-red-900">
      <div className="chat:flex chat:items-center chat:gap-2 chat:font-semibold"><Icon name="alert" size={16} />Phản hồi bị gián đoạn</div>
      <p className="chat:text-sm">{message.startsWith('No data from the server') ? 'Máy chủ phản hồi quá chậm.' : 'Chưa nhận được phản hồi đầy đủ.'}</p>
      <div className="chat:mt-2 chat:flex chat:items-center chat:gap-3">
        {retryable && <button onClick={onRetry} className="chat:inline-flex chat:items-center chat:gap-1 chat:rounded-lg chat:bg-teal-700 chat:px-3 chat:py-1 chat:text-white"><Icon name="refresh" size={14} />Thử lại</button>}
        <span className="chat:text-xs">Hoặc nhập tin nhắn mới</span>
      </div>
    </div>
  );
}
