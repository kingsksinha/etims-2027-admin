import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { loginAdmin } from '../utils/apiClient';
import { useToast } from '../context/ToastContext';

const IDLE_WARNING_MS = 25 * 60 * 1000;
const AUTO_LOCK_MS = 30 * 60 * 1000;
const LOCK_STORAGE_KEY = 'etims_admin_locked';

interface SessionTimeoutGuardProps {
  userEmail: string;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function SessionTimeoutGuard({ userEmail }: SessionTimeoutGuardProps) {
  const { addToast } = useToast();
  const [idleTime, setIdleTime] = useState(0);
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(LOCK_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [shakeError, setShakeError] = useState(false);
  const lastResetRef = useRef<number>(0);

  const showWarning = !isLocked && idleTime >= IDLE_WARNING_MS && idleTime < AUTO_LOCK_MS;

  const resetActivity = useCallback(() => {
    if (isLocked) return;
    setIdleTime(0);
  }, [isLocked]);

  useEffect(() => {
    if (isLocked) return;
    const interval = window.setInterval(() => {
      setIdleTime((prev) => {
        const next = prev + 1000;
        if (next >= AUTO_LOCK_MS) {
          try {
            sessionStorage.setItem(LOCK_STORAGE_KEY, '1');
          } catch {
            // ignore storage errors
          }
          setIsLocked(true);
          return AUTO_LOCK_MS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isLocked]);

  useEffect(() => {
    if (isLocked) return;

    const handleActivity = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('[data-timeout-banner="true"]')) {
        return;
      }
      const now = Date.now();
      if (now - lastResetRef.current < 1000) return;
      lastResetRef.current = now;
      setIdleTime(0);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll'] as const;
    for (const ev of events) {
      window.addEventListener(ev, handleActivity, { passive: true });
    }
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, handleActivity);
      }
    };
  }, [isLocked]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setUnlocking(true);
    try {
      const res = await loginAdmin(userEmail, password);
      if (res.ok) {
        try {
          sessionStorage.removeItem(LOCK_STORAGE_KEY);
        } catch {
          // ignore
        }
        setIdleTime(0);
        setIsLocked(false);
        setPassword('');
        addToast('Session restored', 'info');
      } else {
        setShakeError(true);
        addToast(res.message || 'Incorrect password', 'error');
        window.setTimeout(() => setShakeError(false), 400);
      }
    } catch {
      setShakeError(true);
      addToast('Unable to verify password. Please try again.', 'error');
      window.setTimeout(() => setShakeError(false), 400);
    } finally {
      setUnlocking(false);
    }
  };

  if (isLocked) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Session locked"
        className="no-print fixed inset-0 bg-[#FAF8F5]/95 backdrop-blur-md z-[200] flex items-center justify-center p-4"
      >
        <div className="rounded-3xl border border-[#BF982E]/40 bg-white p-8 shadow-2xl max-w-md w-full text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7B1123]/10 border border-[#7B1123]/25 text-[#7B1123]">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h2 className="font-heading text-2xl font-black text-[#1C1917]">Session Locked</h2>
            <p className="text-xs text-[#57534E]">
              Enter password for <strong className="text-[#1C1917]">{userEmail}</strong> to resume
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3 text-left">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Secretariat password"
              aria-label="Password to unlock session"
              autoFocus
              required
              className={`w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-4 py-2.5 text-sm text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none ${
                shakeError ? 'animate-shake border-red-400' : ''
              }`}
            />
            <button
              type="submit"
              disabled={unlocking}
              className="w-full rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2.5 text-sm font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
            >
              {unlocking ? 'Verifying...' : 'Unlock'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!showWarning) return null;

  const countdown = formatCountdown(AUTO_LOCK_MS - idleTime);

  return (
    <div
      data-timeout-banner="true"
      role="alert"
      className="no-print fixed top-0 inset-x-0 z-[150] bg-amber-100 border-b border-amber-300 px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
    >
      <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-amber-950">
        <span>⏰ Session expires in 5 minutes due to inactivity</span>
        <span className="font-mono font-bold rounded-md bg-amber-200/80 px-2 py-0.5 text-amber-900">
          {countdown}
        </span>
      </div>
      <button
        type="button"
        onClick={resetActivity}
        className="bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-4 py-1.5 text-sm font-bold cursor-pointer"
      >
        Stay Active
      </button>
    </div>
  );
}
