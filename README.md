# <img src="public/favicon.svg" width="32" alt="" /> ASTRA 프런트엔드

> 기업·시험기관·대학이 우주항공 시험장비를 검색·비교하고, 시험 의뢰부터 검토·예약·결과 확인까지 한곳에서 진행하는 웹 애플리케이션

![Project status](https://img.shields.io/badge/status-in%20progress-orange)
![Started](https://img.shields.io/badge/started-2026--11--07-blue)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

이 프로젝트는 **2026년 11월 7일에 시작한 AI 디자인 캡스톤 7조 팀 프로젝트**이며 현재 진행 중입니다. 이 저장소는 화면(프런트엔드)을 맡고, API 서버는 [Astra_Back](https://github.com/capstoneastra/Astra_Back)에 있습니다.

| 항목 | 내용 |
| --- | --- |
| 📅 프로젝트 기간 | **2026.11.07 ~ 진행 중** (프런트엔드 저장소 2026.11.19 시작) |
| 🎨 프런트엔드 | 윤준수 · 주현욱 · 이연지 · 김홍인 |
| 🧑‍💻 백엔드 | 윤준수 · 주현욱 · 허영재 ([Astra_Back](https://github.com/capstoneastra/Astra_Back)) |

## 🎬 시연

| 로그인 (체험 계정 바로 로그인) | 기업 대시보드 |
|---|---|
| ![로그인](docs/images/login.png) | ![기업 대시보드](docs/images/dashboard-company.png) |
| **시험장비 검색 (자연어 조건 검색)** | **시험 의뢰 관리** |
| ![시험장비 검색](docs/images/equipment-search.png) | ![시험 의뢰 관리](docs/images/requests.png) |
| **기관 대시보드** | **시험 예약 캘린더** |
| ![기관 대시보드](docs/images/dashboard-institution.png) | ![시험 예약 캘린더](docs/images/calendar.png) |
| **관리자 대시보드** | |
| ![관리자 대시보드](docs/images/dashboard-admin.png) | |

> 화면은 로컬 실행 기준이며, 백엔드의 시연 의뢰 생성 스크립트로 데이터를 채운 상태입니다.

## 🧰 기술 스택

| 영역 | 기술 | 활용 |
| --- | --- | --- |
| **화면 및 스타일** | `React 18` · `Tailwind CSS 4` · `lucide-react` | 대시보드와 업무 화면 구성, 공통 UI 스타일과 아이콘 |
| **라우팅** | `React Router 7` | 로그인과 워크스페이스 화면 전환 |
| **API 연동** | `TanStack Query 5` · `Axios` | 서버 데이터 조회·캐싱과 HTTP 요청 처리 |
| **개발 및 빌드** | `TypeScript` · `Vite` · `ESLint` | 타입 검사, 개발 서버 실행과 배포용 번들 생성, 코드 검사 |

## ✨ 주요 화면

| 화면 | 주요 작업 |
| --- | --- |
| 🔐 로그인·계정 | 이메일 로그인, 회원가입(이메일 인증 → 관리자 승인), 이메일(아이디) 찾기·비밀번호 재설정, **체험 계정 바로 로그인** |
| 📊 대시보드 | 소속과 역할에 맞는 업무 현황, 처리할 의뢰, 예정된 시험 일정 확인. 기관은 '장비 운영 / 내 의뢰'를 전환 |
| 🔍 시험장비 검색 | "진동시험 15kg 20~2000Hz" 같은 문장 검색, 상세 사양 탐색, 후보 장비 비교, 가상 시뮬레이션 확인 |
| 📝 시험 의뢰·예약 | AI 간편 의뢰(조건 → 장비 → 의뢰서, 추천 조건 카드), 의뢰서 제출, 접수한 의뢰 검토와 보완 요청, 예약 일정 확인 |
| 💬 AI 어시스턴트 | 상담을 통한 시험 조건 정리, 장비 매칭, 의뢰서 초안 작성, 새 상담·이전 상담 목록과 삭제 |
| 🏭 운영 관리 | 보유 장비 등록·수정, 장비 사양서를 AI가 읽어 등록 칸 자동 채우기, 관리자 계정의 회원·기관 가입 승인 |

화면 너비·높이에 맞춰 배치가 바뀝니다. 가로 1024px·세로 720px 이상이면 대시보드를 한 화면에 맞추고, 그보다 낮은 노트북 화면에서는 페이지를 스크롤하되 카드 목록은 카드 안에서 넘깁니다.

## 🗂️ 폴더 구조

```text
.
├── docs/             기능 명세, API 명세, 연동 인수인계 문서, 화면 캡처(images/)
├── public/           파비콘 등 정적 리소스
├── src/
│   ├── api/         공통 HTTP 클라이언트, API 설정과 오류 처리
│   ├── auth/        로그인·회원가입·계정 찾기, 세션과 권한 처리
│   ├── components/  업무 화면과 공용 UI 컴포넌트
│   ├── context/     워크스페이스에서 공유하는 상태
│   ├── data/        사이드바 메뉴 정의
│   ├── domain/      일정·시뮬레이션 데이터 가공과 업무 상수
│   ├── hooks/       데이터 조회·요청과 화면 상태 관리 로직
│   ├── services/    업무 기능별 API 호출과 응답 타입
│   ├── styles/      화면별 스타일과 디자인 토큰
│   ├── theme/       테마 전환과 설정 저장
│   ├── App.tsx      인증 화면과 워크스페이스 구성
│   └── main.tsx     React 앱 진입점
├── index.html        Vite HTML 진입점
├── package.json      의존성과 실행 명령
└── vite.config.ts    개발 서버와 번들 설정
```

## 🚀 바로 실행하기

```bash
npm i
npm run dev
```

브라우저에서 표시되는 주소(기본 `http://localhost:5173`)로 접속합니다.

| 환경 변수 (`.env.local`) | 기본값 | 설명 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | 백엔드 주소. 예: `https://<서버 주소>/api/v1` |
| `VITE_INCLUDE_MOCK_DATA` | 켜짐 | 시연용 장비(`isMock`)를 목록에 섞어 보여 줍니다. 운영에서는 `false`로 끕니다 |

- 요청·응답 형식은 [API 명세](docs/api-spec.md)를 그대로 따르며, 화면에 미리 넣어 둔 시연 데이터는 없습니다.
- 로컬 백엔드를 쓸 때는 백엔드 `.env`의 `CORS_ALLOWED_ORIGINS`에 이 주소(`http://localhost:5173`)가 들어 있어야 합니다(백엔드 기본값).

### 🔑 체험 계정 바로 로그인

관계자가 바로 써 볼 수 있도록 로그인 화면 아래에 **기관 · 기업 · 관리자** 버튼을 두었습니다. 누르면 백엔드 DB의 시연 계정(V18)으로 바로 로그인합니다.

| 버튼 | 계정 | 비밀번호 |
| --- | --- | --- |
| 기관 | `lab1@astra.kr` (미리내우주환경시험센터) | `1234` |
| 기업 | `company@astra.kr` (가상 A기업) | `1234` |
| 관리자 | `admin@astra.kr` (ASTRA 플랫폼 운영) | `1234` |

> ⚠️ 시연용 기능입니다. 실제 서비스 전에는 `src/auth/LoginPage.tsx`의 `demoAccounts` 목록과 버튼 묶음을 지워야 합니다.

## ✅ 빌드 및 검사

| 명령 | 용도 |
| --- | --- |
| `npm run build` | 타입 검사 후 배포용 파일을 `dist/`에 생성 |
| `npm run preview` | 빌드된 `dist/`를 로컬에서 확인 |
| `npm run lint` | 소스와 설정을 ESLint로 검사 |

`dist/`는 빌드로 생성되며 Git에서 제외됩니다.

## 📚 관련 문서

- 화면별 기능과 구현 범위는 [업무 기능 명세](docs/functional-spec.md)
- 요청·응답 형식과 API 계약은 [API 명세](docs/api-spec.md)
- 연동 환경과 서버 검증 항목은 [백엔드 연동 인수인계](docs/backend-handoff.md)
- 사용하는 라이브러리와 프레임워크는 [기술 스택](docs/tech-stack.md)
- Mock 정리 이력은 [Mock 정리 기록](docs/mock-cleanup.md)
- 2026-11 피드백 반영 내용은 [UI 개선 기록](docs/ui-improvements-2026-11.md)
- 작업 기록은 [윤준수 작업 기록](docs/worklog.md) · [주현욱 작업 현황](docs/dev-status.md)
