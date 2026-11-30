import type { AddressContext, AddressRule, AddressingResult, AgeRange } from './types.ts';

const REGIONAL = 'Usage may vary by region/family.';
const FALLBACK_QUESTION = 'Bạn đang nói chuyện với ai? Nếu biết, họ muốn được gọi thế nào và khoảng bao nhiêu tuổi so với bạn?';
const ASK_PREFERENCE = 'Xin phép hỏi, tôi nên xưng hô thế nào cho tiện ạ?';

// ĐỀ XUẤT (chưa kiểm chứng): ước lượng tuổi giữa của khoảng và ngưỡng chênh lệch.
const RANGE_MID: Record<AgeRange, number> = { under20: 17, '20-35': 28, '35-50': 43, over50: 60 };

export function deriveRelativeAge(learnerAge: number, range: AgeRange): string {
  const d = RANGE_MID[range] - learnerAge;
  if (d >= 20) return 'much_older';
  if (d >= 8) return 'older';
  if (d >= 3) return 'slightly_older';
  if (d >= -2) return 'similar';
  if (d >= -12) return 'younger';
  return 'much_younger';
}

function matches(rule: AddressRule, ctx: AddressContext, relativeAge: string): boolean {
  const w = rule.when;
  if (w.relationship && !w.relationship.includes(ctx.relationship ?? 'unknown')) return false;
  if (w.counterpartGender && !w.counterpartGender.includes(ctx.counterpart.gender ?? 'unknown')) return false;
  if (w.requireExplicitRelativeAge && (!ctx.counterpart.relativeAge || ctx.counterpart.relativeAge === 'unknown')) return false;
  if (w.relativeAge && !w.relativeAge.includes(relativeAge)) return false;
  return true;
}

/** Hàm thuần, tất định, không gọi LLM. Rule đầu tiên khớp thắng. */
export function resolveAddressTerms(ctx: AddressContext, rules: AddressRule[]): AddressingResult {
  let relativeAge = ctx.counterpart.relativeAge ?? 'unknown';
  let inferredAge = false;
  if (relativeAge === 'unknown' && ctx.learner.age !== undefined && ctx.counterpart.ageRange) {
    relativeAge = deriveRelativeAge(ctx.learner.age, ctx.counterpart.ageRange);
    inferredAge = true;
  }
  const rule = rules.find((r) => matches(r, ctx, relativeAge));
  if (!rule) {
    return {
      mode: 'clarify', callTerm: null, selfTerm: null, alternatives: [],
      clarifyQuestion: FALLBACK_QUESTION,
      reason: 'Not enough information to choose address terms.',
      openingExample: ASK_PREFERENCE,
      assumptions: [], regionalNote: REGIONAL, ruleId: 'FALLBACK-CLARIFY', sourceStatus: 'verified',
    };
  }
  const r = rule.result;
  const assumptions: string[] = [];
  if (inferredAge && rule.when.relativeAge) {
    assumptions.push('Relative age is an estimate for this practice scene. Follow how the person introduces themselves if available.');
  }
  let selfTerm: string | null = r.selfTerm ?? null;
  let alternatives = [...(r.alternatives ?? [])];

  if (selfTerm === '@byLearnerGender') {
    const g = ctx.learner.gender ?? 'unknown';
    if (g === 'male') selfTerm = 'anh';
    else if (g === 'female') selfTerm = 'chị';
    else {
      selfTerm = null;
      alternatives = ['anh', 'chị'];
      assumptions.push('Learner gender not provided: no self-term is assumed; use a sentence without one.');
    }
  }
  if (r.mode === 'conditional' && relativeAge === 'unknown') {
    assumptions.push('Age of the other person not provided: result depends on how old they are.');
  }
  return {
    mode: r.mode, callTerm: r.callTerm ?? null, selfTerm, alternatives,
    openingExample: r.openingExample, clarifyQuestion: r.clarifyQuestion,
    reason: rule.reason, assumptions, regionalNote: REGIONAL,
    ruleId: rule.id, sourceStatus: rule.source.status,
  };
}
