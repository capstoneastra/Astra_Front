import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useLocation } from "react-router";
import AuthCardLink from "./AuthCardLink";
import { useAuth } from "./context";

const rememberedEmailKey = "astra.auth.remembered-email";
const accountStatus: Record<string, string> = {
  PENDING: "관리자 승인 대기 중입니다.",
  REJECTED: "가입이 반려되었습니다.",
  SUSPENDED: "이용이 정지된 계정입니다.",
};

// 시연용: 관계자가 바로 체험할 수 있도록 소속별 시연 계정으로 한 번에 로그인한다.
// 계정은 백엔드 DB 시연 계정(V18__simple_demo_accounts.sql)과 같다. 시연이 끝나면 이 목록과 아래 버튼 묶음을 지우면 된다.
const demoPassword = "1234";
const demoAccounts = [
  { label: "기관", email: "lab1@astra.kr" },
  { label: "기업", email: "company@astra.kr" },
  { label: "관리자", email: "admin@astra.kr" },
] as const;

function readRememberedEmail() {
  try {
    return window.localStorage.getItem(rememberedEmailKey) ?? "";
  } catch {
    return "";
  }
}

function rememberEmail(email: string) {
  try {
    if (email) window.localStorage.setItem(rememberedEmailKey, email);
    else window.localStorage.removeItem(rememberedEmailKey);
  } catch {
    // Remembering an email address is optional.
  }
}

export default function LoginPage() {
  const { login, error } = useAuth();
  const routeState = useLocation().state;
  const signupPending = routeState?.signupPending === true;
  const passwordReset = routeState?.passwordReset === true; // v17: 계정 찾기에서 비밀번호를 바꾼 뒤
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(() => (typeof routeState?.email === "string" && routeState.email) || readRememberedEmail());
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => Boolean(readRememberedEmail()));
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState<{ field: "email" | "password"; message: string } | null>(null);

  const demoLogin = async (address: string) => {
    if (busy) return;
    setValidation(null);
    setEmail(address);
    setBusy(true);
    try {
      await login(address, demoPassword);
    } finally {
      setBusy(false);
      setPassword("");
      setShowPassword(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!address || emailInput.current?.validity.typeMismatch) {
      setValidation({
        field: "email",
        message: address ? "이메일 형식을 확인해 주세요." : "이메일을 입력해 주세요.",
      });
      emailInput.current?.focus();
      return;
    }
    if (!password) {
      setValidation({ field: "password", message: "비밀번호를 입력해 주세요." });
      passwordInput.current?.focus();
      return;
    }
    setValidation(null);
    setBusy(true);
    try {
      if (await login(address, password)) rememberEmail(remember ? address : "");
    } finally {
      setBusy(false);
      setPassword("");
      setShowPassword(false);
    }
  };

  const account = error?.code === "ACCOUNT_NOT_ACTIVE" ? error.details : null;
  const message = validation?.message ?? (account && accountStatus[account.status]) ?? error?.message;

  return (
    <div className="login-card">
      <h1 id="auth-card-heading" tabIndex={-1}>로그인</h1>
      <p className="login-card__intro">등록한 이메일로 로그인해 주세요.</p>
      {signupPending && (
        <p className="login-feedback login-feedback--success" role="status">
          가입 신청이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.
        </p>
      )}
      {passwordReset && (
        <p className="login-feedback login-feedback--success" role="status">
          비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.
        </p>
      )}
      <form noValidate onSubmit={submit} aria-busy={busy}>
        <label className="login-card__label" htmlFor="login-email">이메일</label>
        <div className="login-input" data-invalid={validation?.field === "email"}>
          <Mail size={17} aria-hidden="true" />
          <input
            ref={emailInput}
            id="login-email"
            name="email"
            type="email"
            placeholder="name@company.com"
            autoComplete="username"
            required
            value={email}
            disabled={busy}
            aria-invalid={validation?.field === "email" || undefined}
            aria-describedby={validation?.field === "email" ? "login-message" : undefined}
            onChange={(event) => { setEmail(event.target.value); setValidation(null); }}
          />
        </div>
        <label className="login-card__label login-card__label--password" htmlFor="login-password">비밀번호</label>
        <div className="login-input" data-invalid={validation?.field === "password"}>
          <LockKeyhole size={17} aria-hidden="true" />
          <input
            ref={passwordInput}
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="비밀번호를 입력하세요"
            autoComplete="current-password"
            required
            value={password}
            disabled={busy}
            aria-invalid={validation?.field === "password" || undefined}
            aria-describedby={validation?.field === "password" ? "login-message" : undefined}
            onChange={(event) => { setPassword(event.target.value); setValidation(null); }}
          />
          <button
            type="button"
            className="login-password-toggle"
            aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 표시"}
            aria-pressed={showPassword}
            disabled={busy}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
          </button>
        </div>
        <div className="login-card__options">
          <label className="login-remember">
            <input
              type="checkbox"
              checked={remember}
              disabled={busy}
              onChange={(event) => {
                setRemember(event.target.checked);
                if (!event.target.checked) rememberEmail("");
              }}
            />
            이메일 기억하기
          </label>
          <span className="login-card__links">
            <AuthCardLink className="login-signup-link login-signup-link--muted" to="/auth/recover">계정 찾기</AuthCardLink>
            <AuthCardLink className="login-signup-link" to="/auth/signup">회원가입</AuthCardLink>
          </span>
        </div>
        <button className="login-submit" type="submit" disabled={busy}>
          {busy ? "로그인 확인 중…" : "로그인"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {message && (
          <p id="login-message" className="login-feedback" role="alert">
            {message}
            {!validation && account?.rejectReason && <><br />{account.rejectReason}</>}
          </p>
        )}
      </form>
      <div className="login-demo" role="group" aria-labelledby="login-demo-title">
        <p id="login-demo-title" className="login-demo__title">체험 계정으로 바로 로그인</p>
        <div className="login-demo__buttons">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              className="login-demo__button"
              disabled={busy}
              title={account.email}
              onClick={() => demoLogin(account.email)}
            >
              {account.label}
            </button>
          ))}
        </div>
      </div>
      <p className="login-card__note">신규 계정은 관리자 승인 후 이용할 수 있습니다.</p>
    </div>
  );
}
