import { getData, mutate } from "./http";
import { apiClient } from "../api/client";
import { invalidateData } from "../api/cache";
import { toApiError } from "../api/errors";
import type { Page, Requirement, RequirementCondition, ResourceId } from "./contracts";

export interface ChatSession {
  id: number;
  title: string;
  /** 목록 응답에 있으면 '이전 상담'에 날짜로 보여 줌 */
  updatedAt?: string | null;
  createdAt?: string | null;
}

interface ChatMessage {
  id: number;
  role: string;
  content: string;
  metadata?: {
    suggestedTestType?: string;
    extractedConditions?: RequirementCondition[];
    missingQuestions?: string[];
  } | null;
}

export interface ChatExchange {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}

export const chatService = {
  create: (title: string, signal?: AbortSignal) =>
    mutate<ChatSession>("POST", "/chat/sessions", { title }, signal),
  list: (signal?: AbortSignal) => getData<Page<ChatSession>>("/chat/sessions", { size: 100 }, signal),
  /**
   * 상담 삭제 — 세션과 메시지를 서버에서 완전히 지움(복구 불가). 이 상담으로 만든 시험조건은 남음 (명세 §3, 2026-11-29)
   * 명세 응답은 200 { success: true, data: null }. 2xx 인데 본문이 비어 있으면(204 등) 공통 응답 검사가
   * INVALID_RESPONSE 로 막아 '실패'로 보이므로, 그 경우만 성공으로 봄.
   * 404 는 성공으로 보지 않음 — 서버에 삭제 기능이 아직 없을 때도 404 라, 화면에서만 지우면 서버에는 그대로 남음.
   * 그 밖의 실패(404, 409 응답 생성 중·AI 자동 추진 중, 403 등)는 그대로 알림.
   */
  remove: async (id: ResourceId, signal?: AbortSignal) => {
    try {
      await apiClient.delete(`/chat/sessions/${id}`, { signal });
    } catch (failure) {
      const error = toApiError(failure);
      const emptySuccess = error.code === "INVALID_RESPONSE" && error.status >= 200 && error.status < 300;
      if (!emptySuccess) throw error;
    }
    invalidateData(`/chat/sessions/${id}`);
  },
  messages: (id: ResourceId, signal?: AbortSignal) =>
    getData<Page<ChatMessage>>(`/chat/sessions/${id}/messages`, { size: 100 }, signal),
  send: (id: ResourceId, content: string, signal?: AbortSignal) =>
    mutate<ChatExchange>("POST", `/chat/sessions/${id}/messages`, { content }, signal),
  requirement: (id: ResourceId, signal?: AbortSignal) =>
    mutate<Requirement>("POST", `/chat/sessions/${id}/requirement`, {}, signal),
};
