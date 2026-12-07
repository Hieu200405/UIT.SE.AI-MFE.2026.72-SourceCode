import React, { useRef, useState } from 'react';
import { scenarioFieldUsesArray, validScenarioFieldValue } from '@app/shared-types';
import type { FormInteraction, FormValue, ScenarioField, ScenarioFormData } from '@app/shared-types';
import { Icon } from './Icons';

const purposeCopy = {
  clarify: { eyebrow: 'Bổ sung ngữ cảnh', icon: 'bulb', caption: 'Giúp Cu Tít hiểu điều bạn quan tâm.' },
  compare: { eyebrow: 'Xem các lựa chọn', icon: 'document', caption: 'So sánh chi tiết rồi chọn phương án.' },
  prepare: { eyebrow: 'Chọn theo nhu cầu', icon: 'document', caption: 'Chọn điều bạn muốn đưa vào hội thoại.' },
  practice: { eyebrow: 'Thử nói theo cách của bạn', icon: 'speech', caption: 'Lựa chọn của bạn sẽ định hướng lượt luyện tiếp theo.' },
  review: { eyebrow: 'Kiểm tra chi tiết', icon: 'check', caption: 'Xem lại nội dung trước khi gửi.' },
};
const filled = (value: FormValue) => Array.isArray(value) ? value.length > 0 : Boolean(value.trim());
const display = (field: ScenarioField, value: FormValue) => Array.isArray(value) ? value.join(field.kind === 'compose' ? ' ' : field.kind === 'sequence' ? ' → ' : ', ') : value + (value && field.kind === 'number' && field.unit ? ` ${field.unit}` : '');
// Native number inputs accept .5, leading zeros and exponents. Keep editing untouched,
// then encode a finite value as a decimal string for the strict Facade contract.
const canonicalNumber = (raw: string): string => {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(Number(raw))) return raw;
  const number = Number(raw), sign = number < 0 ? '-' : '';
  const [mantissa, exponent] = String(Math.abs(number)).split('e');
  if (exponent === undefined) return sign + mantissa;
  const [integer, fraction = ''] = mantissa.split('.'), digits = integer + fraction;
  const at = integer.length + Number(exponent);
  return sign + (at <= 0 ? '0.' + '0'.repeat(-at) + digits : at >= digits.length ? digits + '0'.repeat(at - digits.length) : digits.slice(0, at) + '.' + digits.slice(at));
};

export function ScenarioForm({ data, disabled, submitted, onSubmit }: {
  data: ScenarioFormData; disabled: boolean; submitted: boolean;
  onSubmit: (interaction: FormInteraction, summary: string) => void;
}) {
  const [values, setValues] = useState<Record<string, FormValue>>(() => Object.fromEntries(data.fields.map(f => [f.id,
    f.kind === 'sequence' ? [...f.options!] : scenarioFieldUsesArray(f.kind) ? [] : f.draft ?? ''])));
  const sent = useRef(false);
  const [error, setError] = useState('');
  const change = (key: string, value: FormValue) => { setValues(v => ({ ...v, [key]: value })); setError(''); };
  const answers = data.fields.filter(f => filled(values[f.id]));
  const closed = submitted || sent.current;
  const purpose = data.purpose ?? (data.fields.some(f => f.presentation === 'comparison') ? 'compare' : undefined);
  const copy = purpose ? purposeCopy[purpose] : { eyebrow: 'Lựa chọn tiếp theo', icon: 'speech', caption: 'Bạn cũng có thể trả lời bằng lời của mình' };
  const choice = (field: ScenarioField, option: string) => {
    if (field.kind !== 'multi_choice') { change(field.id, option); return; }
    const selected = values[field.id] as string[];
    change(field.id, selected.includes(option) ? selected.filter(v => v !== option) : [...selected, option]);
  };
  const stepNumber = (field: ScenarioField, direction: number) => {
    const raw = values[field.id] as string;
    const next = raw === '' || !Number.isFinite(Number(raw)) ? field.min! : field.min! + (Math.round((Number(raw) - field.min!) / field.step!) + direction) * field.step!;
    if (next >= field.min! - 1e-9 && next <= field.max! + 1e-9) change(field.id, String(Number(next.toFixed(12))));
  };
  if (closed) return <div data-testid="scenario-form" className="chat:agent-receipt">
    <details>
      <summary className="chat:receipt-toggle">
        <span className="chat:receipt-icon" aria-hidden="true"><Icon name={sent.current ? 'check' : 'speech'} size={15} /></span>
        <span className="chat:receipt-copy"><span className="chat:receipt-title">{data.title}</span><span className="chat:receipt-value">{sent.current ? answers.map(f => display(f, values[f.id])).join(' · ') || 'Đã gửi câu trả lời' : 'Đã tiếp tục trong hội thoại'}</span></span>
        <span className="chat:receipt-status">{sent.current ? 'Đã gửi' : 'Đã đóng'}</span><span className="chat:receipt-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div className="chat:receipt-detail">
        <p>{sent.current ? 'Cu Tít đã nhận câu trả lời. Nếu phản hồi bị gián đoạn, hãy bấm Thử lại.' : 'Tin nhắn sau của bạn đã thay thế câu hỏi này.'}</p>
        {sent.current && <dl>{answers.map(f => <div key={f.id} className="chat:receipt-row"><dt>{f.label}</dt><dd>{display(f, values[f.id])}</dd></div>)}</dl>}
        <p className="chat:mt-2">Nếu muốn thay đổi, hãy nói với Cu Tít trong hội thoại.</p>
      </div>
    </details>
  </div>;
  return <form data-testid="scenario-form" data-purpose={purpose} aria-label={data.title} className="chat:agent-form" onSubmit={e => {
    e.preventDefault();
    if (disabled || submitted || sent.current) return;
    const canonicalValues = Object.fromEntries(data.fields.map(f => [f.id, f.kind === 'number' ? canonicalNumber(values[f.id] as string) : values[f.id]]));
    setValues(canonicalValues);
    const invalid = data.fields.find(f => !validScenarioFieldValue(f, canonicalValues[f.id]));
    if (invalid) { setError(`Kiểm tra mục ${invalid.label.toLocaleLowerCase('vi-VN')} trước khi tiếp tục.`); return; }
    sent.current = true;
    onSubmit({ formId: data.formId, values: canonicalValues }, `${data.title}: ` + data.fields.filter(f => filled(canonicalValues[f.id])).map(f => `${f.label}: ${display(f, canonicalValues[f.id])}`).join(' · '));
  }}>
    <div className="chat:form-heading"><span className="chat:form-mark" aria-hidden="true"><Icon name={copy.icon} size={20} /></span><div><div className="chat:form-eyebrow">{copy.eyebrow}</div><h3 className="chat:form-title">{data.title}</h3></div></div>
    <p className="chat:form-description">{data.description}</p>
    {data.summary && <div className="chat:decision-summary"><div className="chat:summary-label">Tóm tắt hội thoại</div><dl>{data.summary.map(row => <div key={row.label} className="chat:summary-row"><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></div>}
    <fieldset disabled={disabled} className="chat:form-fields">
      {data.fields.map(field => {
        const label = field.label + (field.required ? ' *' : ' (không bắt buộc)');
        const inputId = `${data.formId}-${field.id}`;
        const helpId = `${inputId}-help`;
        const invalid = Boolean(error && !validScenarioFieldValue(field, values[field.id]));
        if (field.kind === 'compose' || field.kind === 'sequence') {
          const sequence = field.kind === 'sequence';
          const order = values[field.id] as string[];
          const move = (index: number, offset: number) => {
            const next = [...order];
            [next[index], next[index + offset]] = [next[index + offset], next[index]];
            change(field.id, next);
          };
          return <fieldset key={field.id} data-practice-kind={field.kind} className="chat:practice-field" aria-describedby={helpId} aria-invalid={invalid || undefined}>
            <legend className="chat:field-label">{label}</legend>
            <p id={helpId} className="chat:field-help">{field.helpText ?? (sequence ? 'Đưa các mục lên hoặc xuống để sắp xếp.' : 'Thêm ít nhất hai cụm từ rồi sắp xếp theo thứ tự.')}</p>
            {!sequence && <div className="chat:phrase-bank">{field.options!.map(option =>
              <button type="button" key={option} disabled={order.includes(option)} onClick={() => change(field.id, [...order, option])}>{option}</button>)}</div>}
            {sequence && !field.required && <div className="chat:phrase-bank">
              <button type="button" onClick={() => change(field.id, order.length ? [] : [...field.options!])}>{order.length ? 'Bỏ qua sắp xếp' : 'Khôi phục thứ tự'}</button>
            </div>}
            <ol className="chat:practice-order" aria-label={sequence ? 'Thứ tự hiện tại' : 'Các phần câu của bạn'}>
              {order.map((option, index) => <li key={option}>
                <span>{option}</span><div className="chat:practice-actions">
                  <button type="button" aria-label={`Đưa ${option} lên trước`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                  <button type="button" aria-label={`Đưa ${option} xuống sau`} disabled={index === order.length - 1} onClick={() => move(index, 1)}>↓</button>
                  {!sequence && <button type="button" aria-label={`Bỏ ${option}`} onClick={() => change(field.id, order.filter(item => item !== option))}>×</button>}
                </div>
              </li>)}
            </ol>
          </fieldset>;
        }
        if (field.kind === 'revise') return <div key={field.id} data-practice-kind="revise" className="chat:practice-field">
          <label htmlFor={inputId} className="chat:field-label">{label}</label>
          <p id={helpId} className="chat:field-help">{field.helpText ?? 'Chỉnh câu nháp hoặc chọn một gợi ý rồi sửa theo ý bạn.'}</p>
          <textarea id={inputId} className="chat:field-input" rows={3} maxLength={300} required={field.required} value={values[field.id] as string}
            aria-describedby={helpId} aria-invalid={invalid || undefined} onChange={e => change(field.id, e.target.value)} />
          <div className="chat:phrase-bank" aria-label="Gợi ý chỉnh câu">{field.suggestions!.map(suggestion =>
            <button type="button" key={suggestion} onClick={() => change(field.id, suggestion)}>{suggestion}</button>)}</div>
        </div>;
        if (field.kind === 'choice' || field.kind === 'multi_choice') {
          const multiple = field.kind === 'multi_choice';
          const selected = multiple ? values[field.id] as string[] : [values[field.id] as string];
          const min = Math.max(field.required ? 1 : 0, field.minSelections ?? 0), max = field.maxSelections ?? field.options!.length;
          return <fieldset key={field.id} data-min-selections={multiple ? min : undefined} className="chat:choice-field" aria-describedby={helpId} aria-invalid={invalid || undefined}>
            <legend className="chat:field-label">{label}</legend>
            <div id={helpId} className="chat:field-help">
              {field.helpText && <p>{field.helpText}</p>}
              {multiple && <div className="chat:multi-guidance"><span>{min === max ? `Chọn ${min}` : min > 0 ? `Chọn ${min}–${max}` : `Chọn tối đa ${max}`}{!field.required ? ', hoặc bỏ qua' : ''}</span><span aria-live="polite">Đã chọn {selected.length}</span></div>}
            </div>
            {field.presentation === 'comparison' && <p className="chat:comparison-hint">So sánh chi tiết rồi chọn phương án phù hợp.</p>}
            <div className={field.presentation === 'compact' ? 'chat:compact-choices' : field.presentation === 'comparison' ? 'chat:comparison-grid' : 'chat:choice-grid'}>{field.options?.map((option, index) => {
              const detail = field.optionDetails?.find(d => d.option === option), checked = selected.includes(option);
              return <label key={option} className={'chat:choice-card ' + (multiple ? 'chat:multi-card ' : '') + (checked ? 'chat:choice-selected' : '')}>
                <input type={multiple ? 'checkbox' : 'radio'} name={inputId} value={option} aria-label={option} aria-describedby={detail ? `${inputId}-${index}-detail` : undefined} checked={checked} required={!multiple && field.required} disabled={multiple && !checked && selected.length >= max} onChange={() => choice(field, option)} className="chat:choice-input" />
                <span className="chat:choice-number" aria-hidden="true">{detail?.icon ? <Icon name={detail.icon} size={25} /> : String(index + 1).padStart(2, '0')}</span>
                <span className="chat:choice-text">{option}</span>
                {detail && <span id={`${inputId}-${index}-detail`} className="chat:choice-description">{detail.description}</span>}
                {detail?.badge && <span className="chat:choice-badge">{detail.badge}</span>}
                {detail?.facts && <span className="chat:option-facts">{detail.facts.map(fact => <span key={fact.label} className="chat:option-fact"><span className="chat:fact-label">{fact.label}</span><span className="chat:fact-value">{fact.value}</span></span>)}</span>}
                {field.presentation === 'comparison' && <span className="chat:comparison-action">{checked ? 'Đã chọn' : 'Chọn phương án này'}</span>}
                <span className="chat:choice-indicator" aria-hidden="true">{checked ? '✓' : ''}</span>
              </label>;
            })}</div>
          </fieldset>;
        }
        const value = values[field.id] as string;
        return <div key={field.id} className="chat:form-field">
          <label htmlFor={inputId} className="chat:field-label">{label}</label>
          {field.helpText && <p id={helpId} className="chat:field-help">{field.helpText}</p>}
          {field.kind === 'number' ? <div className="chat:number-control">
            <button type="button" aria-label={`Giảm ${field.label}`} className="chat:number-step" disabled={!value || Number(value) - field.step! < field.min! - 1e-9} onClick={() => stepNumber(field, -1)}>−</button>
            <div className="chat:number-value"><input id={inputId} type="number" inputMode="decimal" min={field.min} max={field.max} step={field.step} data-unit={field.unit} value={value} required={field.required} placeholder="—" aria-describedby={[field.helpText ? helpId : '', `${inputId}-range`].filter(Boolean).join(' ')} aria-invalid={invalid || undefined} onChange={e => change(field.id, e.target.value)} onBlur={e => change(field.id, canonicalNumber(e.target.value))} className="chat:number-input" />{field.unit && <span className="chat:number-unit">{field.unit}</span>}</div>
            <button type="button" aria-label={`Tăng ${field.label}`} className="chat:number-step" disabled={Boolean(value) && Number(value) + field.step! > field.max! + 1e-9} onClick={() => stepNumber(field, 1)}>+</button>
            <span id={`${inputId}-range`} className="chat:number-range">{field.min}–{field.max}{field.unit ? ` ${field.unit}` : ''} · bước {field.step}</span>
          </div> : field.kind === 'select' ? <select id={inputId} className="chat:field-input" value={value} required={field.required} aria-describedby={field.helpText ? helpId : undefined} onChange={e => change(field.id, e.target.value)}><option value="">Chọn một phương án</option>{field.options?.map(o => <option key={o} value={o}>{o}</option>)}</select> : field.kind === 'textarea' ? <textarea id={inputId} className="chat:field-input" placeholder="Thêm một chút ngữ cảnh…" rows={3} maxLength={300} required={field.required} value={value} aria-describedby={field.helpText ? helpId : undefined} onChange={e => change(field.id, e.target.value)} /> : <input id={inputId} className="chat:field-input" placeholder="Câu trả lời của bạn…" maxLength={300} required={field.required} value={value} aria-describedby={field.helpText ? helpId : undefined} onChange={e => change(field.id, e.target.value)} />}
        </div>;
      })}
      {error && <p role="alert" className="chat:text-sm chat:text-red-700">{error}</p>}
      {answers.length > 0 && <div className="chat:selection-preview" data-testid="selection-preview" aria-live="polite" aria-atomic="true"><span className="chat:selection-heading">Lựa chọn của bạn · Chưa gửi</span><span>{answers.map(f => `${f.label}: ${display(f, values[f.id])}`).join(' · ')}</span></div>}
      <div className="chat:form-footer"><span className="chat:form-caption">{disabled ? 'Đang chờ Cu Tít…' : copy.caption}</span><button type="submit" className="chat:form-submit">{data.submitLabel}<span aria-hidden="true">→</span></button></div>
    </fieldset>
  </form>;
}
