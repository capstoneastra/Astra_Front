import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Check, CheckCircle2, Download, ExternalLink, FileText, PencilLine, Trash2, Upload } from "lucide-react";
import { invalidateData } from "../../api/cache";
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
 * - 장비 보유 조직: 일정 확정(CONFIRMED) 뒤 ① 결과 등록·수정 → ② (선택) 성적서 파일 → ③ 시험 완료 처리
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

/** 패널 안의 한 단계 (번호·제목·오른쪽 버튼). step 이 없으면 번호 없이 제목만 */
function Block({ step, done, title, tag, aside, children }: {
  step?: number;
  done?: boolean;
  title: string;
  tag?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`test-result__block${done ? " is-done" : ""}`}>
      <div className="test-result__block-head">
        <h4>
          {step != null && (
            <span className="test-result__num" aria-hidden="true">
              {done ? <Check size={12} strokeWidth={3} /> : step}
            </span>
          )}
          {title}
          {tag && <small>{tag}</small>}
          {step != null && <span className="sr-only">{done ? " (완료)" : " (남음)"}</span>}
        </h4>
        {aside}
      </div>
      {children}
    </div>
  );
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
    ? { tone: "green", label: "시험 완료" }
    : result
      ? { tone: "cyan", label: "결과 등록됨" }
      : { tone: "amber", label: canManage ? "결과 등록 필요" : "결과 준비 중" };
  // 번호는 기관이 할 일을 순서대로 보여 줄 때만
  const step = (n: number) => (canManage ? n : undefined);
  const showFiles = canManage || reports.length > 0 || Boolean(files.error);

  return (
    <section className="test-result" aria-labelledby="test-result-title">
      <header className="test-result__head">
        <div>
          <h3 id="test-result-title">시험 결과·성적서</h3>
          <p className="test-result__lead">
            {canManage
              ? completed
                ? "완료된 시험입니다. 성적서 파일은 계속 추가할 수 있습니다."
                : "결과를 등록해야 시험 완료 처리를 할 수 있습니다."
              : "장비 보유 기관이 등록한 시험 결과와 성적서입니다."}
          </p>
        </div>
        <Badge tone={status.tone} dot>{status.label}</Badge>
      </header>

      <Block
        step={step(1)}
        done={Boolean(result)}
        title="시험 결과"
        aside={editable && result && !form && (
          <Button variant="secondary" icon={PencilLine} className="test-result__mini" disabled={busy} onClick={startEdit}>
            수정
          </Button>
        )}
      >
        {result && !form && (
          <div className="test-result__card">
            <p className="test-result__summary">{result.summary}</p>
            <dl className="test-result__facts">
              <div>
                <dt>성적서 번호</dt>
                <dd>{result.reportNo || <span className="test-result__none">없음</span>}</dd>
              </div>
              <div>
                <dt>성적서 링크</dt>
                <dd>
                  {result.reportUrl ? (
                    <a href={result.reportUrl} target="_blank" rel="noopener noreferrer" className="test-result__link">
                      새 창에서 열기 <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  ) : <span className="test-result__none">없음</span>}
                </dd>
              </div>
              <div>
                <dt>{result.updatedAt && result.updatedAt !== result.registeredAt ? "최종 수정" : "등록"}</dt>
                <dd>
                  {result.registeredBy?.name ?? "기관 담당자"}
                  <span className="test-result__when">{formatDate(result.updatedAt ?? result.registeredAt)}</span>
                </dd>
              </div>
            </dl>
          </div>
        )}

        {!result && !canManage && (
          <p className="test-result__empty">
            {confirmed ? "기관이 시험 결과를 준비하고 있습니다. 등록되면 알림으로 알려 드려요." : "등록된 시험 결과가 없습니다."}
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
            <div className="form-field">
              <label htmlFor="test-result-summary">
                결과 요약 <span className="test-result__req">필수</span>
              </label>
              <textarea
                id="test-result-summary"
                required
                rows={4}
                maxLength={SUMMARY_MAX}
                value={form.summary}
                placeholder={"예: 30~1000MHz, 20V/m 복사 내성 시험 전 구간 합격.\n오동작·성능 저하 없음. 세부 측정값은 성적서 참조."}
                disabled={action.busy}
                aria-describedby="test-result-summary-hint"
                onChange={(e) => update("summary", e.target.value)}
              />
              <div className="test-result__hint-row" id="test-result-summary-hint">
                <span>판정, 주요 측정값, 특이사항을 적어 주세요. 저장하면 의뢰 기업에 알림이 갑니다.</span>
                <span className="test-result__count">
                  {summary.length.toLocaleString("ko-KR")} / {SUMMARY_MAX.toLocaleString("ko-KR")}
                </span>
              </div>
            </div>
            <div className="test-result__fields">
              <FormField id="test-result-no" label="성적서 번호">
                <input
                  id="test-result-no"
                  maxLength={REPORT_NO_MAX}
                  value={form.reportNo}
                  placeholder="예: KTL-2026-EMC-0142 (선택)"
                  disabled={action.busy}
                  onChange={(e) => update("reportNo", e.target.value)}
                />
              </FormField>
              <FormField id="test-result-url" label="성적서 링크">
                <input
                  id="test-result-url"
                  type="url"
                  inputMode="url"
                  maxLength={URL_MAX}
                  value={form.reportUrl}
                  placeholder="https://… (선택)"
                  aria-invalid={urlInvalid || undefined}
                  aria-describedby={urlInvalid ? "test-result-url-error" : undefined}
                  disabled={action.busy}
                  onChange={(e) => update("reportUrl", e.target.value)}
                />
              </FormField>
            </div>
            {urlInvalid && (
              <p id="test-result-url-error" className="test-result__error" role="alert">
                성적서 링크는 http:// 또는 https:// 로 시작해야 합니다.
              </p>
            )}
            <div className="test-result__actions">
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
      </Block>

      {showFiles && (
        <Block
          step={step(2)}
          done={reports.length > 0}
          title="성적서 파일"
          tag={reports.length > 0 ? `${reports.length}개` : canManage ? "선택" : undefined}
        >
          {((canManage && files.loading) || files.error) && (
            <ApiState loading={files.loading} error={files.error} onRetry={files.reload} />
          )}
          {reports.length > 0 && (
            <ul className="test-result__file-list">
              {reports.map((f) => (
                <li key={f.id}>
                  <span className="test-result__file-icon" aria-hidden="true"><FileText size={15} /></span>
                  <span className="test-result__file-text">
                    <span className="test-result__file-name" title={f.fileName}>{f.fileName}</span>
                    <span className="test-result__file-meta">
                      {sizeText(f.sizeBytes)}
                      {f.createdAt && ` · ${formatDate(f.createdAt)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="icon-button test-result__file-action"
                    aria-label={`${f.fileName} 내려받기`}
                    title="내려받기"
                    disabled={fileAction.busy}
                    onClick={() => void download(f)}
                  >
                    <Download size={16} />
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
                      <Trash2 size={16} />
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
                <span className="test-result__drop-icon" aria-hidden="true"><Upload size={16} /></span>
                <span className="test-result__drop-text">
                  <strong>{fileAction.busy ? "처리 중…" : reports.length ? "성적서 파일 추가" : "성적서 파일 올리기"}</strong>
                  <small>PDF·한글·워드·엑셀·이미지·zip · 파일당 20MB</small>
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
        </Block>
      )}

      {canManage && (confirmed || completed) && (
        <Block step={step(3)} done={completed} title="시험 완료">
          {completed ? (
            <p className="test-result__done" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              시험 완료 처리되었습니다{request.closedAt ? ` · ${formatDate(request.closedAt)}` : ""}
            </p>
          ) : (
            <div className={`test-result__complete${result && !form ? " is-ready" : ""}`}>
              <p>
                {!result
                  ? "① 시험 결과를 등록하면 완료 처리할 수 있습니다."
                  : form
                    ? "수정 중인 결과를 먼저 저장해 주세요."
                    : "결과 등록을 마쳤습니다. 완료 처리하면 의뢰가 마무리됩니다."}
              </p>
              <Button
                icon={CheckCircle2}
                disabled={!result || busy || refreshing || Boolean(form)}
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
        </Block>
      )}

      {!canManage && completed && (
        <p className="test-result__done" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          시험이 완료되었습니다{request.closedAt ? ` · ${formatDate(request.closedAt)}` : ""}
        </p>
      )}

      <Feedback action={action} />
    </section>
  );
}
