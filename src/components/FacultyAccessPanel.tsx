import { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  ShieldCheck,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Globe,
  Power,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { guardedFetch } from '../utils/apiGuard';
import type { FacultyAccount, FacultyPermission } from '../types';

const PERMISSION_OPTIONS: Array<{ id: FacultyPermission; label: string; desc: string }> = [
  { id: 'overview', label: 'Overview', desc: 'KPIs & summary' },
  { id: 'delegates', label: 'Delegates & Finance', desc: 'UTR & CSV exports' },
  { id: 'submissions', label: 'Manuscripts', desc: 'Review & status' },
  { id: 'checkin', label: 'QR Check-In', desc: 'Venue pass scanner' },
  { id: 'cms', label: 'Website CMS', desc: 'Edit live portal' },
  { id: 'broadcast', label: 'Broadcasts', desc: 'Send announcements' },
  { id: 'audit', label: 'Audit Log', desc: 'View activity & IPs' },
];

const ROLE_PRESETS: Array<{ label: string; permissions: FacultyPermission[] }> = [
  { label: 'Finance Desk', permissions: ['overview', 'delegates', 'audit'] },
  { label: 'TPC Reviewer', permissions: ['overview', 'submissions', 'audit'] },
  { label: 'Event Volunteer', permissions: ['overview', 'checkin'] },
  { label: 'CMS Editor', permissions: ['overview', 'cms'] },
  {
    label: 'Co-Admin (All)',
    permissions: ['overview', 'delegates', 'submissions', 'checkin', 'cms', 'broadcast', 'audit'],
  },
];

interface FacultyAccessPanelProps {
  superAdminEmail: string;
  onToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onAuditRefresh?: () => void;
}

export default function FacultyAccessPanel({
  superAdminEmail,
  onToast,
  onAuditRefresh,
}: FacultyAccessPanelProps) {
  const [faculty, setFaculty] = useState<FacultyAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<FacultyPermission[]>(['overview', 'submissions']);

  const [pwTargetId, setPwTargetId] = useState<string | null>(null);
  const [pwValue, setPwValue] = useState('');
  const [pwVisible, setPwVisible] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const fetchFaculty = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await guardedFetch('/api/faculty');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Unable to load faculty directory');
      setFaculty(Array.isArray(data.faculty) ? data.faculty : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch faculty list');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchFaculty();
  }, [fetchFaculty]);

  const toggleNewPerm = (perm: FacultyPermission) => {
    if (perm === 'overview') return; // always include overview
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await guardedFetch('/api/faculty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          designation: designation.trim() || 'Faculty Coordinator',
          password,
          permissions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Failed to add faculty member');
      setFaculty((prev) => [data.faculty, ...prev]);
      setName('');
      setEmail('');
      setDesignation('');
      setPassword('');
      setPermissions(['overview', 'submissions']);
      onToast(`Granted portal access to ${data.faculty.email}`, 'success');
      onAuditRefresh?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to add faculty member');
      onToast(err?.message || 'Failed to add faculty', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePermission = async (member: FacultyAccount, perm: FacultyPermission) => {
    if (perm === 'overview') return;
    const nextPerms = member.permissions.includes(perm)
      ? member.permissions.filter((p) => p !== perm)
      : [...member.permissions, perm];

    setFaculty((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, permissions: nextPerms } : m))
    );
    try {
      const res = await guardedFetch('/api/faculty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, permissions: nextPerms }),
      });
      if (!res.ok) throw new Error('Update failed');
      onToast(`Updated permissions for ${member.name}`, 'info');
      onAuditRefresh?.();
    } catch {
      void fetchFaculty();
      onToast('Failed to update permissions', 'error');
    }
  };

  const handleToggleActive = async (member: FacultyAccount) => {
    const nextActive = !member.active;
    setFaculty((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, active: nextActive } : m))
    );
    try {
      const res = await guardedFetch('/api/faculty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, active: nextActive }),
      });
      if (!res.ok) throw new Error('Status update failed');
      onToast(`${member.name} ${nextActive ? 'activated' : 'suspended'}`, 'info');
      onAuditRefresh?.();
    } catch {
      void fetchFaculty();
      onToast('Failed to update account status', 'error');
    }
  };

  const handleDelete = async (member: FacultyAccount) => {
    if (!window.confirm(`Revoke portal access for ${member.name} (${member.email})?`)) return;
    try {
      const res = await guardedFetch(`/api/faculty?id=${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      setFaculty((prev) => prev.filter((m) => m.id !== member.id));
      onToast(`Removed ${member.email}`, 'info');
      onAuditRefresh?.();
    } catch {
      onToast('Failed to remove faculty account', 'error');
    }
  };

  const handleOpenPasswordReset = (memberId: string) => {
    if (pwTargetId === memberId) {
      setPwTargetId(null);
      setPwValue('');
      setPwVisible(false);
      return;
    }
    setPwTargetId(memberId);
    setPwValue('');
    setPwVisible(false);
  };

  const handleSavePassword = async (member: FacultyAccount) => {
    if (pwValue.length < 8) {
      onToast('New password must be at least 8 characters.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      const res = await guardedFetch('/api/faculty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, password: pwValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Password update failed');
      }
      onToast(`Password updated for ${member.name}`, 'success');
      setPwTargetId(null);
      setPwValue('');
      setPwVisible(false);
      onAuditRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Failed to update password', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Super Admin Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123]">
            <Lock className="h-3.5 w-3.5" />
            Super Admin Access Control
          </span>
          <h3 className="font-heading text-lg font-bold text-[#1C1917] mt-0.5">
            Faculty Coordinators &amp; Granular Permissions
          </h3>
          <p className="text-xs text-[#57534E] mt-0.5">
            Only Super Admin (<strong className="text-[#7B1123]">{superAdminEmail}</strong>) can grant,
            edit, or revoke faculty dashboard access.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#5C1324] px-3.5 py-2 text-xs font-mono font-bold text-[#F3D993]">
          <ShieldCheck className="h-4 w-4" />
          <span>{faculty.length} Faculty Account{faculty.length === 1 ? '' : 's'}</span>
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Faculty Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <UserPlus className="h-4 w-4 text-[#7B1123]" />
            <span>Add Faculty Member</span>
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-[#78716C] mr-1">Presets:</span>
            {ROLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setPermissions(preset.permissions)}
                className="rounded-lg border border-[#BF982E]/50 bg-white hover:bg-[#7B1123] hover:text-white px-2.5 py-1 text-[10px] font-mono font-bold text-[#7B1123] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. Rakesh Kumar"
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Faculty Email *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rakesh@nsiterp.in"
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Department / Role
            </label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g. Asst. Prof, CSE"
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Password (min 8 chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
            />
          </div>
        </div>

        {/* Granular Tab Permissions */}
        <div>
          <span className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-2">
            Allowed Dashboard Tabs:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {PERMISSION_OPTIONS.map((opt) => {
              const checked = permissions.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#7B1123] bg-[#7B1123]/5 text-[#1C1917]'
                      : 'border-[#E7E0D6] bg-white text-[#57534E]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={opt.id === 'overview'}
                    onChange={() => toggleNewPerm(opt.id)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[#7B1123] rounded"
                  />
                  <span className="min-w-0">
                    <span className="font-bold block leading-tight">{opt.label}</span>
                    <span className="text-[10px] text-[#78716C] block">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5 text-[#F3D993]" />}
            <span>{saving ? 'Creating...' : 'Grant Portal Access'}</span>
          </button>
        </div>
      </form>

      {/* Faculty Directory */}
      <div className="space-y-3">
        <h4 className="font-heading text-sm font-bold text-[#1C1917]">
          Authorized Faculty Accounts ({faculty.length})
        </h4>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-mono text-[#7B1123]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading faculty directory...</span>
          </div>
        ) : faculty.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF8F5] py-10 text-center text-xs text-[#78716C]">
            No additional faculty accounts added yet. Use the form above to delegate access.
          </div>
        ) : (
          <div className="space-y-3">
            {faculty.map((member) => (
              <div
                key={member.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  member.active
                    ? 'border-[#E7E0D6] bg-white'
                    : 'border-red-200 bg-red-50/40 opacity-80'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-heading text-sm font-bold text-[#1C1917]">{member.name}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#7B1123]">
                        {member.email}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold border ${
                          member.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{member.active ? 'Active' : 'Suspended'}</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-[#57534E]">
                      {member.designation} &bull; ID: <span className="font-mono">{member.id}</span>
                      {member.lastLoginAt && (
                        <>
                          {' '}
                          &bull; Last login: {new Date(member.lastLoginAt).toLocaleString('en-IN')}
                          {member.lastLoginIp && (
                            <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-[#FAF8F5] border border-[#E7E0D6] px-1.5 py-0.5 font-mono text-[10px] text-[#1C1917]">
                              <Globe className="h-2.5 w-2.5 text-[#7B1123]" />
                              {member.lastLoginIp}
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPasswordReset(member.id)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                        pwTargetId === member.id
                          ? 'border-[#7B1123] bg-[#7B1123]/10 text-[#7B1123]'
                          : 'border-[#E7E0D6] bg-white hover:border-[#7B1123] text-[#1C1917]'
                      }`}
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>Change Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(member)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                        member.active
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      <span>{member.active ? 'Suspend' : 'Activate'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(member)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white hover:bg-red-600 hover:text-white px-3 py-1.5 text-[11px] font-bold text-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                {pwTargetId === member.id && (
                  <div className="mt-3 rounded-xl border border-[#BF982E]/40 bg-[#FAF8F5] p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="relative flex-1">
                      <input
                        type={pwVisible ? 'text' : 'password'}
                        minLength={8}
                        value={pwValue}
                        onChange={(e) => setPwValue(e.target.value)}
                        placeholder={`New password for ${member.name} (min 8 chars)`}
                        aria-label={`New password for ${member.name}`}
                        className="w-full rounded-xl border border-[#E7E0D6] bg-white pl-3 pr-9 py-1.5 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setPwVisible((v) => !v)}
                        aria-label={pwVisible ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                      >
                        {pwVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={pwSaving || pwValue.length < 8}
                        onClick={() => void handleSavePassword(member)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-3.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pwSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{pwSaving ? 'Saving...' : 'Save Password'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={pwSaving}
                        onClick={() => handleOpenPasswordReset(member.id)}
                        className="rounded-xl border border-[#E7E0D6] bg-white hover:bg-[#FAF8F5] px-3 py-1.5 text-[11px] font-bold text-[#57534E] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Clickable Permission Pills */}
                <div className="mt-3 pt-3 border-t border-[#E7E0D6] flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-[#78716C] mr-1">Tabs:</span>
                  {PERMISSION_OPTIONS.map((opt) => {
                    const enabled = member.permissions.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={opt.id === 'overview'}
                        onClick={() => void handleTogglePermission(member, opt.id)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-mono font-bold border transition-colors cursor-pointer disabled:cursor-default ${
                          enabled
                            ? 'bg-[#7B1123] text-white border-[#7B1123]'
                            : 'bg-[#FAF8F5] text-[#78716C] border-[#E7E0D6] hover:border-[#7B1123]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
