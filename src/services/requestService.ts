import { getData, mutate } from "./http";
import { apiClient, responseData } from "../api/client";
import { invalidateData } from "../api/cache";
import { contractError } from "../api/errors";
import type { NamedResource, Page, RequestDetail, RequestRevision, RequestSummary, ResourceId, TimeInterval } from "./contracts";

interface RequestHistoryEntry {
  id: number;
  fromStatus: string;
  toStatus: string;
  createdAt: string;
  changedBy: NamedResource;
  note?: string | null;
}

/** POST /test-requests/{id}/attachments 응답 (명세 §5) */
export interface RequestAttachment {
  id: number;
  requestId: number;
  category: "GENERAL" | "RESULT_REPORT" | string;
  fileName: string;
  mimeType?: string;
  sizeBytes: number;
  uploadedBy?: NamedResource | null;
  createdAt?: string;
  downloadUrl?: string;
}

/** PUT /test-requests/{id}/result 본문. 빈 성적서 번호·링크는 null 로 보냄 (빈 문자열은 링크 형식 검사에 걸림) */
export interface RequestResultInput {
  summary: string;
  reportNo?: string | null;
  reportUrl?: string | null;
}

interface DraftResult {
  requestId: number;
  id?: number;
  requestNo?: string;
  status?: string;
  revision?: { revisionNo: number; isAiGenerated?: boolean; content: object };
  aiNotes?: string[];
}

export const requestService = {
  list: (params: object = {}, signal?: AbortSignal) =>
    getData<Page<RequestSummary>>("/test-requests", { size: 100, ...params }, signal),
  get: (id: ResourceId, signal?: AbortSignal) => getData<RequestDetail>(`/test-requests/${id}`, undefined, signal),
  create: (body: object, signal?: AbortSignal) => mutate<DraftResult>("POST", "/test-requests", body, signal),
  aiDraft: (body: object, signal?: AbortSignal) =>
    mutate<DraftResult>("POST", "/test-requests/ai-draft", body, signal),
  save: (id: ResourceId, version: number, content: object, signal?: AbortSignal) =>
    mutate<RequestDetail>("PUT", `/test-requests/${id}/draft`, { version, content }, signal),
  /** 첨부 업로드 (multipart: file, category). 파일당 20MB — 큰 파일을 고려해 시간 제한을 늘림 */
  attach: async (id: ResourceId, file: File, category: "GENERAL" | "RESULT_REPORT" = "GENERAL", signal?: AbortSignal) => {
    const form = new FormData();
    form.append("file", file);
    form.append("category", category);
    const result = responseData<RequestAttachment>(await apiClient.post(`/test-requests/${id}/attachments`, form, { signal, timeout: 120_000 }));
    invalidateData(`/test-requests/${id}/attachments`);
    return result;
  },
  attachments: (id: ResourceId, signal?: AbortSignal) =>
    getData<RequestAttachment[]>(`/test-requests/${id}/attachments`, undefined, signal),
  /** 첨부 내려받기 — 인증 헤더가 필요해 링크 대신 Blob 으로 받음 */
  download: async (attachmentId: ResourceId, signal?: AbortSignal) =>
    (await apiClient.get<Blob>(`/attachments/${attachmentId}/download`, { responseType: "blob", signal, timeout: 120_000 })).data,
  removeAttachment: (attachmentId: ResourceId, signal?: AbortSignal) =>
    mutate("DELETE", `/attachments/${attachmentId}`, undefined, signal),
  /** 시험 결과·성적서 등록(다시 보내면 수정). 일정 확정(CONFIRMED) 뒤 장비 보유 조직만. 의뢰 version 이 올라감 */
  registerResult: (id: ResourceId, body: RequestResultInput, signal?: AbortSignal) =>
    mutate<RequestDetail>("PUT", `/test-requests/${id}/result`, body, signal),
  submit: (id: ResourceId, version: number, signal?: AbortSignal) =>
    mutate("POST", `/test-requests/${id}/submit`, { version }, signal),
  action: (id: ResourceId, action: string, version: number, fields: object = {}, signal?: AbortSignal) =>
    mutate(
      "POST",
      `/test-requests/${id}/${action}`,
      { version, ...fields },
      signal,
    ),
  supplements: (id: ResourceId, signal?: AbortSignal) =>
    getData(`/test-requests/${id}/supplements`, undefined, signal),
  respond: (id: ResourceId, body: object, signal?: AbortSignal) =>
    mutate("POST", `/supplements/${id}/respond`, body, signal),
  revisions: (id: ResourceId, signal?: AbortSignal) =>
    getData<RequestRevision[]>(`/test-requests/${id}/revisions`, undefined, signal),
  history: (id: ResourceId, signal?: AbortSignal) =>
    getData<RequestHistoryEntry[]>(`/test-requests/${id}/history`, undefined, signal),
  propose: (id: ResourceId, version: number, body: TimeInterval, signal?: AbortSignal) =>
    mutate(
      "POST",
      `/test-requests/${id}/reservations`,
      { version, ...body },
      signal,
    ),
  reservationAction: (id: ResourceId, action: string, version: number, fields: object = {}, signal?: AbortSignal) =>
    mutate(
      "POST",
      `/reservations/${id}/${action}`,
      { version, ...fields },
      signal,
    ),
  availability: async (equipmentId: ResourceId, params: object = {}, signal?: AbortSignal) => {
    const intervals = await getData<TimeInterval[]>(`/equipment/${equipmentId}/reservations`, params, signal);
    if (!Array.isArray(intervals) || intervals.some((item) =>
      !Number.isFinite(Date.parse(item?.startAt)) || !Number.isFinite(Date.parse(item?.endAt)) || Date.parse(item.startAt) >= Date.parse(item.endAt)))
      throw contractError("장비의 확정 예약 구간 응답을 확인해주세요.");
    return intervals;
  },
};
