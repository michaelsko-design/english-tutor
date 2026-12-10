import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { fetchOwnerUsers, type OwnerUserRow } from '../../services/ownerStatsService';
import { PUBLIC_LAUNCH_DAY } from '../../config/appInfo';
import { CARD_CLASS, gradeLabel } from './ownerShared';

type RangeId = 'today' | 'week' | 'month' | 'launch' | 'all';
/** Which date the range applies to: the sign-up or the last use */
export type DateBasis = 'signup' | 'active';

const DAY_MS = 24 * 60 * 60 * 1000;

const RANGES: ReadonlyArray<{ id: RangeId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'month', label: 'Last 30 days' },
  { id: 'launch', label: 'Since launch' },
  { id: 'all', label: 'All' },
];

const israelDay = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(ms));

/** The first Israel calendar day a range covers, or null for everyone */
export function rangeStartDay(range: RangeId, nowMs: number): string | null {
  if (range === 'all') return null;
  if (range === 'launch') return PUBLIC_LAUNCH_DAY;
  const daysBack = range === 'today' ? 0 : range === 'week' ? 6 : 29;
  return israelDay(nowMs - daysBack * DAY_MS);
}

const BASIS_OPTIONS: ReadonlyArray<{ id: DateBasis; label: string }> = [
  { id: 'signup', label: 'Signed up' },
  { id: 'active', label: 'Active' },
];

const dateOf = (user: OwnerUserRow, basis: DateBasis): number | null => (basis === 'signup' ? user.createdMs : user.lastActiveMs);

/**
 * Users whose sign-up (or last use) is from `startDay` on, matching the search, newest first by that
 * date. An unknown date only shows under "All".
 */
export function filterUsers(users: readonly OwnerUserRow[], startDay: string | null, query: string, basis: DateBasis = 'signup'): OwnerUserRow[] {
  const needle = query.trim().toLowerCase();
  return users
    .filter((user) => {
      const ms = dateOf(user, basis);
      if (startDay && (ms === null || israelDay(ms) < startDay)) return false;
      if (!needle) return true;
      return [user.name, user.username ?? '', user.src ?? '', user.campaign ?? ''].some((value) => value.toLowerCase().includes(needle));
    })
    .sort((a, b) => (dateOf(b, basis) ?? 0) - (dateOf(a, basis) ?? 0));
}

function formatDateTime(ms: number | null): string {
  if (ms === null) return '–';
  return new Date(ms).toLocaleString('en-GB', {
    timeZone: 'Asia/Jerusalem',
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface SegmentedChoiceProps<Id extends string> {
  label: string;
  options: ReadonlyArray<{ id: Id; label: string }>;
  value: Id;
  onChange: (id: Id) => void;
}

function SegmentedChoice<Id extends string>({ label, options, value, onChange }: SegmentedChoiceProps<Id>) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-800">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
            option.id === value
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; users: OwnerUserRow[] };

const CELL = 'whitespace-nowrap px-3 py-2';

const UserRow: React.FC<{ user: OwnerUserRow }> = ({ user }) => (
  <tr className="border-t border-slate-100 dark:border-slate-800">
    <td className={`${CELL} text-slate-500 dark:text-slate-400`}>{formatDateTime(user.createdMs)}</td>
    <td className={`${CELL} font-mono text-xs`}>
      {user.isGuest ? <span className="font-sans text-slate-400">Guest</span> : (user.username ?? '–')}
      {user.isGoogle && (
        <span
          title="Signed up with Google: this is the Google account's email, not a typed username"
          className="ms-2 rounded-full bg-sky-100 px-2 py-0.5 font-sans text-xs font-semibold text-sky-700 dark:bg-sky-900/50 dark:text-sky-300"
        >
          Google
        </span>
      )}
    </td>
    <td className={`${CELL} font-semibold`} dir="auto">
      {user.name || <span className="font-normal text-slate-400">{user.isOnboarded ? '–' : 'Not set up yet'}</span>}
    </td>
    <td className={CELL}>{user.gender ?? '–'}</td>
    <td className={CELL}>{user.age ?? '–'}</td>
    <td className={CELL}>{user.gradeId ? gradeLabel(user.gradeId) : '–'}</td>
    <td className={CELL}>{user.src ?? '–'}</td>
    <td className={CELL}>{user.campaign ?? '–'}</td>
    <td className={`${CELL} text-slate-500 dark:text-slate-400`}>{formatDateTime(user.lastActiveMs)}</td>
  </tr>
);

/** The owner's list of learner accounts by sign-up date: who they are and which tag and campaign brought them */
export const UsersCard: React.FC = () => {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [range, setRange] = useState<RangeId>('launch');
  const [basis, setBasis] = useState<DateBasis>('signup');
  const [query, setQuery] = useState('');

  const reload = useCallback(async () => {
    setLoad({ status: 'loading' });
    const result = await fetchOwnerUsers();
    setLoad(result.ok ? { status: 'ready', users: result.users } : { status: 'error', message: result.message });
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const shown = useMemo(
    () => (load.status === 'ready' ? filterUsers(load.users, rangeStartDay(range, Date.now()), query, basis) : []),
    [load, range, query, basis]
  );

  return (
    <section className={CARD_CLASS} aria-labelledby="owner-users-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="owner-users-title" className="text-base font-extrabold text-slate-900 dark:text-white">
            Users
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            By sign-up or by last use, newest first. Israel time. Test accounts are left out.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={load.status === 'loading'}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${load.status === 'loading' ? 'animate-spin' : ''}`} />
          Reload
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SegmentedChoice label="Range applies to" options={BASIS_OPTIONS} value={basis} onChange={setBasis} />
        <SegmentedChoice label="Range" options={RANGES} value={range} onChange={setRange} />
        <label className="relative flex items-center">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, username, tag…"
            className="w-56 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        {load.status === 'ready' && (
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400" aria-live="polite">
            {shown.length} of {load.users.length}
          </span>
        )}
      </div>

      {load.status === 'error' && (
        <p role="alert" className="mt-4 text-sm font-bold text-red-600 dark:text-red-400">{load.message}</p>
      )}
      {load.status === 'loading' && <p className="mt-4 text-sm text-slate-500">Loading users…</p>}
      {load.status === 'ready' && (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <tr>
                {['Signed up', 'Username', 'Name', 'Gender', 'Age', 'Grade', 'Tag', 'Campaign', 'Last active'].map((label) => (
                  <th key={label} scope="col" className={`${CELL} font-bold`}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((user) => <UserRow key={user.uid} user={user} />)}
            </tbody>
          </table>
          {shown.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No users in this range.</p>}
        </div>
      )}
    </section>
  );
};
