/**
 * 시험 조건 값 표시와 '모름' 선택지 (프리셋 카드·AI 간편 의뢰·조건 편집이 같이 씀)
 * - 백엔드 V26: 20개 시험유형 모두 프리셋이 있어 77 GHz(76000000000 Hz) 같은 큰 값, 0.0001 mm 같은 작은 소수가 옴
 * - fixture_mass 는 선택 조건이 됐고, 모르면 status=MISSING + note("모름 · 기관 고정구 사용")로 저장
 */

interface ValueLike {
  value?: number | null;
  min?: number | null;
  max?: number | null;
  valueText?: string | null;
  unit?: string | null;
}

/** 천 단위 쉼표, 작은 소수는 자르지 않음 (기본 toLocaleString 은 소수 셋째 자리에서 잘라 0.0001 → 0) */
export const formatNumber = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 6 });

const HZ_STEPS: [number, string][] = [[1e9, "GHz"], [1e6, "MHz"], [1e3, "kHz"]];

/** Hz 값은 모든 숫자가 1 이상이 되는 가장 큰 단위로 (예: 76000000000~81000000000 Hz → 76~81 GHz, 10~1000 Hz 는 그대로) */
function scale(nums: number[], unit: string | null | undefined): { nums: number[]; unit: string } {
  if (unit !== "Hz") return { nums, unit: unit ?? "" };
  const smallest = Math.min(...nums.map(Math.abs));
  const step = HZ_STEPS.find(([f]) => smallest >= f);
  return step ? { nums: nums.map((n) => n / step[0]), unit: step[1] } : { nums, unit };
}

/** 조건 값 한 줄 (예: "10~500 Hz", "76~81 GHz", "0.0001 mm", "X·Y·Z 3축"). 값이 없으면 빈 글 */
export function formatConditionValue(c: ValueLike) {
  const nums = c.min != null && c.max != null ? [c.min, c.max] : c.value != null ? [c.value] : null;
  if (!nums) return c.valueText ?? "";
  const s = scale(nums, c.unit);
  return `${s.nums.map(formatNumber).join("~")}${s.unit ? ` ${s.unit}` : ""}`;
}

/** Hz 를 kHz·MHz·GHz 로 바꿔 보여 줄 만큼 큰지 — 입력 칸 아래 보조 표시용 */
export const needsScaledHint = (c: ValueLike) =>
  c.unit === "Hz" && [c.value, c.min, c.max].some((n) => n != null && Math.abs(n) >= 1e3);

/** 프리셋의 '크기 등급' 키 (대략적인 상한이라 실제 크기로 고쳐 써야 함) */
export const isSizeKey = (key: string) => /_size_[xyz]$/.test(key);

/** '모름'을 고를 수 있는 선택 조건. 고르면 값 없이 status=MISSING + note 로 저장 */
export const UNKNOWN_OPTIONS: Record<string, { label: string; note: string; hint: string }> = {
  fixture_mass: {
    label: "모름 · 기관 고정구 사용",
    note: "모름 · 기관 고정구 사용",
    hint: "처음이면 대부분 시험기관 고정구를 써요. 모르면 체크하세요.",
  },
};

/** 이 조건에 '모름' 선택지를 보여 줄지 — 서버가 필수로 주는 동안(V26 배포 전)은 보이지 않음 */
export const unknownOption = (rule: { conditionKey: string; isRequired: boolean }) =>
  rule.isRequired ? null : UNKNOWN_OPTIONS[rule.conditionKey] ?? null;

/** 저장된 조건이 '모름'으로 저장된 것인지 */
export const isUnknownCondition = (c: { key?: string; status?: string; note?: string | null } | undefined) =>
  !!c?.key && c.status === "MISSING" && !!UNKNOWN_OPTIONS[c.key] && c.note === UNKNOWN_OPTIONS[c.key].note;
