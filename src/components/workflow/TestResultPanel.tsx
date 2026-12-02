import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, Check, CheckCircle2, Download, ExternalLink, FileText, PencilLine, Trash2, Upload } from "lucide-react";
import { invalidateData } from "../../api/cache";
import { useAuth } from "../../auth/context";
import { useAction } from "../../hooks/useAction";
import { useApiQuery } from "../../hooks/useApiQuery";
import { requestService } from "../../services/requestService";
import type { RequestAttachment } from "../../services/requestService";
import type { RequestDetail, RequestResult } from "../../services/contracts";
import { formatDate } from "../../domain/constants";
import { Badge, Button, FormField } from "../ui/index";
import ApiState from "../ui/ApiState";
import { Feedback } from "./Feedback";

/**
 * 시험 결과·성적서 → 시험 완료 (백엔드 규칙: 결과가 없으면 완료 시 409 REQUEST_INVALID_STATUS)
 * - 장비 보유 조직 + 일정 확정(CONFIRMED): 가상 시뮬레이션처럼 위 진행 막대 + 한 번에 한 단계 카드, 이전·다음으로 이동
 *   ① 결과 등록 → ② 성적서 파일(선택) → ③ 최종 확인 후 시험 완료 처리
 * - 완료된 의뢰 · 의뢰 기업: 등록된 결과와 성적서 파일을 읽기 전용으로 (기관은 완료 뒤에도 성적서 파일 추가 가능)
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

const STEPS = [
  { label: "결과 등록", title: "시험 결과를 등록하세요", lead: "판정과 주요 측정값을 적어 주세요. 저장하면 의뢰 기업에 알림이 갑니다." },
  { label: "성적서 파일", title: "성적서 파일을 올리세요", lead: "성적서 PDF나 측정 데이터를 올리면 의뢰 기업이 바로 내려받을 수 있습니다. 링크로 대신했다면 건너뛰어도 됩니다." },
  { label: "최종 확인", title: "확인 후 시험을 완료하세요", lead: "의뢰 기업에 전달될 내용을 마지막으로 확인합니다. 완료 뒤에는 결과를 고칠 수 없습니다." },
] as const;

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

/** 등록된 결과 카드 (요약 + 번호·링크·등록자) */
function ResultCard({ result }: { result: RequestResult }) {
  const edited = Boolean(result.updatedAt && result.updatedAt !== result.registeredAt);
  return (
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
          <dt>{edited ? "최종 수정" : "등록"}</dt>
          <dd>
            {result.registeredBy?.name ?? "기관 담당자"}
            <span className="test-result__when">{formatDate(edited ? result.updatedAt : result.registeredAt)}</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** 성적서 파일 목록 (내려받기, 올린 사람·관리자는 지우기) */
function FileList({ files, busy, canRemove, onDownload, onRemove }: {
  files: RequestAttachment[];
  busy: boolean;
  canRemove: (f: RequestAttachment) => boolean;
  onDownload: (f: RequestAttachment) => void;
  onRemove: (f: RequestAttachment) => void;
}) {
  return (
    <ul className="test-result__file-list">
      {files.map((f) => (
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
            disabled={busy}
            onClick={() => onDownload(f)}
          >
            <Download size={16} />
          </button>
          {canRemove(f) && (
            <button
              type="button"
              className="icon-button test-result__file-action test-result__file-action--danger"
              aria-label={`${f.fileName} 지우기`}
              title="지우기"
              disabled={busy}
              onClick={() => onRemove(f)}
            >
              <Trash2 size={16} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** 읽기 전용 보기·최종 확인에서 쓰는 소제목 (오른쪽에 수정 버튼 등) */
function SubHead({ title, tag, aside }: { title: string; tag?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="test-result__subhead">
      <h4>
        {title}
        {tag != null && <small>{tag}</small>}
      </h4>
      {aside}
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
  const wizard = canManage && confirmed;
  const action = useAction(),
    fileAction = useAction();
  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  // 방금 저장한 결과는 상세를 다시 받기 전에도 '등록됨'으로 봄 (2단계로 넘어간 뒤 1단계로 되돌아가지 않게)
  const [savedNow, setSavedNow] = useState(false);
  const [picked, setStep] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const files = useApiQuery(
    (signal) => requestService.attachments(request.id, signal),
    `request-attachments:${request.id}`,
  );
  const reports = (files.data ?? []).filter((f) => f.category === "RESULT_REPORT");
  useEffect(() => {
    // 다른 사람이 먼저 바꿨거나(VERSION_CONFLICT) 상태가 달라졌으면(REQUEST_INVALID_STATUS) 최신 상세를 다시 받음
    if (action.error?.status === 409) invalidateData();
  }, [action.error]);

  const hasResult = Boolean(result) || savedNow;
  // 처음 열 때: 결과가 없으면 ①, 결과만 있으면 ②, 파일까지 있으면 ③
  const auto = !hasResult ? 0 : files.data == null || reports.length === 0 ? 1 : 2;
  const step = hasResult ? (picked ?? auto) : 0;
  // 결과가 아직 없으면 바로 입력 칸을 보여 줌
  const form = wizard && step === 0 ? (draft ?? (result ? null : { summary: "", reportNo: "", reportUrl: "" })) : null;

  const summary = form?.summary.trim() ?? "";
  const reportNo = form?.reportNo.trim() ?? "";
  const reportUrl = form?.reportUrl.trim() ?? "";
  const urlInvalid = reportUrl !== "" && (!URL_PATTERN.test(reportUrl) || reportUrl.length > URL_MAX);
  const formValid = summary !== "" && summary.length <= SUMMARY_MAX && reportNo.length <= REPORT_NO_MAX && !urlInvalid;
  const busy = action.busy || fileAction.busy;

  const go = (to: number) => {
    action.clearFeedback();
    setDraft(null);
    setStep(Math.max(0, Math.min(STEPS.length - 1, to)));
  };
  const update = (key: keyof Draft, value: string) => setDraft({ ...(form as Draft), [key]: value });
  const startEdit = () => {
    action.clearFeedback();
    setStep(0);
    setChecked(false);
    setDraft({ summary: result?.summary ?? "", reportNo: result?.reportNo ?? "", reportUrl: result?.reportUrl ?? "" });
  };
  const saveAndNext = async () => {
    const saved = await action.run(
      (signal) => requestService.registerResult(request.id, {
        summary,
        reportNo: reportNo || null,
        reportUrl: reportUrl || null,
      }, signal),
      result ? "시험 결과를 수정했습니다. 의뢰 기업에 알림이 갔습니다." : "시험 결과를 등록했습니다. 의뢰 기업에 알림이 갔습니다.",
    );
    if (saved === undefined) return;
    setDraft(null);
    setSavedNow(true);
    setChecked(false);
    setStep(1);
  };
  const upload = (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    if (!REPORT_PATTERN.test(file.name)) return setFileProblem("PDF·한글·워드·엑셀·이미지·zip 파일만 올릴 수 있어요.");
    if (file.size > REPORT_MAX) return setFileProblem("파일당 20MB 이하만 올릴 수 있어요.");
    setFileProblem(null);
    setChecked(false);
    // 성공 문구는 띄우지 않음 — 올린 파일은 목록에 바로 보임 (실패만 안내)
    void fileAction.run((signal) => requestService.attach(request.id, file, "RESULT_REPORT", signal));
  };
  const download = (f: RequestAttachment) =>
    void fileAction.run(async (signal) => saveBlob(await requestService.download(f.id, signal), f.fileName));
  const remove = (f: RequestAttachment) => {
    if (!window.confirm(`성적서 파일 "${f.fileName}"을(를) 지울까요?`)) return;
    setChecked(false);
    void fileAction.run((signal) => requestService.removeAttachment(f.id, signal));
  };
  const complete = () =>
    action.run(
      (signal) => requestService.action(request.id, "complete", request.version, {}, signal),
      "시험 완료 처리했습니다.",
    );
  const canRemove = (f: RequestAttachment) => canManage && (user.role === "ADMIN" || f.uploadedBy?.id === user.id);

  const status = completed
    ? { tone: "green", label: "시험 완료" }
    : hasResult
      ? { tone: "cyan", label: "결과 등록됨" }
      : { tone: "amber", label: canManage ? "결과 등록 필요" : "결과 준비 중" };

  const fileState = (
    <>
      {((canManage && files.loading) || files.error) && (
        <ApiState loading={files.loading} error={files.error} onRetry={files.reload} />
      )}
      {fileProblem && <p className="test-result__error" role="alert">{fileProblem}</p>}
      <Feedback action={fileAction} onRetry={files.reload} />
    </>
  );
  const drop = (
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
  );

  return (
    <section className="test-result" aria-labelledby="test-result-title">
      <header className="test-result__head">
        <h3 id="test-result-title">시험 결과·성적서</h3>
        <Badge tone={status.tone} dot>{status.label}</Badge>
      </header>

      {wizard ? (
        <>
          <ol className="test-result__progress" aria-label="시험 완료까지 단계">
            {STEPS.map((s, i) => {
              const done = i < step;
              const reachable = i === 0 || (hasResult && !form);
              // 막대 아래 작은 안내: 필수 · 선택(올린 파일이 있으면 개수) · 확인 후 완료. 등록 여부는 번호의 체크로 보여 줌
              const note = i === 0
                ? (hasResult && form ? "수정 중" : "필수")
                : i === 1
                  ? (reports.length ? `${reports.length}개` : "선택")
                  : "확인 후 완료";
              return (
                <li key={s.label} className={i === step ? "is-current" : done ? "is-done" : undefined} aria-current={i === step ? "step" : undefined}>
                  <button type="button" disabled={!reachable || i === step} onClick={() => go(i)}>
                    <span className="test-result__progress-label">
                      <span className="test-result__progress-num" aria-hidden="true">
                        {done ? <Check size={12} strokeWidth={3} /> : i + 1}
                      </span>
                      {s.label}
                    </span>
                    <small>{note}</small>
                  </button>
                </li>
              );
            })}
          </ol>

          <div key={step} className="test-result__step" role="group" aria-labelledby="test-result-step-title">
            <div className="test-result__step-head">
              <span className="test-result__step-num" aria-label={`${STEPS.length}단계 중 ${step + 1}단계`}>{step + 1}</span>
              <div>
                <h4 id="test-result-step-title">{form && result ? "시험 결과를 고치세요" : STEPS[step].title}</h4>
                <p>{STEPS[step].lead}</p>
              </div>
            </div>

            {/* ① 결과 등록 */}
            {step === 0 && !form && result && (
              <>
                <ResultCard result={result} />
                <div className="test-result__nav">
                  <Button variant="secondary" icon={PencilLine} disabled={busy} onClick={startEdit}>결과 수정</Button>
                  <Button icon={ArrowRight} onClick={() => go(1)}>다음</Button>
                </div>
              </>
            )}
            {step === 0 && form && (
              <form
                className="test-result__form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (formValid && !busy) void saveAndNext();
                }}
              >
                <div className="form-field">
                  <label htmlFor="test-result-summary">
                    결과 요약 <span className="test-result__req">필수</span>
                  </label>
                  <textarea
                    id="test-result-summary"
                    required
                    rows={5}
                    maxLength={SUMMARY_MAX}
                    value={form.summary}
                    placeholder={"예: 30~1000MHz, 20V/m 복사 내성 시험 전 구간 합격.\n오동작·성능 저하 없음. 세부 측정값은 성적서 참조."}
                    disabled={action.busy}
                    aria-describedby="test-result-summary-hint"
                    onChange={(e) => update("summary", e.target.value)}
                  />
                  <div className="test-result__hint-row" id="test-result-summary-hint">
                    <span>판정 · 주요 측정값 · 특이사항</span>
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
                <div className="test-result__nav">
                  {result ? (
                    <Button variant="secondary" disabled={action.busy} onClick={() => setDraft(null)}>취소</Button>
                  ) : <span />}
                  <Button type="submit" icon={ArrowRight} disabled={!formValid || busy}>
                    {action.busy ? "저장 중…" : result ? "수정 저장하고 다음" : "등록하고 다음"}
                  </Button>
                </div>
              </form>
            )}

            {/* ② 성적서 파일 */}
            {step === 1 && (
              <>
                {reports.length > 0 && (
                  <FileList files={reports} busy={fileAction.busy} canRemove={canRemove} onDownload={download} onRemove={remove} />
                )}
                {drop}
                {fileState}
                <div className="test-result__nav">
                  <Button variant="secondary" disabled={fileAction.busy} onClick={() => go(0)}>이전</Button>
                  <Button icon={ArrowRight} disabled={fileAction.busy} onClick={() => go(2)}>
                    {reports.length ? "다음" : "파일 없이 다음"}
                  </Button>
                </div>
              </>
            )}

            {/* ③ 최종 확인 · 시험 완료 */}
            {step === 2 && (
              <>
                <div className="test-result__review">
                  <SubHead
                    title="시험 결과"
                    aside={(
                      <Button variant="ghost" className="test-result__mini" disabled={busy} onClick={startEdit}>수정</Button>
                    )}
                  />
                  {result ? <ResultCard result={result} /> : <ApiState loading />}
                </div>
                <div className="test-result__review">
                  <SubHead
                    title="성적서 파일"
                    tag={reports.length ? `${reports.length}개` : undefined}
                    aside={(
                      <Button variant="ghost" className="test-result__mini" disabled={busy} onClick={() => go(1)}>변경</Button>
                    )}
                  />
                  {reports.length > 0
                    ? <FileList files={reports} busy={fileAction.busy} canRemove={() => false} onDownload={download} onRemove={remove} />
                    : <p className="test-result__empty">올린 성적서 파일이 없습니다. (선택 항목)</p>}
                  {fileState}
                </div>
                <label className={`test-result__confirm${checked ? " is-checked" : ""}`}>
                  <input type="checkbox" checked={checked} disabled={action.busy} onChange={(e) => setChecked(e.target.checked)} />
                  <span>
                    위 결과와 성적서를 확인했습니다.
                    <small>완료 처리 뒤에는 결과를 고칠 수 없습니다. 성적서 파일은 계속 추가할 수 있습니다.</small>
                  </span>
                </label>
                <div className="test-result__nav">
                  <Button variant="secondary" disabled={action.busy} onClick={() => go(1)}>이전</Button>
                  <Button
                    icon={CheckCircle2}
                    disabled={!checked || !result || busy || refreshing}
                    onClick={() => void complete()}
                  >
                    {action.busy ? "처리 중…" : "시험 완료 처리"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        /* 완료된 의뢰 · 의뢰 기업: 읽기 전용 */
        <div className="test-result__view">
          {completed && (
            <p className="test-result__done" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              시험이 완료되었습니다{request.closedAt ? ` · ${formatDate(request.closedAt)}` : ""}
            </p>
          )}
          <div className="test-result__review">
            <SubHead title="시험 결과" />
            {result ? <ResultCard result={result} /> : (
              <p className="test-result__empty">
                {confirmed ? "기관이 시험 결과를 준비하고 있습니다. 등록되면 알림으로 알려 드려요." : "등록된 시험 결과가 없습니다."}
              </p>
            )}
          </div>
          {(canManage || reports.length > 0 || files.error) && (
            <div className="test-result__review">
              <SubHead title="성적서 파일" tag={reports.length ? `${reports.length}개` : undefined} />
              {reports.length > 0 && (
                <FileList files={reports} busy={fileAction.busy} canRemove={canRemove} onDownload={download} onRemove={remove} />
              )}
              {canManage && drop}
              {fileState}
            </div>
          )}
        </div>
      )}

      <Feedback action={action} />
    </section>
  );
}
