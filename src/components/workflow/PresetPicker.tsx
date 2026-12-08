import { useState } from "react";
import { BookOpen, Check, CircleAlert, Sparkles } from "lucide-react";
import type { ConditionPreset } from "../../services/contracts";
import { formatConditionValue, isSizeKey } from "../../domain/conditionValue";

/**
 * 시험 조건 프리셋 카드 (백엔드 V25)
 * 시험 이름만 알고 조건(주파수 범위·가진 축 등)을 모르는 사용자에게, 조건 칸 바로 위에서 추천 프리셋을 보여 주고
 * '이 조건 적용'으로 칸을 채우게 합니다. 다른 프리셋도 칩으로 골라 볼 수 있습니다.
 * 추천을 받는 중이거나 실패해도 프리셋 목록은 그대로 쓸 수 있어 직접 입력을 막지 않습니다.
 * 추천이 바뀌면 고른 칩을 다시 추천으로 맞추도록, 부모에서 key 로 추천 코드를 넘겨 주세요.
 */
export default function PresetPicker({
  presets,
  recommendedCode,
  reason,
  aiRecommended = false,
  recommending = false,
  recommendError,
  appliedCode,
  applying = false,
  applyError,
  remaining = [],
  onApply,
}: {
  presets: ConditionPreset[];
  /** 추천 프리셋 코드 (없으면 첫 번째 = 가장 일반적인 조건) */
  recommendedCode?: string | null;
  reason?: string | null;
  aiRecommended?: boolean;
  recommending?: boolean;
  recommendError?: string | null;
  /** 지금 칸에 적용된 프리셋 */
  appliedCode?: string | null;
  applying?: boolean;
  applyError?: string | null;
  /** 아직 비어 있는 필수 조건 (conditionRules 의 isRequired 기준, 예: 시료 질량) */
  remaining?: { key: string; label: string }[];
  onApply: (preset: ConditionPreset) => void;
}) {
  const fallback = presets[0]?.code ?? null;
  const recommended = presets.some((p) => p.code === recommendedCode) ? recommendedCode : fallback;
  const [selected, setSelected] = useState<string | null>(appliedCode ?? recommended);
  const current = presets.find((p) => p.code === selected) ?? presets.find((p) => p.code === recommended);
  if (!presets.length || !current) return null;
  const isRecommended = current.code === recommended;
  const applied = appliedCode === current.code;
  // 적용해도 남는 필수 조건 = 비어 있는 필수 조건 중 이 프리셋에 없는 것
  const leftAfter = remaining.filter((r) => !current.conditions.some((c) => c.key === r.key)).map((r) => r.label);
  const hasSize = current.conditions.some((c) => isSizeKey(c.key));
  const badge = isRecommended ? (aiRecommended ? "AI 추천" : current.code === fallback ? "가장 일반적인 조건" : "추천") : null;

  return (
    <section className="preset-card" aria-label="추천 조건">
      <div className="preset-card__head">
        <strong><Sparkles size={14} aria-hidden="true" />추천 조건</strong>
        <small>
          {recommending ? "AI가 시료에 맞는 조건을 고르는 중…"
            : "조건을 잘 모르면 골라서 적용하세요. 적용한 값도 아래에서 고칠 수 있어요."}
        </small>
      </div>

      <div className="preset-card__body" aria-live="polite">
        <div className="preset-card__title">
          <b>{current.name}</b>
          {badge && <span className={`preset-badge${aiRecommended && isRecommended ? " is-ai" : ""}`}>{badge}</span>}
        </div>
        {isRecommended && aiRecommended && reason && <p className="preset-card__reason">{reason}</p>}
        {current.description && <p className="preset-card__desc">{current.description}</p>}
        {current.standardRef && (
          <p className="preset-card__ref"><BookOpen size={12} aria-hidden="true" />참고 규격 {current.standardRef}</p>
        )}
        <ul className="preset-card__values" aria-label="적용하면 채워지는 조건">
          {current.conditions.map((c) => (
            <li key={c.key}><span>{c.label}</span><b>{formatConditionValue(c)}</b></li>
          ))}
        </ul>
        {hasSize && <p className="preset-card__ref">크기는 대략적인 상한(크기 등급)이에요. 적용한 뒤 실제 시료 크기로 고쳐 주세요.</p>}
      </div>

      {presets.length > 1 && (
        <div className="preset-card__chips" role="radiogroup" aria-label="다른 조건 보기">
          {presets.map((p) => (
            <button
              type="button"
              role="radio"
              key={p.code}
              aria-checked={p.code === current.code}
              title={p.description ?? undefined}
              onClick={() => setSelected(p.code)}
            >
              {p.code === appliedCode && <Check size={11} strokeWidth={3} aria-hidden="true" />}
              {p.name}
              {p.code === recommended && aiRecommended && <i>AI</i>}
            </button>
          ))}
        </div>
      )}

      <div className="preset-card__foot">
        <span className={`preset-card__hint${applied && remaining.length ? " is-todo" : ""}`}>
          {applied
            ? remaining.length ? <>이제 <b>{remaining.map((r) => r.label).join(", ")}</b>만 넣으면 돼요.</> : "적용했어요. 아래 값은 그대로 고칠 수 있어요."
            : leftAfter.length ? <>적용하면 <b>{leftAfter.join(", ")}</b>만 직접 넣으면 돼요.</>
              : "적용하면 필수 조건이 모두 채워져요. 값은 아래에서 고칠 수 있어요."}
        </span>
        <button type="button" className="preset-card__apply" disabled={applying} onClick={() => onApply(current)}>
          {applying ? "적용 중…" : applied ? "다시 적용" : "이 조건 적용"}
        </button>
      </div>
      {(recommendError || applyError) && (
        <p className="preset-card__error" role="status">
          <CircleAlert size={12} aria-hidden="true" />{applyError ?? recommendError}
        </p>
      )}
    </section>
  );
}
