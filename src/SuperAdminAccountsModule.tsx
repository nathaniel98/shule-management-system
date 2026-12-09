import { useEffect, useMemo, useState } from 'react';
import { KeyRound, RefreshCw, Search, Copy, ShieldCheck, Users, Power, Trash2 } from 'lucide-react';
import { supabase } from './supabase';

type Account = {
  id: string;
  user_id: string;
  account_type: 'school_admin' | 'school_staff' | 'system_admin';
  name: string;
  username: string;
  login_identifier: string;
  email: string;
  phone?: string;
  school_id: string | null;
  school_name: string;
  role: string;
  is_active: boolean;
  created_at: string | null;
};

const typeLabels = {
  school_admin: 'School Admin',
  school_staff: 'Mfanyakazi',
  system_admin: 'Super Admin',
};

export default function SuperAdminAccountsModule({ currentUserId, isSuperAdmin = true }: { currentUserId: string; isSuperAdmin?: boolean }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState('');
  const [accountAction, setAccountAction] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [temporaryAccountName, setTemporaryAccountName] = useState('');

  async function callManager(body: Record<string, unknown>) {
    if (!supabase) throw new Error('Supabase haijaunganishwa.');
    const { data, error } = await supabase.functions.invoke('super-admin-account-manager', { body });
    if (error) throw new Error(error.message || 'Imeshindikana kuwasiliana na seva.');
    if (data?.error) throw new Error(String(data.error));
    return data;
  }

  async function loadAccounts() {
    setLoading(true); setError(''); setMessage('');
    try {
      const data = await callManager({ action: 'list' });
      setAccounts((data.accounts || []) as Account[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Imeshindikana kupakia akaunti.');
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadAccounts(); }, []);

  const filtered = useMemo(() => accounts.filter(account => {
    const matchesType = filter === 'all' || account.account_type === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [account.name, account.username, account.login_identifier, account.email, account.phone, account.school_name, account.role].some(v => String(v || '').toLowerCase().includes(q));
    return matchesType && matchesSearch;
  }), [accounts, filter, search]);


  async function changeAccountStatus(account: Account, active: boolean) {
    if (account.user_id === currentUserId) { setError('Huwezi kusimamisha akaunti unayotumia sasa.'); return; }
    if (!window.confirm(`Unataka ${active ? 'kuwasha tena' : 'kusimamisha'} akaunti ya ${account.name}?`)) return;
    setAccountAction(account.user_id); setError(''); setMessage('');
    try {
      const result = await callManager({ action: 'set_active', user_id: account.user_id, account_type: account.account_type, is_active: active });
      await loadAccounts(); setMessage(String(result.message || 'Hali ya akaunti imebadilishwa.'));
    } catch (e) { setError(e instanceof Error ? e.message : 'Imeshindikana kubadilisha hali ya akaunti.'); }
    finally { setAccountAction(''); }
  }

  async function deleteAccount(account: Account) {
    if (account.user_id === currentUserId) { setError('Huwezi kufuta akaunti unayotumia sasa.'); return; }
    if (!window.confirm(`ONYO: Akaunti ya ${account.name} na login yake vitafutwa kabisa. Huwezi kurejesha hatua hii. Una uhakika?`)) return;
    if (window.prompt('Andika FUTA kuthibitisha kufuta kabisa:') !== 'FUTA') { setMessage('Ufutaji umeghairiwa.'); return; }
    setAccountAction(account.user_id); setError(''); setMessage('');
    try {
      const result = await callManager({ action: 'delete_account', user_id: account.user_id, account_type: account.account_type });
      await loadAccounts(); setMessage(String(result.message || 'Akaunti imefutwa kabisa.'));
    } catch (e) { setError(e instanceof Error ? e.message : 'Imeshindikana kufuta akaunti.'); }
    finally { setAccountAction(''); }
  }

  async function resetPassword(account: Account) {
    if (account.user_id === currentUserId) {
      setError('Huwezi kuweka upya password ya akaunti unayotumia sasa hapa.');
      return;
    }
    const ok = window.confirm(`Unataka kutengeneza password mpya ya muda kwa akaunti ya ${account.name} (${account.login_identifier})? Password ya sasa itasitishwa.`);
    if (!ok) return;
    setResetting(account.user_id); setError(''); setMessage(''); setTemporaryPassword('');
    try {
      const data = await callManager({ action: 'reset_password', user_id: account.user_id, account_type: account.account_type });
      setTemporaryPassword(String(data.temporary_password || ''));
      setTemporaryAccountName(account.name);
      setMessage('Password mpya ya muda imetengenezwa. Nakili na mpe mwenye akaunti kwa njia salama.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Imeshindikana kubadilisha password.');
    } finally { setResetting(''); }
  }

  async function copyPassword() {
    if (!temporaryPassword) return;
    try { await navigator.clipboard.writeText(temporaryPassword); setMessage('Password imenakiliwa. Mpe mwenye akaunti kwa njia salama.'); }
    catch { setError('Imeshindikana kunakili. Chagua password inayoonekana na uinakili mwenyewe.'); }
  }

  return (
    <section style={{ display: 'grid', gap: 16, minWidth: 0, width: '100%', maxWidth: '100%' }}>
      <style>{`
        .accounts-desktop-table { display: block; width: 100%; max-width: 100%; overflow-x: auto; overflow-y: hidden; border-radius: 12px; -webkit-overflow-scrolling: touch; }
        .accounts-mobile-list { display: none; }
        .accounts-mobile-row { display: flex; align-items: stretch; gap: 12px; min-width: 1320px; }
        .accounts-mobile-field { flex: 0 0 auto; min-width: 0; padding: 4px 8px; border-right: 1px solid #e2e8f0; }
        .accounts-mobile-field:nth-child(1) { width: 190px; }
        .accounts-mobile-field:nth-child(2) { width: 150px; }
        .accounts-mobile-field:nth-child(3) { width: 220px; }
        .accounts-mobile-field:nth-child(4) { width: 200px; }
        .accounts-mobile-field:nth-child(5) { width: 230px; }
        .accounts-mobile-field:nth-child(6) { width: 130px; }
        .accounts-mobile-field:nth-child(7) { width: 220px; border-right: 0; }
        .accounts-mobile-label { display: block; color: #64748b; font-size: 12px; margin-bottom: 6px; white-space: nowrap; }
        @media (max-width: 760px) {
          .accounts-desktop-table { display: none; }
          .accounts-mobile-list { display: grid; gap: 12px; min-width: 0; width: 100%; }
          .accounts-mobile-card { min-width: 0; width: 100%; box-sizing: border-box; overflow-x: auto; overflow-y: hidden; padding: 12px !important; -webkit-overflow-scrolling: touch; scrollbar-width: thin; touch-action: pan-x pan-y; }
          .accounts-search-filter { grid-template-columns: minmax(0, 1fr) !important; }
          .accounts-mobile-value { overflow-wrap: anywhere; word-break: break-word; }
          .accounts-mobile-reset { justify-content: center; white-space: nowrap !important; }
        }
      `}</style>
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, color: '#173b5e', fontSize: 25 }}>Usimamizi wa Akaunti</h2>
            <p style={{ margin: '6px 0 0', color: '#64748b' }}>{isSuperAdmin ? 'Akaunti za shule zote, School Admin na wafanyakazi wote.' : 'Akaunti zote za shule yako: School Admin na wafanyakazi.'}</p>
          </div>
          <button type="button" onClick={() => void loadAccounts()} disabled={loading} style={{ border: 0, borderRadius: 9, padding: '10px 13px', background: '#eaf1f7', color: '#173b5e', fontWeight: 700, display: 'flex', gap: 7, alignItems: 'center' }}><RefreshCw size={16} /> Onyesha upya</button>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
          <div style={{ background: '#f1f5f9', padding: '9px 13px', borderRadius: 9, color: '#334155' }}><Users size={15} style={{ verticalAlign: 'middle' }} /> Jumla ya akaunti: <b>{accounts.length}</b></div>
          <div style={{ background: '#f1f5f9', padding: '9px 13px', borderRadius: 9, color: '#334155' }}><ShieldCheck size={15} style={{ verticalAlign: 'middle' }} /> School Admin: <b>{accounts.filter(a => a.account_type === 'school_admin').length}</b></div>
          <div style={{ background: '#f1f5f9', padding: '9px 13px', borderRadius: 9, color: '#334155' }}><Users size={15} style={{ verticalAlign: 'middle' }} /> Wafanyakazi: <b>{accounts.filter(a => a.account_type === 'school_staff').length}</b></div>
        </div>
        {error && <p role="alert" style={{ color: '#b42318', background: '#fff1f0', padding: 11, borderRadius: 9, overflowWrap: 'anywhere' }}>{error}</p>}
        {message && <p role="status" style={{ color: '#16734b', background: '#ecfdf3', padding: 11, borderRadius: 9 }}>{message}</p>}
        {temporaryPassword && <div style={{ border: '1px solid #f4d28b', background: '#fffbeb', borderRadius: 12, padding: 14, display: 'grid', gap: 8 }}>
          <b>Password ya muda — {temporaryAccountName}</b>
          <code style={{ fontSize: 18, letterSpacing: 1, overflowWrap: 'anywhere', color: '#713f12' }}>{temporaryPassword}</code>
          <p style={{ margin: 0, color: '#854d0e', fontSize: 13 }}>Inaonekana mara hii tu. Nakili na mpe mmiliki wa akaunti; mtumiaji aingie kisha abadilishe password yake.</p>
          <button type="button" onClick={() => void copyPassword()} style={{ justifySelf: 'start', display: 'flex', alignItems: 'center', gap: 7, padding: '9px 12px', border: 0, borderRadius: 8, background: '#173b5e', color: '#fff', fontWeight: 700 }}><Copy size={15} /> Nakili password</button>
        </div>}
        <div className="accounts-search-filter" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(130px, 190px)', gap: 10, marginTop: 16 }}>
          <div style={{ position: 'relative' }}>
            <Search size={17} style={{ position: 'absolute', left: 12, top: 14, color: '#64748b' }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tafuta jina, username, shule..." style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px 11px 38px', border: '1px solid #cbd5e1', borderRadius: 9, fontSize: 14 }} />
          </div>
          <select value={filter} onChange={e => setFilter(e.target.value)} style={{ minWidth: 0, padding: 10, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
            <option value="all">Aina zote</option>
            <option value="school_admin">School Admin</option>
            <option value="school_staff">Wafanyakazi</option>
            {isSuperAdmin && <option value="system_admin">Super Admin</option>}
          </select>
        </div>
      </div>
      {loading ? <p>Inapakia akaunti...</p> : filtered.length === 0 ? <div style={{ background: '#fff', borderRadius: 14, padding: 20, color: '#64748b' }}>Hakuna akaunti zilizopatikana.</div> : (
        <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
          <div className="accounts-desktop-table">
            <div style={{ minWidth: 1050 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '190px 150px 220px 190px 210px 110px 190px', gap: 10, padding: '11px 14px', background: '#eaf1f7', color: '#173b5e', fontWeight: 700, fontSize: 13, borderRadius: '12px 12px 0 0' }}>
                <div>Jina</div><div>Aina / Nafasi</div><div>Shule</div><div>Username</div><div>Barua pepe</div><div>Hali</div><div>Hatua</div>
              </div>
              {filtered.map(account => (
                <article key={account.user_id} style={{ display: 'grid', gridTemplateColumns: '190px 150px 220px 190px 210px 110px 190px', gap: 10, alignItems: 'center', minHeight: 82, padding: '12px 14px', background: '#fff', border: '1px solid #e2e8f0', borderTop: 0, boxSizing: 'border-box' }}>
                  <div style={{ minWidth: 0, fontWeight: 700, color: '#173b5e', overflowWrap: 'anywhere' }}>{account.name}</div>
                  <div style={{ minWidth: 0, color: '#64748b', fontSize: 13, overflowWrap: 'anywhere' }}>{typeLabels[account.account_type]}<br />{account.role}</div>
                  <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{account.school_name}</div>
                  <div style={{ minWidth: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>{account.login_identifier || 'Haijawekwa'}</div>
                  <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{account.email || '—'}</div>
                  <div><span style={{ display: 'inline-block', fontSize: 12, padding: '5px 8px', borderRadius: 20, whiteSpace: 'nowrap', background: account.is_active ? '#ecfdf3' : '#f1f5f9', color: account.is_active ? '#16734b' : '#64748b' }}>{account.is_active ? 'Hai' : 'Imesimamishwa'}</span></div>
                  <div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                    <button type="button" disabled={!!resetting || !!accountAction || account.user_id === currentUserId || !account.is_active} onClick={() => void resetPassword(account)} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', border: 0, borderRadius: 9, padding: '8px 10px', background: '#eaf1f7', color: '#173b5e', fontWeight: 700, whiteSpace: 'nowrap' }}><KeyRound size={15} /> Weka upya Password</button>
                    <button type="button" disabled={!!resetting || !!accountAction || account.user_id === currentUserId} onClick={() => void changeAccountStatus(account, !account.is_active)} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', border: 0, borderRadius: 9, padding: '8px 10px', background: account.is_active ? '#fff7ed' : '#ecfdf3', color: account.is_active ? '#9a3412' : '#166534', fontWeight: 700, whiteSpace: 'nowrap' }}><Power size={15} /> {accountAction === account.user_id ? 'Inatekeleza...' : account.is_active ? 'Simamisha' : 'Washa tena'}</button>
                    <button type="button" disabled={!!resetting || !!accountAction || account.user_id === currentUserId} onClick={() => void deleteAccount(account)} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', border: 0, borderRadius: 9, padding: '8px 10px', background: '#fff1f0', color: '#b42318', fontWeight: 700, whiteSpace: 'nowrap' }}><Trash2 size={15} /> Futa kabisa</button>
                  </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
          <div className="accounts-mobile-list">
            {filtered.map(account => (
              <article key={account.user_id} className="accounts-mobile-card" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 13, boxShadow: '0 1px 2px rgba(15, 23, 42, .04)' }}>
                <div className="accounts-mobile-row">
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Jina</span><div className="accounts-mobile-value" style={{ color: '#173b5e', fontWeight: 800, fontSize: 16 }}>{account.name || 'Jina halijawekwa'}</div></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Aina / Nafasi</span><div className="accounts-mobile-value">{typeLabels[account.account_type]} · {account.role || '—'}</div></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Shule</span><div className="accounts-mobile-value">{account.school_name || '—'}</div></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Username / Login</span><div className="accounts-mobile-value" style={{ fontWeight: 700 }}>{account.login_identifier || account.username || 'Haijawekwa'}</div></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Barua pepe</span><div className="accounts-mobile-value">{account.email || '—'}</div></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Hali</span><span style={{ display: 'inline-block', fontSize: 12, padding: '5px 9px', borderRadius: 20, background: account.is_active ? '#ecfdf3' : '#f1f5f9', color: account.is_active ? '#16734b' : '#64748b', whiteSpace: 'nowrap' }}>{account.is_active ? 'Hai' : 'Imesimamishwa'}</span></div>
                  <div className="accounts-mobile-field"><span className="accounts-mobile-label">Hatua</span><div style={{ display: 'grid', gap: 7 }}>
                    <button type="button" className="accounts-mobile-reset" disabled={!!resetting || !!accountAction || account.user_id === currentUserId || !account.is_active} onClick={() => void resetPassword(account)} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', border: 0, borderRadius: 9, padding: '10px 12px', background: '#eaf1f7', color: '#173b5e', fontWeight: 700, whiteSpace: 'nowrap' }}><KeyRound size={16} /> Weka upya Password</button>
                    <button type="button" disabled={!!resetting || !!accountAction || account.user_id === currentUserId} onClick={() => void changeAccountStatus(account, !account.is_active)} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', border: 0, borderRadius: 9, padding: '10px 12px', background: account.is_active ? '#fff7ed' : '#ecfdf3', color: account.is_active ? '#9a3412' : '#166534', fontWeight: 700, whiteSpace: 'nowrap' }}><Power size={16} /> {account.is_active ? 'Simamisha' : 'Washa tena'}</button>
                    <button type="button" disabled={!!resetting || !!accountAction || account.user_id === currentUserId} onClick={() => void deleteAccount(account)} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', border: 0, borderRadius: 9, padding: '10px 12px', background: '#fff1f0', color: '#b42318', fontWeight: 700, whiteSpace: 'nowrap' }}><Trash2 size={16} /> Futa kabisa</button>
                  </div></div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
      <p style={{ color: '#64748b', fontSize: 12, margin: 0 }}>Kwenye simu, kila akaunti huonekana kwenye kadi yenye taarifa zote bila kuhitaji kusogeza jedwali. Kwenye kompyuta, unaweza kusogeza jedwali kwenda kulia kuona safu zote. Password za zamani hazionyeshwi; password mpya ya muda hutolewa mara moja tu unapobonyeza “Weka upya Password”.</p>
    </section>
  );
}
