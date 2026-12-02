export type ResourceId = number | string;

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface NamedResource {
  id: number;
  name: string;
}

export interface EquipmentSpec {
  key: string;
  label?: string | null;
  unit?: string | null;
  value?: number | null;
  min?: number | null;
  max?: number | null;
  valueText?: string | null;
  sourceType: string;
  verificationStatus?: string | null;
  usageScope?: string | null;
}

export interface EquipmentDto {
  id: number;
  name: string;
  testTypes: string[];
  isMock: boolean;
  institution?: NamedResource | null;
  model?: string | null;
  externalId?: string | null;
  description?: string | null;
  manufacturer?: string | null;
  category?: string | null;
  region?: string | null;
  equipmentType?: string | null;
  availability?: string | null;
  isActive?: boolean;
  infoUpdatedAt?: string | null;
  verificationStatus?: string | null;
  utilizationRate?: number | null;
  feeText?: string | null;
  specs?: EquipmentSpec[];
  usage?: {
    feeText?: string | null;
    feeAmount?: number | null;
    feeUnit?: string | null;
    durationText?: string | null;
    accessScope?: string | null;
    availability?: string | null;
    utilizationRate?: number | null;
  } | null;
  source?: { type?: string; url?: string; file?: string; page?: number } | null;
  simulation?: { capability?: string; presetIds?: number[] } | null;
}

export interface TimeInterval {
  startAt: string;
  endAt: string;
}

export interface ReservationRecord extends TimeInterval {
  id: number;
  status: string;
  version: number;
  note?: string | null;
  createdAt?: string;
}

export type RequestBox = "SENT" | "RECEIVED";

export interface RequestSummary {
  id: number;
  requestNo: string;
  status: string;
  title: string;
  equipment?: (NamedResource & { externalId?: string }) | null;
  institution?: NamedResource | null;
  submittedAt?: string | null;
  createdAt?: string | null;
  /** 목록(GET /test-requests)은 revision 없이 이 세 값만 준다 */
  companyName?: string | null;
  desiredStartDate?: string | null;
  desiredEndDate?: string | null;
  /** 상세에만 있음 (목록 행에는 없음) */
  revision?: RequestRevision;
}

export interface RequestRevision {
  revisionNo: number;
  isAiGenerated?: boolean;
  changeSummary?: string | null;
  content: RequestContent;
}

export interface RequestContent {
  applicant: { companyName?: string; contactName?: string; email?: string; phone?: string };
  test: { testTypeCode?: string; purpose?: string; conditions?: RequirementCondition[] };
  schedule: { desiredStartDate?: string | null; desiredEndDate?: string | null };
  sample: { name?: string; quantity?: number | null; size?: string; weight?: string; notes?: string; readyDate?: string | null };
  conditions: RequirementCondition[];
}

export interface RequestDetail extends RequestSummary {
  revision: RequestRevision;
  reservations: ReservationRecord[];
  version: number;
  /** 예전 응답: 보완 요청 목록. 지금 서버는 이 대신 열린 보완 요청 하나(openSupplement)를 준다. */
  supplements?: SupplementRequest[];
  openSupplement?: SupplementRequest | null;
  /** 완료·취소·반려된 시각 */
  closedAt?: string | null;
  /** 장비 보유 조직이 등록한 시험 결과 (없으면 null). 결과가 있어야 완료 처리 가능 */
  result?: RequestResult | null;
}

/** PUT /test-requests/{id}/result 로 등록한 시험 결과·성적서 정보 */
export interface RequestResult {
  summary: string;
  reportNo?: string | null;
  reportUrl?: string | null;
  registeredBy?: NamedResource | null;
  registeredAt?: string | null;
  updatedAt?: string | null;
}

export interface SupplementRequest {
  id: number;
  status: string;
  message: string;
  dueDate?: string | null;
  items: { fieldKey: string; label?: string; message?: string; required?: boolean }[];
}

export interface TestType {
  code: string;
  nameKo: string;
  description?: string | null;
  equipmentCount?: number;
}

export interface ConditionRule {
  conditionKey: string;
  label: string;
  unit?: string | null;
  /** NUMBER · RANGE · TEXT */
  valueType: string;
  /** MAX_LIMIT · MIN_LIMIT · RANGE_WITHIN · NONE */
  comparator: string;
  isRequired: boolean;
  specKey?: string | null;
}

export interface TestTypeDetail extends TestType {
  conditionRules: ConditionRule[];
  institutions: (NamedResource & {
    region?: string | null;
    equipmentCount: number;
    estCostMin?: number | null;
    estCostMax?: number | null;
    estDurationDays?: number | null;
    accessScope?: string | null;
  })[];
}

export interface MatchRun {
  id?: number;
  requirementId: number;
  disclaimer: string;
  results: {
    id: number;
    rank: number;
    equipment: NamedResource & { externalId?: string; institutionName?: string; region?: string | null; availability?: string | null;
      availabilityNeedsConfirmation?: boolean; accessScope?: string | null; feeText?: string | null; utilizationRate?: number | null };
    verdict: string;
    reason: string;
    score: number;
    usedMockData: boolean;
    checks: {
      conditionKey: string;
      /** 조건 이름 (예: 시료 질량) — 백엔드 V21부터 */
      label?: string;
      result: string;
      /** 판정 한글 (충족 / 미충족 / 확인 필요) — 백엔드 V21부터 */
      resultText?: string;
      requiredText?: string;
      equipmentText?: string;
      sourceType?: string;
      note?: string;
    }[];
  }[];
}

export interface RequirementCondition {
  key: string;
  label?: string;
  unit?: string | null;
  status?: string;
  source?: string;
  confidence?: number | null;
  note?: string | null;
  value?: number;
  min?: number;
  max?: number;
  valueText?: string;
}

export interface Requirement {
  id: number;
  testTypeCode: string;
  title: string;
  purpose: string;
  sampleName: string;
  sampleQuantity: number | null;
  conditions: RequirementCondition[];
}
