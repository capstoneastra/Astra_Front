export const requestStatusLabels = {
  DRAFT: "작성 중",
  SUBMITTED: "접수",
  UNDER_REVIEW: "검토 중",
  SUPPLEMENT_REQUESTED: "보완 요청",
  RESUBMITTED: "재제출",
  SCHEDULING: "일정 협의",
  CONFIRMED: "예약 확정",
  COMPLETED: "시험 완료",
  REJECTED: "반려",
  CANCELED: "취소",
};
/** 의뢰 상태 배지 색 (시험 의뢰 관리 목록·상세 이력이 같이 씀) */
export const requestStatusTones: Record<string, string> = {
  DRAFT: "neutral", SUBMITTED: "cyan", UNDER_REVIEW: "cyan", RESUBMITTED: "cyan", SUPPLEMENT_REQUESTED: "amber",
  SCHEDULING: "violet", CONFIRMED: "green", COMPLETED: "neutral", REJECTED: "neutral", CANCELED: "neutral",
};
export const checkLabels = {
  MET: "충족",
  NOT_MET: "불일치",
  UNKNOWN: "미확인",
};
export const verdictLabels = {
  SUITABLE: "조건 충족",
  PARTIAL: "일부 확인 필요",
  UNSUITABLE: "조건 불일치",
  UNKNOWN: "미확인",
};
export const roleLabels = {
  COMPANY_USER: "기업 회원",
  INSTITUTION_MANAGER: "기관 담당자",
  ADMIN: "관리자",
};
export const accountStatusLabels = {
  ACTIVE: "활성",
  PENDING: "승인 대기",
  REJECTED: "가입 거절",
  SUSPENDED: "이용 정지",
};
export const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    : "확인 필요";
export function valueText(value) {
  if (!value) return "확인 필요";
  return `${value.value ?? (value.min != null && value.max != null ? `${value.min}~${value.max}` : (value.valueText ?? "확인 필요"))} ${value.unit ?? ""}`.trim();
}

/**
 * 장비 가용 상태: 백엔드 Availability 값 그대로 (AVAILABLE·BUSY·MAINTENANCE·UNAVAILABLE·UNKNOWN).
 * 다른 값을 ?availability= 로 보내면 400. 모든 화면이 이 표만 쓴다 (label: 목록·상세, short: 탭·선택지·차트).
 */
export const availabilityInfo: Record<string, { label: string; short: string; tone: "green" | "amber" | "red" | "neutral" }> = {
  AVAILABLE: { label: "이용 가능", short: "이용 가능", tone: "green" },
  BUSY: { label: "사용 중 · 일정 협의", short: "사용 중", tone: "amber" },
  MAINTENANCE: { label: "점검 중", short: "점검 중", tone: "red" },
  UNAVAILABLE: { label: "이용 불가", short: "이용 불가", tone: "red" },
  UNKNOWN: { label: "정보 없음 · 기관 문의", short: "정보 없음", tone: "neutral" },
};
/** 선택지 순서 (등록·수정 창) */
export const availabilityOptions = ["UNKNOWN", "AVAILABLE", "BUSY", "MAINTENANCE", "UNAVAILABLE"].map((code) => [code, availabilityInfo[code].short] as [string, string]);
/** 장비 한 대의 가용 상태: 목록 칸(availability)을 먼저, 없으면 usage 안의 값 */
export const availabilityCode = (e: { availability?: string | null; usage?: { availability?: string | null } | null }) =>
  e.availability ?? e.usage?.availability ?? "UNKNOWN";
