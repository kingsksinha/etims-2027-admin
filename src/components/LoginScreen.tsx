import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { loginAdmin } from '../utils/apiClient';
import type { AdminUser } from '../types';

interface LoginScreenProps {
  onSuccess: (user: AdminUser) => void;
}

export default function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await loginAdmin(email.trim(), password);
      if (result.ok && result.user) {
        onSuccess(result.user);
      } else {
        setError(result.message || 'Invalid Secretariat credentials.');
      }
    } catch {
      setError('Unable to reach authentication service.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md rounded-3xl border border-[#BF982E]/45 bg-white p-7 sm:p-9 shadow-xl space-y-6">
        <div className="text-center space-y-2.5">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <img
              src="/assets/nsit-seal.png"
              alt="NSIT Seal"
              className="h-10 w-10 rounded-full border border-[#BF982E]/40 bg-white p-0.5 object-contain"
            />
            <img
              src="/assets/etims-logo.png"
              alt="ETIMS 2027 Logo"
              className="h-10 w-10 rounded-full border border-[#BF982E]/40 bg-white p-0.5 object-contain"
            />
          </div>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white border-2 border-[#BF982E]/50 p-1.5 shadow-sm">
            <img
              src="/assets/etims-logo.png"
              alt="ETIMS 2027 Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <span className="inline-block rounded-full bg-[#7B1123]/10 px-3 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123]">
            ETIMS 2027 &bull; Restricted Admin Portal
          </span>
          <h1 className="font-heading text-2xl font-black text-[#1C1917]">
            Secretariat &amp; Finance Console
          </h1>
          <p className="text-xs text-[#57534E] leading-relaxed">
            Dedicated administrative desk for verifying delegate UTRs, reviewing blind manuscripts, and managing event-day check-in.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#1C1917] mb-1">
              Secretariat Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@nsiterp.in"
              className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs sm:text-sm text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1917] mb-1">
              Access Password
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Secretariat password"
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] pl-3.5 pr-10 py-2.5 text-xs sm:text-sm text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] py-3 text-xs sm:text-sm font-bold text-white shadow-md transition-all cursor-pointer disabled:opacity-70"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Signing In...' : 'Unlock Secretariat Console'}</span>
          </button>
        </form>
        <a href="/demo" className="mt-5 block text-center text-sm font-semibold text-[#74152c] underline underline-offset-4">Presentation mode · sample records</a>
      </div>
    </div>
  );
}
