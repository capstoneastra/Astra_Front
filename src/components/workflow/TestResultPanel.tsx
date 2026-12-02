import { useEffect, useRef, useState } from "react";
import { invalidateData } from "../../api/cache";
import { CheckCircle2, Download, ExternalLink, FileText, PencilLine, Trash2, Upload } from "lucide-react";
import { useAuth } from "../../auth/context";
import { useAction } from "../../hooks/useAction";
import { useApiQuery } from "../../hooks/useApiQuery";
import { requestService } from "../../services/requestService";
import type { RequestAttachment } from "../../services/requestService";
import type { RequestDetail } from "../../services/contracts";
import { formatDate } from "../../domain/constants";
import { Badge, Button, FormField } from "../ui/index";
import ApiState from "../ui/ApiState";
import { Feedback } from "./Feedback";

/**
 * 시험 결과·성적서 → 시험 완료 (백엔드 규칙: 결과가 없으면 완료 시 409 REQUEST_INVALID_STATUS)
 * - 장비 보유 조직: 일정 확정(CONFIRMED) 뒤 결과 등록·수정 → (선택) 성적서 파일 → 시험 완료 처리
 * - 의뢰 기업: 등록된 결과와 성적서 파일을 보고 내려받기
 * PUT /test-requests/{id}/result · POST/GET /test-requests/{id}/attachments(category=RESULT_REPORT) · POST /test-requests/{id}/complete
 */
const SUMMARY_MAX = 4000;
const REPORT_NO_MAX = 100;
const URL_MAX = 1000;
const URL_PATTERN = /^https?:\/\/\S+$/;
/** 명세 §5 첨부 허용 확장자, 파일당 20MB */
const REPORT_ACCEPT = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.xlsx,.xls,.csv,.docx,.doc,.hwp,.hwpx,.pptx,.txt,.zip";
const REPORT_PATTERN = /\.(pdf|png|jpe?g|gif|webp|xlsx|xls|csv|docx|doc|hwp|hwpx|pptx|txt|zip)$/i;
const REPORT_MAX = 20 * 1024 * 1024;

const sizeText = (n?: number | null) =>
  n == null ? "" : n < 1024 ? `${n}B` : n < 1024 * 1024 ? `${Math.round(n / 1024)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`;

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Draft = { summary: string; reportNo: string; reportUrl: string };

export default function TestResultPanel({ request, canManage, refreshing }: {
  request: RequestDetail;
  /** 장비 보유 조직(또는 관리자)으로 보고 있는지 */
  canManage: boolean;
  /** 의뢰 상세를 다시 받는 중 — 결과 등록 직후 version 이 바뀌므로 그동안 완료 버튼을 막음 */
  refreshing: boolean;
}) {
  const { user } = useAuth();
  const result = request.result ?? null;
  const confirmed = request.status === "CONFIRMED";
  const completed = request.status === "COMPLETED";
  const editable = canManage && confirmed;
  const action = useAction(),
    fileAction = useAction();
  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const files = useApiQuery(
    (signal) => requestService.attachments(request.id, signal),
    `request-attachments:${request.id}`,
  );
  const reports = (files.data ?? []).filter((f) => f.category === "RESULT_REPORT");
  useEffect(() => {
    // 다른 사람이 먼저 바꿨거나(VERSION_CONFLICT) 상태가 달라졌으면(REQUEST_INVALID_STATUS) 최신 상세를 다시 받음
    if (action.error?.status === 409) invalidateData();
  }, [action.error]);
  // 결과가 아직 없으면 기관에게는 바로 입력 칸을 보여 줌
  const form = editable ? (draft ?? (result ? null : { summary: "", reportNo: "", reportUrl: "" })) : null;

  const summary = form?.summary.trim() ?? "";
  const reportNo = form?.reportNo.trim() ?? "";
  const reportUrl = form?.reportUrl.trim() ?? "";
  const urlInvalid = reportUrl !== "" && (!URL_PATTERN.test(reportUrl) || reportUrl.length > URL_MAX);
  const formValid = summary !== "" && summary.length <= SUMMARY_MAX && reportNo.length <= REPORT_NO_MAX && !urlInvalid;
  const busy = action.busy || fileAction.busy;

  const update = (key: keyof Draft, value: string) => setDraft({ ...(form as Draft), [key]: value });
  const startEdit = () => {
    action.clearFeedback();
    setDraft({ summary: result?.summary ?? "", reportNo: result?.reportNo ?? "", reportUrl: result?.reportUrl ?? "" });
  };
  const saveResult = async () => {
    const saved = await action.run(
      (signal) => requestService.registerResult(request.id, {
        summary,
        reportNo: reportNo || null,
        reportUrl: reportUrl || null,
      }, signal),
      result ? "시험 결과를 수정했습니다. 의뢰 기업에 알림이 갔습니다." : "시험 결과를 등록했습니다. 이제 시험 완료 처리를 할 수 있습니다.",
    );
    if (saved !== undefined) setDraft(null);
  };
  const upload = (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    if (!REPORT_PATTERN.test(file.name)) return setFileProblem("PDF·한글·워드·엑셀·이미지·zip 파일만 올릴 수 있어요.");
    if (file.size > REPORT_MAX) return setFileProblem("파일당 20MB 이하만 올릴 수 있어요.");
    setFileProblem(null);
    void fileAction.run(
      (signal) => requestService.attach(request.id, file, "RESULT_REPORT", signal),
      `성적서 파일(${file.name})을 올렸습니다. 의뢰 기업에 알림이 갔습니다.`,
    );
  };
  const download = (f: RequestAttachment) =>
    fileAction.run(async (signal) => saveBlob(await requestService.download(f.id, signal), f.fileName));
  const remove = (f: RequestAttachment) => {
    if (!window.confirm(`성적서 파일 "${f.fileName}"을(를) 지울까요?`)) return;
    void fileAction.run((signal) => requestService.removeAttachment(f.id, signal), "성적서 파일을 지웠습니다.");
  };

  const status = completed
    ? { tone: "green", label: "전달 완료" }
    : result
      ? { tone: "cyan", label: "결과 등록됨" }
      : { tone: "amber", label: "결과 대기" };
  const steps = [
    { label: "결과 등록", done: Boolean(result) },
    { label: "성적서 파일", done: reports.length > 0, optional: true },
    { label: "시험 완료", done: completed },
  ];

  return (
    <section className="test-result" aria-labelledby="test-result-title">
      <div className="test-result__head">
        <div>
          <h3 id="test-result-title">시험 결과·성적서</h3>
          <p className="field-hint">
            {canManage
              ? "결과를 등록해야 시험 완료로 바꿀 수 있습니다. 등록·수정하면 의뢰 기업에 알림이 갑니다."
              : "장비 보유 기관이 등록한 시험 결과와 성적서입니다."}
          </p>
        </div>
        <Badge tone={status.tone} dot>{status.label}</Badge>
      </div>

      {canManage && (confirmed || completed) && (
        <ol className="test-result__steps" aria-label="완료까지 남은 단계">
          {steps.map((step, i) => (
            <li key={step.label} className={step.done ? "is-done" : ""}>
              <span className="test-result__step-dot" aria-hidden="true">
                {step.done ? <CheckCircle2 size={14} /> : i + 1}
              </span>
              {step.label}
              {step.optional && <small>선택</small>}
              <span className="sr-only">{step.done ? " (완료)" : " (남음)"}</span>
            </li>
          ))}
        </ol>
      )}

      {result && !form && (
        <div className="test-result__card">
          <p className="test-result__summary">{result.summary}</p>
          <dl className="test-result__facts">
            <div>
              <dt>성적서 번호</dt>
              <dd>{result.reportNo || "없음"}</dd>
            </div>
            <div>
              <dt>성적서 링크</dt>
              <dd>
                {result.reportUrl ? (
                  <a href={result.reportUrl} target="_blank" rel="noopener noreferrer" className="test-result__link">
                    링크 열기 <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : "없음"}
              </dd>
            </div>
            <div>
              <dt>등록</dt>
              <dd>
                {result.registeredBy?.name ?? "기관 담당자"} · {formatDate(result.registeredAt)}
                {result.updatedAt && result.updatedAt !== result.registeredAt && (
                  <small> (수정 {formatDate(result.updatedAt)})</small>
                )}
              </dd>
            </div>
          </dl>
          {editable && (
            <div className="form-actions">
              <Button variant="secondary" icon={PencilLine} disabled={busy} onClick={startEdit}>
                결과 수정
              </Button>
            </div>
          )}
        </div>
      )}

      {!result && !canManage && (
        <p className="request-detail__empty">
          {confirmed ? "장비 보유 기관이 시험 결과를 준비하고 있습니다. 등록되면 알림으로 알려 드려요." : "등록된 시험 결과가 없습니다."}
        </p>
      )}

      {form && (
        <form
          className="test-result__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (formValid && !busy) void saveResult();
          }}
        >
          <FormField
            id="test-result-summary"
            label="결과 요약"
            hint={`${summary.length.toLocaleString("ko-KR")} / ${SUMMARY_MAX.toLocaleString("ko-KR")}자 · 판정, 주요 측정값, 특이사항을 적어 주세요.`}
          >
            <textarea
              id="test-result-summary"
              required
              rows={4}
              maxLength={SUMMARY_MAX}
              value={form.summary}
              placeholder="예: 30~1000MHz, 20V/m 복사 내성 시험 전 구간 합격. 오동작 없음."
              disabled={action.busy}
              onChange={(e) => update("summary", e.target.value)}
            />
          </FormField>
          <div className="test-result__fields">
            <FormField id="test-result-no" label="성적서 번호 (선택)">
              <input
                id="test-result-no"
                maxLength={REPORT_NO_MAX}
                value={form.reportNo}
                placeholder="예: KTL-2026-EMC-0142"
                disabled={action.busy}
                onChange={(e) => update("reportNo", e.target.value)}
              />
            </FormField>
            <FormField
              id="test-result-url"
              label="성적서 링크 (선택)"
              hint={urlInvalid ? undefined : "http:// 또는 https:// 주소"}
            >
              <input
                id="test-result-url"
                type="url"
                inputMode="url"
                maxLength={URL_MAX}
                value={form.reportUrl}
                placeholder="https://"
                aria-invalid={urlInvalid || undefined}
                aria-describedby={urlInvalid ? "test-result-url-error" : undefined}
                disabled={action.busy}
                onChange={(e) => update("reportUrl", e.target.value)}
              />
              {urlInvalid && (
                <p id="test-result-url-error" className="test-result__error" role="alert">
                  http:// 또는 https:// 로 시작하는 주소를 입력해 주세요.
                </p>
              )}
            </FormField>
          </div>
          <div className="form-actions">
            {result && (
              <Button variant="ghost" disabled={action.busy} onClick={() => setDraft(null)}>
                취소
              </Button>
            )}
            <Button type="submit" disabled={!formValid || busy}>
              {action.busy ? "저장 중…" : result ? "수정 내용 저장" : "결과 등록"}
            </Button>
          </div>
        </form>
      )}

      {(canManage || reports.length > 0 || files.error) && (confirmed || completed) && (
        <div className="test-result__files">
          <h4>
            <FileText size={14} aria-hidden="true" />
            성적서 파일
            {reports.length > 0 && <small>{reports.length}개</small>}
          </h4>
          {((canManage && files.loading) || files.error) && (
            <ApiState loading={files.loading} error={files.error} onRetry={files.reload} />
          )}
          {reports.length > 0 && (
            <ul className="test-result__file-list">
              {reports.map((f) => (
                <li key={f.id}>
                  <FileText size={15} aria-hidden="true" />
                  <span className="test-result__file-name" title={f.fileName}>{f.fileName}</span>
                  <span className="test-result__file-meta">
                    {sizeText(f.sizeBytes)}
                    {f.createdAt && ` · ${formatDate(f.createdAt)}`}
                  </span>
                  <button
                    type="button"
                    className="icon-button test-result__file-action"
                    aria-label={`${f.fileName} 내려받기`}
                    title="내려받기"
                    disabled={fileAction.busy}
                    onClick={() => void download(f)}
                  >
                    <Download size={15} />
                  </button>
                  {canManage && (user.role === "ADMIN" || f.uploadedBy?.id === user.id) && (
                    <button
                      type="button"
                      className="icon-button test-result__file-action test-result__file-action--danger"
                      aria-label={`${f.fileName} 지우기`}
                      title="지우기"
                      disabled={fileAction.busy}
                      onClick={() => remove(f)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <>
              <button
                type="button"
                className="test-result__drop"
                disabled={fileAction.busy}
                onClick={() => picker.current?.click()}
              >
                <Upload size={16} aria-hidden="true" />
                <span>
                  <strong>{fileAction.busy ? "처리 중…" : "성적서 파일 올리기"}</strong>
                  <small>PDF·한글·워드·엑셀·이미지 · 파일당 20MB</small>
                </span>
              </button>
              <input
                ref={picker}
                type="file"
                hidden
                accept={REPORT_ACCEPT}
                onChange={(e) => {
                  upload(e.target.files);
                  e.target.value = "";
                }}
              />
            </>
          )}
          {fileProblem && <p className="test-result__error" role="alert">{fileProblem}</p>}
          <Feedback action={fileAction} onRetry={files.reload} />
        </div>
      )}

      {canManage && confirmed && (
        <div className={`test-result__complete${result ? " is-ready" : ""}`}>
          <p>
            {result
              ? "결과 등록을 마쳤습니다. 시험을 완료로 바꾸면 의뢰가 마무리됩니다."
              : "시험 결과를 먼저 등록해야 완료할 수 있습니다."}
          </p>
          <Button
            disabled={!result || busy || refreshing || Boolean(form)}
            title={!result ? "시험 결과를 먼저 등록해 주세요" : form ? "수정 중인 결과를 먼저 저장해 주세요" : undefined}
            onClick={() =>
              action.run(
                (signal) => requestService.action(request.id, "complete", request.version, {}, signal),
                "시험 완료 상태로 변경했습니다.",
              )
            }
          >
            시험 완료 처리
          </Button>
        </div>
      )}

      {completed && (
        <p className="test-result__done" role="status">
          <CheckCircle2 size={15} aria-hidden="true" />
          시험이 완료되었습니다{request.closedAt ? ` · ${formatDate(request.closedAt)}` : ""}.
        </p>
      )}

      <Feedback action={action} />
    </section>
  );
}
