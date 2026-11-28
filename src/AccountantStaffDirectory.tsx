import { useEffect, useState } from 'react';
import { supabase } from './supabase';

type StaffMember = {
  id: string;
  full_name: string;
  employee_no: string | null;
  staff_category: 'teaching' | 'support';
  job_title: string;
  phone: string | null;
  email: string | null;
  status: 'Active' | 'Inactive';
};

export default function AccountantStaffDirectory({ isSuperAdmin = false }: { isSuperAdmin?: boolean }) {
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [schools, setSchools] = useState<{id:string;school_name:string;school_code:string}[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        if (isSuperAdmin) {
          const q = await supabase!.from('schools').select('id,school_name,school_code').order('school_name');
          if (q.error) throw q.error;
          const rows = q.data || [];
          if (!cancelled) { setSchools(rows as any); if (rows[0]) setSchoolId(rows[0].id); else setLoading(false); }
        } else {
          const q = await supabase!.rpc('get_my_school_for_staff');
          if (q.error) throw q.error;
          const s = Array.isArray(q.data) ? q.data[0] : q.data;
          const id = s?.id || s?.school_id;
          if (!id) throw new Error('Akaunti haijaunganishwa na shule.');
          if (!cancelled) setSchoolId(id);
        }
      } catch (e) { if (!cancelled) { setError(e instanceof Error ? e.message : 'Imeshindikana kupakia shule.'); setLoading(false); } }
    }
    void init(); return () => { cancelled = true; };
  }, [isSuperAdmin]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!schoolId) return;
      setLoading(true); setError('');
      try {
        const q = await supabase!.from('school_staff_directory')
          .select('id,full_name,employee_no,staff_category,job_title,phone,email,status')
          .eq('school_id', schoolId).order('full_name');
        if (q.error) throw q.error;
        if (!cancelled) setMembers((q.data || []) as StaffMember[]);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Imeshindikana kupakia orodha ya watumishi.'); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load(); return () => { cancelled = true; };
  }, [schoolId]);

  return (
    <section className="panel module-panel accountant-directory-module">
      <div className="module-icon">👥</div>
      <h2>Orodha ya Watumishi</h2>
      <p className="muted">{isSuperAdmin ? "Chagua shule kuona taarifa za watumishi wake." : "Taarifa za watumishi kwa ajili ya kuhakiki malipo."}</p>
      {isSuperAdmin && <label style={{display:"grid",gap:8,margin:"16px 0"}}>Chagua shule<select value={schoolId} onChange={e=>setSchoolId(e.target.value)} style={{width:"100%",padding:12,border:"1px solid #cbd5e1",borderRadius:10,background:"#fff"}}><option value="">Chagua shule</option>{schools.map(s=><option key={s.id} value={s.id}>{s.school_name} ({s.school_code})</option>)}</select></label>}
      {isSuperAdmin && schools.find(s=>s.id===schoolId) && <p className="muted">Shule: <strong>{schools.find(s=>s.id===schoolId)?.school_name}</strong></p>}
      {error && <div className="notice" role="alert">{error}</div>}
      {loading ? <p>Inapakia orodha ya watumishi...</p> : schoolId ? (
        <>
          <div className="stats-grid" style={{ marginBottom: 16 }}>
            <div className="stat-card"><span>Watumishi wote</span><strong>{members.length}</strong></div>
            <div className="stat-card"><span>Walio kazini</span><strong>{members.filter(m => m.status === 'Active').length}</strong></div>
          </div>
          <div className="accountant-desktop-table" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
              <thead><tr>{['Jina','Namba ya utumishi','Nafasi','Aina','Simu','Hali'].map(h => <th key={h} style={{ textAlign: 'left', padding: 12, borderBottom: '1px solid #e5e7eb' }}>{h}</th>)}</tr></thead>
              <tbody>
                {members.map(member => <tr key={member.id}>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.full_name}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.employee_no || '—'}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.job_title}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.staff_category === 'teaching' ? 'Mwalimu' : 'Mtumishi mwingine'}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.phone || '—'}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid #e5e7eb' }}>{member.status === 'Active' ? 'Yupo kazini' : 'Hayupo kazini'}</td>
                </tr>)}
                {!members.length && <tr><td colSpan={6} style={{ padding: 18, textAlign: 'center' }}>Hakuna watumishi waliosajiliwa katika shule hii.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="accountant-mobile-cards directory-mobile-cards">
            {members.map(member => <article className="accountant-mobile-card" key={member.id}>
              <strong>{member.full_name}</strong>
              <div><span>Namba ya utumishi</span><b>{member.employee_no || '—'}</b></div>
              <div><span>Nafasi</span><b>{member.job_title || '—'}</b></div>
              <div><span>Aina</span><b>{member.staff_category === 'teaching' ? 'Mwalimu' : 'Mtumishi mwingine'}</b></div>
              <div><span>Simu</span><b>{member.phone || '—'}</b></div>
              <div><span>Hali</span><b>{member.status === 'Active' ? 'Yupo kazini' : 'Hayupo kazini'}</b></div>
            </article>)}
            {!members.length && <p className="muted">Hakuna watumishi waliosajiliwa.</p>}
          </div>
        </>
      ) : <p className="muted">{isSuperAdmin ? 'Chagua shule kuanza kuona taarifa.' : 'Akaunti haijaunganishwa na shule.'}</p>}
    </section>
  );
}
