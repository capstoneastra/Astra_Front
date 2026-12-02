import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { Building2, Clock3, FlaskConical, Search, Telescope, X } from "lucide-react";
import { clearRecentSearches, readRecentSearches, removeRecentSearch } from "../../domain/recentSearches";

/**
 * 헤더 빠른 검색 (v7)
 * - 모달 없이 그 자리에서 검색창이 살짝 넓어지고, 단축키 표시는 사라집니다.
 * - 비어 있을 때: 최근 검색어 / 입력 중: 자동 완성(장비·기관·시험 종류 + 일치하는 최근 검색어)
 * - ↑↓ 로 고르고 Enter, Esc 로 닫기. Ctrl/⌘+K 로 어디서든 바로 입력.
 */
export interface SearchSuggestion {
  kind: "equipment" | "institution" | "testType";
  label: string;
  sub?: string;
  /** 고르면 실행할 검색 */
  query: string;
  options?: { institutionId?: number; testType?: string };
}
/** 한 글자씩 자모로 풀어 쓴 문자열 + 자모 위치 → 원래 글자 위치 (조합 중인 한글도 바로 맞추고, 강조 범위를 되돌려 찾기 위해) */
interface Folded { jamo: string; map: number[] }
/** 미리 풀어 둔 자동 완성 후보 — 글자를 칠 때마다 다시 계산하지 않도록 */
interface Indexed { s: SearchSuggestion; key: string; label: Folded; text: string; initials: string }
type Item =
  | { type: "recent"; label: string }
  | { type: "suggest"; s: SearchSuggestion; key: string; label: Folded }
  | { type: "recommend"; s: SearchSuggestion; key: string };

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const KIND_ICON = { equipment: Telescope, institution: Building2, testType: FlaskConical } as const;
const KIND_LABEL = { equipment: "장비", institution: "기관", testType: "시험 종류" } as const;

export default function QuickSearch({ userId, placeholder, sources, recommendations = [], onSearch }: {
  userId: number | string;
  placeholder: string;
  sources: SearchSuggestion[];
  /** 검색창이 비어 있을 때 보여줄 추천 검색어 (최근 검색어가 없어도 항상 표시) */
  recommendations?: SearchSuggestion[];
  onSearch: (query: string, options?: SearchSuggestion["options"]) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);

  // 후보는 바뀔 때만 한 번 풀어 둠. 이름·소속이 같은 장비는 하나만 (같은 key 로 목록이 뒤섞이지 않게)
  const index = useMemo<Indexed[]>(() => {
    const seen = new Set<string>();
    const out: Indexed[] = [];
    for (const s of sources) {
      const key = `${s.kind}:${s.label}:${s.sub ?? ""}:${s.query}:${s.options?.institutionId ?? ""}:${s.options?.testType ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ s, key, label: fold(s.label), text: fold(`${s.label} ${s.sub ?? ""}`).jamo, initials: initials(s.label) });
    }
    return out;
  }, [sources]);

  const term = query.trim().toLowerCase();
  const termJamo = useMemo(() => fold(term).jamo, [term]);
  const items: Item[] = useMemo(() => {
    if (!term) return [
      ...recent.slice(0, 5).map((label) => ({ type: "recent", label }) as Item),
      ...recommendations.map((s, i) => ({ type: "recommend", s, key: `c:${s.kind}:${s.label}:${i}` }) as Item),
    ];
    const recentHits: Item[] = recent
      .filter((r) => r.toLowerCase() !== term && fold(r).jamo.includes(termJamo))
      .slice(0, 2)
      .map((label) => ({ type: "recent", label }));
    const scored: { x: Indexed; score: number }[] = [];
    for (const x of index) {
      const at = x.label.jamo.indexOf(termJamo);
      const score = at === 0 ? 0 : at > 0 ? 1 : x.text.includes(termJamo) ? 2 : x.initials.includes(term) ? 3 : -1;
      if (score >= 0) scored.push({ x, score });
    }
    scored.sort((a, b) => a.score - b.score || a.x.s.label.length - b.x.s.label.length);
    return [
      ...recentHits,
      ...scored.slice(0, 7).map(({ x }) => ({ type: "suggest", s: x.s, key: `s:${x.key}`, label: x.label }) as Item),
    ];
  }, [term, termJamo, recent, index, recommendations]);

  const show = open && (items.length > 0 || Boolean(term));
  // 검색어가 바뀌면 목록을 맨 위부터, 화살표로 고른 줄은 보이는 곳으로
  useEffect(() => { if (panel.current) panel.current.scrollTop = 0; }, [term]);
  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  const focus = () => {
    setRecent(readRecentSearches(userId));
    setOpen(true);
  };
  const close = () => { setOpen(false); setActive(-1); };
  const run = (q: string, options?: SearchSuggestion["options"]) => {
    onSearch(q.trim(), options);
    setQuery("");
    close();
    input.current?.blur();
  };
  const choose = (item: Item) => (item.type === "recent" ? run(item.label) : run(item.s.query, item.s.options));
  // 검색에 집중: 열려 있는 동안 화면 나머지를 살짝 어둡게
  useEffect(() => {
    document.body.classList.toggle("qsearch-open", open);
    return () => document.body.classList.remove("qsearch-open");
  }, [open]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    };
    document.addEventListener("keydown", shortcut);
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", shortcut); document.removeEventListener("pointerdown", outside); };
  }, []);

  const onKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Enter·Esc 는 조합을 끝내는 키 — 여기서 검색하면 마지막 글자가 입력칸에 남음
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      if (event.key === "Enter" || event.key === "Escape") return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) focus();
      const n = items.length;
      if (!n) return;
      setActive((a) => (event.key === "ArrowDown" ? (a + 1) % n : (a - 1 + n) % n));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0 && items[active]) choose(items[active]); else run(query);
    } else if (event.key === "Escape") {
      if (query) setQuery(""); else { close(); input.current?.blur(); }
    }
  };

  return (
    <div ref={root} className={`qsearch${open ? " is-open" : ""}${query ? " has-value" : ""}`}>
      <div className="qsearch__field" onClick={() => input.current?.focus()}>
        <Search size={16} aria-hidden="true" className="qsearch__icon" />
        <input
          ref={input} id={`${id}-input`} value={query} placeholder={placeholder} autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined} aria-label={placeholder}
          onFocus={focus} onChange={(e) => { setQuery(e.target.value); setActive(-1); if (!open) setOpen(true); }} onKeyDown={onKey}
        />
        {query
          ? <button type="button" className="qsearch__clear" aria-label="검색어 지우기" onClick={(e) => { e.stopPropagation(); setQuery(""); input.current?.focus(); }}><X size={14} /></button>
          : <kbd className="qsearch__kbd" aria-hidden="true"><b>{isMac ? "⌘" : "Ctrl"}</b><b>K</b></kbd>}
      </div>

      <div ref={panel} className={`qsearch__panel${show ? " is-shown" : ""}`} id={`${id}-list`} role="listbox" aria-label="검색 제안">
        {!term && recent.length > 0 && (
          <div className="qsearch__head">
            <span>최근 검색</span>
            <button type="button" className="text-link" onClick={() => { clearRecentSearches(userId); setRecent([]); input.current?.focus(); }}>전체 삭제</button>
          </div>
        )}
        {items.map((item, index) => {
          const selected = index === active;
          if (item.type === "recommend") {
            const first = index === 0 || items[index - 1].type !== "recommend";
            const Icon = KIND_ICON[item.s.kind];
            return (
              <Fragment key={item.key}>
                {first && <div className="qsearch__head qsearch__head--rec"><span>추천 검색어</span><small>{recent.length ? "" : "자주 찾는 시험과 장비가 많은 기관"}</small></div>}
                <div id={`${id}-opt-${index}`} role="option" aria-selected={selected} className={`qsearch__item qsearch__item--rec${selected ? " is-active" : ""}`}
                  onPointerDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
                  <Icon size={14} aria-hidden="true" className="qsearch__item-icon" />
                  <span className="qsearch__label"><span>{item.s.label}</span>{item.s.sub && <small>{item.s.sub}</small>}</span>
                  <span className="qsearch__kind">{KIND_LABEL[item.s.kind]}</span>
                </div>
              </Fragment>
            );
          }
          const common = { id: `${id}-opt-${index}`, role: "option", "aria-selected": selected } as const;
          if (item.type === "recent") return (
            <div {...common} key={`r:${item.label}`} className={`qsearch__item${selected ? " is-active" : ""}`}
              onPointerDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
              <Clock3 size={14} aria-hidden="true" className="qsearch__item-icon" />
              <span className="qsearch__label"><span>{highlight(item.label, fold(item.label), termJamo)}</span></span>
              <button type="button" className="qsearch__remove" aria-label={`${item.label} 최근 검색에서 삭제`}
                onClick={(e) => { e.stopPropagation(); removeRecentSearch(userId, item.label); setRecent(readRecentSearches(userId)); }}>
                <X size={12} />
              </button>
            </div>
          );
          const Icon = KIND_ICON[item.s.kind];
          return (
            <div {...common} key={item.key} className={`qsearch__item${selected ? " is-active" : ""}`}
              onPointerDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
              <Icon size={14} aria-hidden="true" className="qsearch__item-icon" />
              <span className="qsearch__label"><span>{highlight(item.s.label, item.label, termJamo)}</span>{item.s.sub && <small>{item.s.sub}</small>}</span>
              <span className="qsearch__kind">{KIND_LABEL[item.s.kind]}</span>
            </div>
          );
        })}
        {term && items.length === 0 && (
          <p className="qsearch__empty">일치하는 장비·기관·시험 종류가 없어요. Enter 로 전체 검색해 보세요.</p>
        )}
        {term && (
          <div id={`${id}-opt-all`} role="option" aria-selected={false} className="qsearch__item qsearch__item--all"
            onPointerDown={(e) => e.preventDefault()} onClick={() => run(query)}>
            <Search size={14} aria-hidden="true" className="qsearch__item-icon" />
            <span className="qsearch__label"><span>‘{query.trim()}’ 전체 검색</span></span>
            <span className="qsearch__kind">Enter</span>
          </div>
        )}
      </div>
      {createPortal(<div className={`qsearch-backdrop${open ? " is-shown" : ""}`} aria-hidden="true" />, document.body)}
    </div>
  );
}

/** 자모 단위로 맞은 범위를 원래 글자 범위로 되돌려 강조 (조합 중인 글자도 그 글자까지 강조) */
function highlight(text: string, folded: Folded, termJamo: string): ReactNode {
  if (!termJamo) return text;
  const at = folded.jamo.indexOf(termJamo);
  if (at < 0) return text;
  const start = folded.map[at];
  const end = folded.map[at + termJamo.length - 1] + 1;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

/** 한글 초성 검색 (예: "ㅇㅈㄱ" → 열진공) */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅗㅏ", "ㅗㅐ", "ㅗㅣ", "ㅛ", "ㅜ", "ㅜㅓ", "ㅜㅔ", "ㅜㅣ", "ㅠ", "ㅡ", "ㅡㅣ", "ㅣ"];
const JONG = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
/** 입력칸에 낱자로 남는 겹자모 (예: 조합 중 'ㄺ', 'ㅘ') */
const COMPOUND: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};
/**
 * 한글을 자모로 풀어 소문자로 (예: "열진" → "ㅇㅕㄹㅈㅣㄴ").
 * 조합 중인 "열ㅈ"·"열지" 도 "열진공"의 앞부분으로 맞아, 한 글자를 다 치기 전에도 결과가 사라지지 않음
 */
function fold(text: string): Folded {
  let jamo = "";
  const map: number[] = [];
  const push = (part: string, at: number) => {
    jamo += part;
    for (let k = 0; k < part.length; k += 1) map.push(at);
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const code = ch.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) {
      push(CHO[Math.floor(code / 588)] + JUNG[Math.floor((code % 588) / 28)] + JONG[code % 28], i);
    } else {
      push(COMPOUND[ch] ?? ch.toLowerCase(), i);
    }
  }
  return { jamo, map };
}
function initials(text: string) {
  return [...text].map((ch) => {
    const code = ch.charCodeAt(0) - 0xac00;
    return code >= 0 && code < 11172 ? CHO[Math.floor(code / 588)] : ch.toLowerCase();
  }).join("");
}
