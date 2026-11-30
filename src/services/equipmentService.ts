import { apiClient, responseData } from "../api/client";
import { contractError } from "../api/errors";
import { apiConfig } from "../api/config";
import type { EquipmentDto, Page, ResourceId } from "./contracts";

interface EquipmentFilters {
  q?: string;
  page?: number;
  size?: number;
  sort?: string;
  institutionId?: number | null;
  /** 여러 지역은 배열로 — API 명세대로 `region=대전&region=진주` 반복 파라미터로 보냅니다. */
  region?: string | string[];
  testType?: string;
  availability?: string;
  equipmentType?: string;
  externalOnly?: boolean;
  accreditedOnly?: boolean;
  includeMock?: boolean;
}

// 백엔드 GET /test-types 20종 (V23 기준). 앱 시작 때 서버 목록으로 다시 채우므로 여기는 응답 전 임시 이름
const testLabels: Record<string, string> = {
  ACOUSTIC_NOISE: "음향·소음 시험",
  BATTERY_TEST: "배터리 시험",
  CHARPY_IMPACT: "충격시험(샤르피)",
  COMPRESSION: "압축시험",
  DIMENSIONAL_INSPECTION: "치수·형상 측정",
  ELECTRICAL_RF_ANALYSIS: "전기·RF 측정",
  HARDNESS: "경도시험",
  MATERIAL_ANALYSIS: "재료·성분 분석",
  MICROSCOPY: "현미경 관찰",
  POWER_SUPPLY: "전원 시험",
  PROCESS_MEASUREMENT: "공정 계측",
  TEMPERATURE_HUMIDITY: "온습도시험",
  TENSILE: "인장시험",
  VIBRATION: "진동시험",
  X_RAY_INSPECTION: "X선 비파괴검사",
  MACHINING: "가공·시제품 제작",
  ADDITIVE_MANUFACTURING: "적층제조(금속 3D 프린팅)",
  FORMING_HEAT_TREATMENT: "성형·열처리",
  NDT_ULTRASONIC: "비파괴검사(초음파)",
  MASS_PROPERTIES: "질량특성 측정",
};
export const testTypeLabel = (code: string) => testLabels[code] ?? code;
/** GET /test-types 의 nameKo 로 이름표를 채움 — 위 고정 목록에 없는 시험유형이 영어 코드로 보이지 않도록 */
export function registerTestTypeLabels(types: { code: string; nameKo?: string | null }[] | undefined) {
  types?.forEach((t) => { if (t.code && t.nameKo) testLabels[t.code] = t.nameKo; });
}

/** 사양 키 → 한글 이름 (GET /equipment/spec-definitions). label 이 비어 있으면 snake_case 키 대신 이 이름을 씀 */
const specLabels: Record<string, string> = {};
export interface SpecDefinition { specKey: string; nameKo?: string | null; baseUnit?: string | null; valueType?: string | null }
export function registerSpecLabels(defs: SpecDefinition[] | undefined) {
  defs?.forEach((d) => { if (d.specKey && d.nameKo) specLabels[d.specKey] = d.nameKo; });
}
export const specLabel = (spec: { key: string; label?: string | null }) => spec.label || specLabels[spec.key] || spec.key;
const optionalText = (value: unknown) => value == null || typeof value === "string";
const optionalNumber = (value: unknown) =>
  value == null || (typeof value === "number" && Number.isFinite(value));

export function equipmentView(dto: EquipmentDto | undefined) {
  if (
    !dto ||
    !Number.isSafeInteger(dto.id) ||
    typeof dto.name !== "string" ||
    !Array.isArray(dto.testTypes) ||
    !dto.testTypes.every((code) => typeof code === "string")
  )
    throw contractError("장비 응답의 id·name·testTypes를 확인해주세요.");
  if (
    typeof dto.isMock !== "boolean" ||
    (dto.specs !== undefined &&
      (!Array.isArray(dto.specs) ||
        !dto.specs.every(
          (spec) =>
            spec &&
            typeof spec.key === "string" &&
            ["REAL", "MOCK"].includes(spec.sourceType) &&
            (["label", "unit", "valueText", "verificationStatus"] as const).every((key) =>
              optionalText(spec[key]),
            ) &&
            (["value", "min", "max"] as const).every((key) => optionalNumber(spec[key])),
        ))) ||
    !(["description", "model", "externalId", "infoUpdatedAt"] as const).every((key) =>
      optionalText(dto[key]),
    ) ||
    (dto.usage != null &&
      (typeof dto.usage !== "object" ||
        !(["feeText", "durationText", "accessScope", "availability"] as const).every(
          (key) => optionalText(dto.usage?.[key]),
        )))
  )
    throw contractError("장비의 isMock·specs 형식이 명세와 다릅니다.");
  if (
    dto.institution !== null &&
    dto.institution !== undefined &&
    (typeof dto.institution.name !== "string" ||
      !Number.isSafeInteger(dto.institution.id))
  )
    throw contractError("장비 보유기관 응답이 명세와 다릅니다.");
  return {
    ...dto,
    // Explicit UI projection. The untouched backend DTO remains available as raw.
    raw: dto,
    institution: dto.institution?.name ?? "",
    institutionId: dto.institution?.id ?? null,
    testItem: dto.testTypes.map(testTypeLabel).join(" · "),
    reason: dto.description ?? "",
    updateDate:
      typeof dto.infoUpdatedAt === "string"
        ? dto.infoUpdatedAt.slice(0, 10)
        : null,
    isMock:
      dto.isMock === true ||
      dto.specs?.some((spec) => spec.sourceType === "MOCK") === true,
  };
}

export type Equipment = ReturnType<typeof equipmentView>;

export function equipmentPage(data: Page<EquipmentDto> | undefined) {
  if (
    !data ||
    !Array.isArray(data.content) ||
    ![data.page, data.size, data.totalElements, data.totalPages].every(
      Number.isSafeInteger,
    ) ||
    data.page < 0 ||
    data.size < 1 ||
    data.totalElements < 0 ||
    data.totalPages < 0 ||
    data.content.length > data.size
  )
    throw contractError("장비 목록의 페이지 응답이 명세와 다릅니다.");
  if (data.totalPages !== Math.ceil(data.totalElements / data.size))
    throw contractError("장비 페이지의 전체 페이지 수를 확인해주세요.");
  return { ...data, content: data.content.map(equipmentView) };
}

export const equipmentService = {
  async list(
    {
      q,
      page = 0,
      size = 20,
      sort = "infoUpdatedAt,desc",
      institutionId,
      region,
      testType,
      availability,
      equipmentType,
      externalOnly,
      accreditedOnly,
      includeMock = apiConfig.includeMock,
    }: EquipmentFilters = {},
    signal?: AbortSignal,
  ) {
    return equipmentPage(
      responseData<Page<EquipmentDto>>(
        await apiClient.get("/equipment", {
          signal,
          params: {
            ...(q ? { q } : {}),
            page,
            size,
            sort,
            includeMock,
            ...(institutionId ? { institutionId } : {}),
            ...(region && region.length ? { region } : {}),
            ...(testType ? { testType } : {}),
            ...(availability ? { availability } : {}),
            ...(equipmentType ? { equipmentType } : {}),
            ...(externalOnly ? { externalOnly } : {}),
            ...(accreditedOnly ? { accreditedOnly } : {}),
          },
          paramsSerializer: { indexes: null },
        }),
      ),
    );
  },
  async catalog(signal?: AbortSignal) {
    const first = await this.list({}, signal);
    if (first.totalPages > 200)
      throw contractError(
        "전체 목록이 너무 큽니다. 서버 페이지 검색을 이용해주세요.",
      );
    const items = [...first.content];
    // 나머지 페이지는 순서대로 기다리지 않고 한꺼번에 요청 (17번 연속 대기 → 2번)
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => this.list({ page: i + 1 }, signal)),
    );
    for (const next of rest) {
      if (next.totalElements !== first.totalElements)
        throw contractError(
          "장비 목록이 조회 중 변경되었습니다. 다시 조회해주세요.",
        );
      items.push(...next.content);
    }
    if (new Set(items.map((item) => item.id)).size !== first.totalElements)
      throw contractError(
        "장비 페이지의 전체 건수와 항목이 일치하지 않습니다. 다시 조회해주세요.",
      );
    return items;
  },
  async specDefinitions(signal?: AbortSignal) {
    const defs = responseData<SpecDefinition[]>(await apiClient.get("/equipment/spec-definitions", { signal }));
    registerSpecLabels(Array.isArray(defs) ? defs : []);
    return defs;
  },
  async detail(id: ResourceId, signal?: AbortSignal) {
    if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0)
      throw contractError("장비 ID가 유효하지 않습니다.");
    return equipmentView(
      responseData<EquipmentDto>(await apiClient.get(`/equipment/${Number(id)}`, { signal })),
    );
  },
  /**
   * 사양서로 등록 칸 채우기 (백엔드 명세 §2-1 POST /equipment/spec-extractions, 2026-11-30)
   * multipart `file` 하나(PDF·HWPX·DOCX, 10MB·PDF 100쪽 이하). 저장하지 않고 초안만 돌려줌.
   * 응답은 보통 10~30초, 최대 약 90초 → 이 요청만 시간 제한 120초 (명세: 100초 이상)
   */
  async extractSpecs(file: File, signal?: AbortSignal) {
    const form = new FormData();
    form.append("file", file);
    const data = responseData<SpecExtraction>(
      await apiClient.post("/equipment/spec-extractions", form, { signal, timeout: 120_000 }),
    );
    if (!data || typeof data !== "object" || !data.equipment || !Array.isArray(data.specs) || !Array.isArray(data.testTypes))
      throw contractError("사양서 읽기 응답 형식을 확인해주세요.");
    return { ...data, warnings: Array.isArray(data.warnings) ? data.warnings : [] };
  },
};

/** POST /equipment/spec-extractions 응답 data — AI가 사양서에서 뽑은 장비 등록 초안 (DB 저장 없음) */
export interface SpecExtraction {
  fileName: string;
  /** PDF · HWPX · DOCX */
  fileType: string;
  /** POST /equipment 의 같은 이름 칸에 그대로. 문서에 없으면 null */
  equipment: {
    name: string | null; model: string | null; manufacturer: string | null; category: string | null;
    equipmentType: string | null; description: string | null;
  };
  /** 사양 사전 키만. 값·단위는 문서에 적힌 그대로(등록 때 서버가 기준 단위로 환산) */
  specs: {
    key: string; label: string; value: number | null; min: number | null; max: number | null; valueText: string | null;
    unit: string | null; evidence: string | null; confidence: number | null; needsReview: boolean; note: string | null;
  }[];
  testTypes: { code: string; nameKo: string | null; evidence: string | null }[];
  /** 사용자에게 보여 줄 안내 (제외한 사양과 이유, 찾지 못한 모델명 등) */
  warnings: string[];
}
