import { useEffect, useRef, useState } from "react";
import { Button, Panel } from "../ui/index";
import ApiState from "../ui/ApiState";
import { useApiQuery } from "../../hooks/useApiQuery";
import { useAction } from "../../hooks/useAction";
import { requirementService } from "../../services/requirementService";
import { catalogService } from "../../services/catalogService";
import ConditionEditor from "./ConditionEditor";
import PresetPicker from "./PresetPicker";
import { Feedback } from "./Feedback";
import type { ConditionPreset, MatchRun, PresetRecommendation, Requirement, RequirementCondition } from "../../services/contracts";
import type { RequirementAnalysis } from "../../services/requirementService";

export default function RequirementWorkbench({
  requirementId,
  onMatched,
  onSaved,
  idPrefix = "",
}: {
  requirementId: number;
  onMatched?: (matchRun: MatchRun) => void;
  onSaved?: (requirement: Requirement) => void;
  idPrefix?: string;
}) {
  const query = useApiQuery(
    (signal) => requirementService.get(requirementId, signal),
    `requirement:${requirementId}`,
    Boolean(requirementId),
  );
  const rules = useApiQuery(
    (signal) => catalogService.testType(query.data.testTypeCode, signal),
    `test-type:${query.data?.testTypeCode}`,
    Boolean(query.data?.testTypeCode),
  );
  const [edited, setEdited] = useState<RequirementCondition[] | null>(null),
    [analysis, setAnalysis] = useState<RequirementAnalysis | null>(null),
    action = useAction();
  // 조건 프리셋 (백엔드 V25): 프리셋이 있는 시험이면 한 번 AI 추천을 받고, 적용은 서버에 넣은 뒤 프리셋 키만 화면에 반영
  const recommender = useAction(),
    applier = useAction(),
    [rec, setRec] = useState<PresetRecommendation | null>(null),
    [appliedCode, setAppliedCode] = useState<string | null>(null),
    recFor = useRef<number | null>(null);
  const presets = rules.data?.presets ?? [],
    recommend = recommender.run;
  useEffect(() => {
    if (!presets.length || !query.data || recFor.current === requirementId) return;
    recFor.current = requirementId;
    void recommend(async (signal) =>
      setRec(await requirementService.recommendPreset(requirementId, signal)),
    );
  }, [presets.length, query.data, requirementId, recommend]);
  const data = query.data,
    conditions = edited ?? data?.conditions ?? [];
  if (query.loading || query.error || rules.loading || rules.error)
    return (
      <ApiState
        loading={query.loading || rules.loading}
        error={query.error ?? rules.error}
        onRetry={() => {
          query.reload();
          rules.reload();
        }}
      />
    );
  if (!data) return null;
  const save = async (signal) => {
    await requirementService.update(
      data.id,
      {
        title: data.title,
        purpose: data.purpose,
        sampleName: data.sampleName,
        sampleQuantity: data.sampleQuantity,
      },
      signal,
    );
    const saved = await requirementService.conditions(
      data.id,
      conditions,
      signal,
    );
    setEdited(saved.conditions);
    const result = await requirementService.analyze(data.id, signal);
    setAnalysis(result);
    onSaved?.(saved);
    return result;
  };
  const applyPreset = (preset: ConditionPreset) =>
    applier.run(async (signal) => {
      const saved = await requirementService.applyPreset(data.id, preset.code, signal);
      const keys = new Set(preset.conditions.map((c) => c.key));
      // 서버는 프리셋 키만 덮어씀 → 화면에서 고치던 다른 조건은 그대로 둠
      setEdited((prev) => [
        ...(prev ?? data.conditions).filter((c) => !keys.has(c.key)),
        ...saved.conditions.filter((c) => keys.has(c.key)),
      ]);
      setAppliedCode(preset.code);
    });
  const remaining = (rules.data?.conditionRules ?? [])
    .filter((r) => r.isRequired)
    .filter((r) => {
      const c = conditions.find((x) => x.key === r.conditionKey);
      return !c || (r.valueType === "RANGE" ? c.min == null || c.max == null : r.valueType === "TEXT" ? !c.valueText?.trim() : c.value == null);
    })
    .map((r) => ({ key: r.conditionKey, label: r.label }));
  return (
    <Panel
      title="시험조건 확인·보완"
      description="입력하지 않은 조건은 미확인으로 남습니다. 실제 분석·시험 적합성 보장이 아닙니다."
    >
      <p className="field-hint">
        {rules.data?.nameKo} · 조건 #{data.id} ·{" "}
        {data.purpose || "목적 확인 필요"}
      </p>
      {presets.length > 0 && (
        <PresetPicker
          key={rec?.presetCode ?? ""}
          presets={presets}
          recommendedCode={rec?.presetCode}
          reason={rec?.reason}
          aiRecommended={rec?.aiRecommended}
          recommending={recommender.busy}
          recommendError={recommender.error ? "AI 추천을 받지 못했어요. 아래 조건 중에서 골라도 돼요." : null}
          appliedCode={appliedCode}
          applying={applier.busy || action.busy}
          applyError={
            applier.error
              ? applier.error.code === "REQUEST_INVALID_STATUS"
                ? "작성 중인 시험조건에만 적용할 수 있어요. 조건을 직접 고쳐 주세요."
                : applier.error.message || "적용하지 못했어요. 조건을 직접 넣어도 돼요."
              : null
          }
          remaining={remaining}
          onApply={(p) => void applyPreset(p)}
        />
      )}
      <ConditionEditor
        idPrefix={idPrefix}
        rules={rules.data?.conditionRules ?? []}
        conditions={conditions}
        onChange={setEdited}
        disabled={action.busy}
      />
      {analysis && (
        <div className="content-note" role="status">
          <span>
            {analysis.readyForMatching
              ? "필수 조건이 확인되었습니다. 장비별 사양을 비교할 수 있습니다."
              : `추가 확인 필요: ${[...analysis.missing, ...analysis.unconfirmed].map((c) => c.label).join(", ")}`}
            <br />
            {analysis.missing.map((c) => c.question).join(" ")}
          </span>
        </div>
      )}
      <Feedback action={action} />
      <div className="form-actions">
        <Button
          variant="secondary"
          disabled={action.busy}
          onClick={() =>
            action.run(save, "조건을 저장하고 누락 항목을 확인했습니다.")
          }
        >
          조건 저장·분석
        </Button>
        {onMatched && (
          <Button
            disabled={action.busy}
            onClick={() =>
              action.run(async (signal) => {
                const result = await save(signal);
                if (!result.readyForMatching) return;
                const match = await requirementService.match(
                  data.id,
                  {},
                  signal,
                );
                onMatched(match);
              })
            }
          >
            적합 장비 추천
          </Button>
        )}
      </div>
    </Panel>
  );
}
