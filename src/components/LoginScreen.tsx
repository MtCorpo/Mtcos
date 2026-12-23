import { type FormEvent, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  TwitterAuthProvider,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, EyeOff, Loader2, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import { tx } from '../lib/i18n';
import type { Locale } from '../types/mtc';

interface LoginScreenProps {
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  authReady: boolean;
  cloudBusy: boolean;
  cloudError: string | null;
  onEnterGuestDemo: () => void;
  onRedeemCode: (raw: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
}

const LOGIN_GRAPHIC_SRC = './assets/aistudio/1797870491777_ca62ae5d.jpg';

function mapAuthError(err: unknown, locale: Locale): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return tx(locale, 'Invalid email address.', 'Wpisz poprawny adres e-mail.');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return tx(locale, 'Invalid email or password.', 'Nieprawidłowy e-mail lub hasło.');
    case 'auth/email-already-in-use':
      return tx(locale, 'Account already exists.', 'Konto z tym adresem e-mail już istnieje.');
    case 'auth/weak-password':
      return tx(locale, 'Password must be at least 6 characters.', 'Hasło musi mieć co najmniej 6 znaków.');
    case 'auth/operation-not-allowed':
      return tx(
        locale,
        'This sign-in provider is not enabled in Firebase Console yet.',
        'Ta metoda logowania nie jest jeszcze włączona w konsoli Firebase (Authentication → Sign-in method).',
      );
    case 'auth/popup-blocked':
      return tx(
        locale,
        'Popup blocked by browser.',
        'Przeglądarka zablokowała okno logowania. Zezwól na wyskakujące okna.',
      );
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/unauthorized-domain':
      return tx(
        locale,
        'Domain not authorized in Firebase Authentication.',
        'Domena nie jest jeszcze dodana do autoryzowanych domen w Firebase.',
      );
    case 'auth/too-many-requests':
      return tx(
        locale,
        'Too many attempts. Wait a moment.',
        'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.',
      );
    case 'auth/network-request-failed':
      return tx(locale, 'Network error.', 'Błąd sieci. Sprawdź połączenie z internetem.');
    default:
      return err instanceof Error ? err.message : tx(locale, 'Sign-in failed.', 'Logowanie nie powiodło się.');
  }
}

export function LoginScreen({
  locale,
  onChangeLocale,
  authReady,
  cloudBusy,
  cloudError,
  onEnterGuestDemo,
  onRedeemCode,
}: LoginScreenProps) {
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  const isLoading = busy || cloudBusy;
  const activeNotice =
    notice ?? (cloudError ? { kind: 'error' as const, text: cloudError } : null);

  const handleBack = () => {
    setIsSignupMode(false);
    setNotice(null);
  };

  const handleSignalCheck = () => {
    setNotice({
      kind: 'ok',
      text: tx(
        locale,
        authReady ? 'MTC OS Core ready.' : 'Initializing MTC OS Core…',
        authReady ? 'Połączenie z MTC OS Core aktywne.' : 'Inicjalizacja MTC OS Core…',
      ),
    });
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleFocusLogin = () => {
    emailInputRef.current?.focus();
  };

  const handleForgotPassword = async () => {
    const trimmed = identifier.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setNotice({
        kind: 'error',
        text: tx(
          locale,
          'Enter your email address first.',
          'Wpisz najpierw adres e-mail w polu powyżej.',
        ),
      });
      emailInputRef.current?.focus();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setNotice({
        kind: 'ok',
        text: tx(
          locale,
          'Password reset link sent.',
          'Link do resetu hasła został wysłany na podany e-mail.',
        ),
      });
    } catch (err) {
      const msg = mapAuthError(err, locale);
      if (msg) setNotice({ kind: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (isLoading) return;
    setNotice(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setNotice({
        kind: 'error',
        text: tx(
          locale,
          'Enter email or access code.',
          'Wpisz adres e-mail lub kod dostępu.',
        ),
      });
      emailInputRef.current?.focus();
      return;
    }

    // If user entered an RBAC/access code without '@', unlock directly via RBAC engine
    if (!isSignupMode && !trimmed.includes('@')) {
      setBusy(true);
      try {
        const res = await onRedeemCode(trimmed);
        if (!res.ok) {
          setNotice({ kind: 'error', text: res.message });
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!password) {
      setNotice({
        kind: 'error',
        text: tx(locale, 'Enter your password.', 'Wpisz hasło.'),
      });
      return;
    }

    if (isSignupMode && password.length < 6) {
      setNotice({
        kind: 'error',
        text: tx(locale, 'Password must be at least 6 characters.', 'Hasło musi mieć minimum 6 znaków.'),
      });
      return;
    }

    setBusy(true);
    try {
      if (isSignupMode) {
        const cred = await createUserWithEmailAndPassword(auth, trimmed, password);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // non-blocking
        }
        setNotice({
          kind: 'ok',
          text: tx(locale, 'Account created.', 'Konto MTC OS zostało utworzone.'),
        });
      } else {
        await signInWithEmailAndPassword(auth, trimmed, password);
      }
    } catch (err) {
      const msg = mapAuthError(err, locale);
      if (msg) setNotice({ kind: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleSocialLogin = async (providerKey: 'facebook' | 'whatsapp' | 'x') => {
    setNotice(null);
    if (providerKey === 'whatsapp') {
      setNotice({
        kind: 'error',
        text: tx(
          locale,
          'WhatsApp login is not supported directly by Firebase Auth. Use email/code or Demo mode.',
          'Logowanie WhatsApp wymaga zewnętrznej bramki OTP (brak natywnego wsparcia w Firebase). Użyj e-maila, kodu lub Trybu demo.',
        ),
      });
      return;
    }

    setBusy(true);
    try {
      const provider =
        providerKey === 'facebook' ? new FacebookAuthProvider() : new TwitterAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = mapAuthError(err, locale);
      if (msg) setNotice({ kind: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#040c14] flex items-center justify-center overflow-auto select-none">
      <div
        className="relative w-full max-w-[460px] aspect-[2928/4752] sm:h-[100dvh] sm:w-auto sm:max-w-[100vw] shrink-0 overflow-hidden"
        role="region"
        aria-label="MTC OS Logowanie"
      >
        {/* Exact untouched login graphic */}
        <img
          src={LOGIN_GRAPHIC_SRC}
          alt="MTC OS Operating System"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        />

        {/* Form strictly overlaid on the graphic's existing controls */}
        <form onSubmit={(e) => void handleSubmit(e)} className="absolute inset-0">
          {/* Top-left back arrow */}
          <button
            type="button"
            onClick={handleBack}
            aria-label={tx(locale, 'Back', 'Wstecz')}
            style={{ left: '3%', top: '1.2%', width: '7.8%', height: '3.8%' }}
            className="absolute rounded-full hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer"
          />

          {/* Top-right PL / EN */}
          <button
            type="button"
            onClick={() => onChangeLocale(locale === 'pl' ? 'en' : 'pl')}
            aria-label={tx(locale, 'Switch language', 'Zmień język')}
            style={{ left: '69.0%', top: '1.1%', width: '15.2%', height: '3.8%' }}
            className="absolute rounded-full hover:bg-cyan-400/15 active:bg-cyan-400/25 transition-colors cursor-pointer"
          />

          {/* Top-right signal icon */}
          <button
            type="button"
            onClick={handleSignalCheck}
            aria-label={tx(locale, 'Connection status', 'Status połączenia')}
            style={{ left: '85.5%', top: '1.1%', width: '6.5%', height: '3.8%' }}
            className="absolute rounded-full hover:bg-cyan-400/15 active:bg-cyan-400/25 transition-colors cursor-pointer"
          />

          {/* Top-right search icon */}
          <button
            type="button"
            onClick={handleFocusLogin}
            aria-label={tx(locale, 'Focus login field', 'Przejdź do pola logowania')}
            style={{ left: '92.8%', top: '1.1%', width: '6.2%', height: '3.8%' }}
            className="absolute rounded-full hover:bg-cyan-400/15 active:bg-cyan-400/25 transition-colors cursor-pointer"
          />

          {/* Email / identifier input (matches #131b26 box fill seamlessly) */}
          <input
            ref={emailInputRef}
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={
              isSignupMode
                ? tx(locale, 'New email address', 'Nowy adres e-mail')
                : tx(locale, 'Enter email / login', 'Wpisz e-mail / login')
            }
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            style={{ left: '24.8%', top: '52.72%', width: '58.4%', height: '3.85%' }}
            className="absolute [color-scheme:dark] bg-[#131b26] px-1.5 text-[clamp(12px,1.75vh,16px)] text-slate-100 placeholder:text-slate-400/80 focus:outline-none rounded-r-md select-text"
          />

          {/* Password input (matches #111925 box fill seamlessly) */}
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete={isSignupMode ? 'new-password' : 'current-password'}
            style={{ left: '24.8%', top: '61.46%', width: '52.4%', height: '3.85%' }}
            className="absolute [color-scheme:dark] bg-[#111925] px-1.5 text-[clamp(12px,1.75vh,16px)] text-slate-100 placeholder:text-slate-400/75 focus:outline-none select-text"
          />

          {/* Eye visibility toggle inside password box */}
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword
                ? tx(locale, 'Hide password', 'Ukryj hasło')
                : tx(locale, 'Show password', 'Pokaż hasło')
            }
            style={{ left: '77.8%', top: '61.35%', width: '6.3%', height: '4.05%' }}
            className={`absolute flex items-center justify-center rounded-r-md transition-colors cursor-pointer ${
              showPassword ? 'bg-[#111925] text-cyan-300' : 'hover:bg-white/10 text-transparent'
            }`}
          >
            {showPassword && <EyeOff className="h-[58%] w-[58%]" />}
          </button>

          {/* Zapomniałeś hasła? */}
          <button
            type="button"
            onClick={() => void handleForgotPassword()}
            aria-label={tx(locale, 'Forgot password?', 'Zapomniałeś hasła?')}
            style={{ left: '60.0%', top: '66.4%', width: '25.2%', height: '2.7%' }}
            className="absolute rounded hover:bg-cyan-400/10 active:bg-cyan-400/20 transition-colors cursor-pointer"
          />

          {/* Zaloguj się (primary blue button) */}
          <button
            type="submit"
            disabled={isLoading}
            aria-label={
              isSignupMode
                ? tx(locale, 'Create MTC OS account', 'Utwórz konto MTC OS')
                : tx(locale, 'Sign in', 'Zaloguj się')
            }
            style={{ left: '18.09%', top: '70.74%', width: '66.55%', height: '4.63%' }}
            className={`absolute rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 ${
              isSignupMode
                ? 'bg-[linear-gradient(90deg,#0284c7_0%,#06b6d4_100%)] text-white text-[clamp(12px,1.75vh,16px)] font-semibold shadow-lg'
                : 'hover:bg-white/12 active:bg-white/20'
            } disabled:opacity-70`}
          >
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin text-white drop-shadow" />
            ) : isSignupMode ? (
              <span>{tx(locale, 'Create account', 'Utwórz konto')}</span>
            ) : null}
          </button>

          {/* Wejdź jako gość / Tryb demo */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onEnterGuestDemo()}
            aria-label={tx(locale, 'Enter as guest / Demo mode', 'Wejdź jako gość / Tryb demo')}
            style={{ left: '18.09%', top: '77.1%', width: '66.55%', height: '4.85%' }}
            className="absolute rounded-lg hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer disabled:opacity-60"
          />

          {/* Facebook tile */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleSocialLogin('facebook')}
            aria-label="Facebook"
            style={{ left: '18.09%', top: '87.55%', width: '20.82%', height: '4.8%' }}
            className="absolute rounded-lg hover:bg-blue-400/15 active:bg-blue-400/25 transition-colors cursor-pointer disabled:opacity-60"
          />

          {/* WhatsApp tile */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleSocialLogin('whatsapp')}
            aria-label="WhatsApp"
            style={{ left: '41.13%', top: '87.55%', width: '20.99%', height: '4.8%' }}
            className="absolute rounded-lg hover:bg-emerald-400/15 active:bg-emerald-400/25 transition-colors cursor-pointer disabled:opacity-60"
          />

          {/* X tile */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleSocialLogin('x')}
            aria-label="X"
            style={{ left: '64.33%', top: '87.55%', width: '20.99%', height: '4.8%' }}
            className="absolute rounded-lg hover:bg-white/15 active:bg-white/25 transition-colors cursor-pointer disabled:opacity-60"
          />

          {/* Utwórz konto MTC OS */}
          <button
            type="button"
            onClick={() => {
              setIsSignupMode((prev) => !prev);
              setNotice(null);
              emailInputRef.current?.focus();
            }}
            aria-label={tx(locale, 'Create MTC OS account', 'Utwórz konto MTC OS')}
            style={{ left: '47.5%', top: '94.35%', width: '29.5%', height: '2.8%' }}
            className="absolute rounded hover:bg-cyan-400/15 active:bg-cyan-400/25 transition-colors cursor-pointer"
          />
        </form>

        {/* Transient status/error message — hidden when idle so graphic remains completely untouched */}
        {activeNotice && (
          <div
            role={activeNotice.kind === 'error' ? 'alert' : 'status'}
            className={`absolute left-[14%] right-[14%] top-[6.5%] z-30 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-snug backdrop-blur-md shadow-xl ${
              activeNotice.kind === 'error'
                ? 'border-rose-400/50 bg-rose-950/90 text-rose-100'
                : 'border-emerald-400/50 bg-emerald-950/90 text-emerald-100'
            }`}
          >
            {activeNotice.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
            )}
            <span className="flex-1 select-text">{activeNotice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
