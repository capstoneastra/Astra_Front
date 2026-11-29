import { getData, mutate } from "./http";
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
  /** 상담 삭제 — 세션과 메시지를 서버에서 완전히 지움(복구 불가). 이 상담으로 만든 시험조건은 남음 (명세 §3, 2026-11-29) */
  remove: (id: ResourceId, signal?: AbortSignal) => mutate<null>("DELETE", `/chat/sessions/${id}`, undefined, signal),
  messages: (id: ResourceId, signal?: AbortSignal) =>
    getData<Page<ChatMessage>>(`/chat/sessions/${id}/messages`, { size: 100 }, signal),
  send: (id: ResourceId, content: string, signal?: AbortSignal) =>
    mutate<ChatExchange>("POST", `/chat/sessions/${id}/messages`, { content }, signal),
  requirement: (id: ResourceId, signal?: AbortSignal) =>
    mutate<Requirement>("POST", `/chat/sessions/${id}/requirement`, {}, signal),
};
