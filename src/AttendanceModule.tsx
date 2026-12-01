import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Check, RefreshCw, Users } from 'lucide-react';
import { supabase } from './supabase';

type Person = { id: string; name: string; admission_no?: string; class_id?: string | null; class_name?: string; source: 'student' | 'teacher' | 'staff' };
type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
type AttendanceRow = { person_id: string; status: AttendanceStatus; notes?: string | null };
type School = { id: string; school_name: string };
const statusLabels: Record<AttendanceStatus, string> = { present: 'Yupo', absent: 'Hajafika', late: 'Kawahi', excused: 'Ana ruhusa' };

export default function AttendanceModule({ isSuperAdmin = false }: { isSuperAdmin?: boolean }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [kind, setKind] = useState<'student' | 'staff'>('student');
  const [classId, setClassId] = useState('all');
  const [classes, setClasses] = useState<{id:string; class_name:string}[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reportFrom, setReportFrom] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('en-CA'));
  const [reportTo, setReportTo] = useState(new Date().toLocaleDateString('en-CA'));
  const [reportRows, setReportRows] = useState<{person_id:string;person_type:string;present:number;absent:number;late:number;excused:number;total:number}[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!supabase) { setError('Supabase haijaunganishwa.'); setLoading(false); return; }
      setLoading(true); setError('');
      try {
        if (isSuperAdmin) {
          const { data, error } = await supabase.from('schools').select('id, school_name').order('school_name');
          if (error) throw error;
          if (!cancelled) { setSchools(data || []); if (data?.[0]) setSchoolId(data[0].id); }
        } else {
          const { data, error } = await supabase.rpc('get_my_school_for_staff');
          if (error) throw error;
          const school = Array.isArray(data) ? data[0] : data;
          if (!school?.id) throw new Error('Akaunti hii haijaunganishwa na shule.');
          if (!cancelled) { setSchoolId(school.id); setSchoolName(school.school_name); }
        }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Imeshindikana kupata shule.'); }
      finally { if (!cancelled) setLoading(false); }
    }
    void init();
    return () => { cancelled = true; };
  }, [isSuperAdmin]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase || !schoolId) return;
      setLoading(true); setError(''); setMessage('');
      try {
        const [classResult, studentResult, enrollmentResult, teacherResult, staffResult, attendanceResult] = await Promise.all([
          supabase.from('classes').select('id, class_name').eq('school_id', schoolId).order('sort_order'),
          supabase.from('students').select('id, admission_no, first_name, middle_name, last_name').eq('school_id', schoolId).order('first_name'),
          supabase.from('student_enrollments').select('student_id, class_id, classes(class_name)').eq('status', 'Active'),
          supabase.from('teachers').select('id, first_name, middle_name, last_name, employee_no').eq('school_id', schoolId).order('first_name'),
          supabase.from('school_staff_accounts').select('id, display_name, role, teacher_id').eq('school_id', schoolId).eq('is_active', true).is('teacher_id', null).order('display_name'),
          supabase.from('attendance_records').select('person_id, person_type, status, notes').eq('school_id', schoolId).eq('attendance_date', date)
        ]);
        const failed = classResult.error || studentResult.error || enrollmentResult.error || teacherResult.error || staffResult.error || attendanceResult.error;
        if (failed) throw failed;
        const enrollmentMap = new Map<string, { class_id: string; class_name: string }>();
        (enrollmentResult.data || []).forEach((row: any) => { if (row.student_id && row.class_id) enrollmentMap.set(row.student_id, { class_id: row.class_id, class_name: row.classes?.class_name || '' }); });
        const studentPeople: Person[] = (studentResult.data || []).map((s: any) => ({
          id: s.id, name: [s.first_name,s.middle_name,s.last_name].filter(Boolean).join(' '),
          admission_no: s.admission_no, class_id: enrollmentMap.get(s.id)?.class_id || null,
          class_name: enrollmentMap.get(s.id)?.class_name || 'Darasa halijawekwa', source: 'student'
        }));
        const teacherPeople: Person[] = (teacherResult.data || []).map((t: any) => ({ id:t.id, name:[t.first_name,t.middle_name,t.last_name].filter(Boolean).join(' '), admission_no:t.employee_no, source:'teacher' }));
        const staffPeople: Person[] = (staffResult.data || []).map((s: any) => ({ id:s.id, name:s.display_name, source:'staff' }));
        const allPeople = [...studentPeople, ...teacherPeople, ...staffPeople];
        const initial: Record<string, AttendanceStatus> = {};
        const initialNotes: Record<string,string> = {};
        (attendanceResult.data || []).forEach((a: any) => { initial[`${a.person_type}:${a.person_id}`] = a.status; initialNotes[`${a.person_type}:${a.person_id}`] = a.notes || ''; });
        if (!cancelled) {
          setClasses(classResult.data || []);
          setPeople(allPeople);
          setStatuses(initial);
          setNotes(initialNotes);
          setSchoolName(schoolName || '');
        }
      } catch (e) { if (!cancelled) setError((e as any)?.message || (e as any)?.details || (e as any)?.hint || 'Imeshindikana kupakia mahudhurio.'); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [schoolId, date]);

  const visiblePeople = useMemo(() => people.filter(p => {
    if (kind === 'student' && p.source !== 'student') return false;
    if (kind === 'staff' && p.source === 'student') return false;
    if (kind === 'student' && classId !== 'all' && p.class_id !== classId) return false;
    return true;
  }), [people, kind, classId]);

  async function savePerson(person: Person) {
    if (!supabase) return;
    const key = `${person.source}:${person.id}`;
    const status = statuses[key];
    if (!status) { setError('Chagua hali ya mahudhurio kwanza.'); return; }
    setSaving(key); setError(''); setMessage('');
    const { error } = await supabase.from('attendance_records').upsert({
      school_id: schoolId, person_type: person.source, person_id: person.id,
      attendance_date: date, status, class_id: person.class_id || null,
      notes: notes[key] || null
    }, { onConflict: 'school_id,person_type,person_id,attendance_date' });
    if (error) setError(error.message);
    else setMessage(`Mahudhurio ya ${person.name} yamehifadhiwa.`);
    setSaving('');
  }

  async function markAll(status: AttendanceStatus) {
    if (!supabase || visiblePeople.length === 0) return;
    const rows = visiblePeople.map(person => ({
      school_id: schoolId, person_type: person.source, person_id: person.id,
      attendance_date: date, status, class_id: person.class_id || null
    }));
    setSaving('all'); setError(''); setMessage('');
    const { error } = await supabase.from('attendance_records').upsert(rows, { onConflict: 'school_id,person_type,person_id,attendance_date' });
    if (error) setError(error.message);
    else {
      setStatuses(prev => ({ ...prev, ...Object.fromEntries(visiblePeople.map(p => [`${p.source}:${p.id}`, status])) }));
      setMessage(`Mahudhurio yamehifadhiwa kwa watu ${visiblePeople.length}.`);
    }
    setSaving('');
  }

  const count = (status: AttendanceStatus) => visiblePeople.filter(p => statuses[`${p.source}:${p.id}`] === status).length;

  async function loadReport() {
    if (!supabase || !schoolId) return;
    if (reportFrom > reportTo) { setReportError('Tarehe ya kuanzia haiwezi kuwa baada ya tarehe ya mwisho.'); return; }
    setReportLoading(true); setReportError('');
    const { data, error } = await supabase.from('attendance_records')
      .select('person_id, person_type, status, attendance_date')
      .eq('school_id', schoolId)
      .gte('attendance_date', reportFrom)
      .lte('attendance_date', reportTo);
    if (error) { setReportError(error.message); setReportRows([]); setReportLoading(false); return; }
    const grouped = new Map<string, {person_id:string;person_type:string;present:number;absent:number;late:number;excused:number;total:number}>();
    (data || []).forEach((row: any) => {
      const key = `${row.person_type}:${row.person_id}`;
      const current = grouped.get(key) || {person_id:row.person_id,person_type:row.person_type,present:0,absent:0,late:0,excused:0,total:0};
      if (row.status in current) current[row.status as 'present'|'absent'|'late'|'excused'] += 1;
      current.total += 1;
      grouped.set(key,current);
    });
    setReportRows(Array.from(grouped.values()).sort((a,b)=>b.absent-a.absent || b.late-a.late));
    setReportLoading(false);
  }

  const reportPeople = reportRows.map(row => ({
    ...row,
    person: people.find(p => p.id === row.person_id && p.source === row.person_type)
  }));
  const reportTotals = reportRows.reduce((acc,row)=>({present:acc.present+row.present,absent:acc.absent+row.absent,late:acc.late+row.late,excused:acc.excused+row.excused,total:acc.total+row.total}),{present:0,absent:0,late:0,excused:0,total:0});

  return <section style={{display:'grid',gap:16,minWidth:0}}>
    <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:16,padding:18,display:'grid',gap:14}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}>
        <div><h2 style={{margin:0,color:'#173b5e',fontSize:25}}>Mahudhurio</h2><p style={{margin:'6px 0 0',color:'#64748b'}}>Rekodi mahudhurio ya wanafunzi, walimu na wafanyakazi.</p></div>
        <CalendarCheck size={28} color="#173b5e"/>
      </div>
      {isSuperAdmin && <label style={{display:'grid',gap:6,fontWeight:600}}>Chagua shule<select value={schoolId} onChange={e=>setSchoolId(e.target.value)} style={{padding:12,border:'1px solid #cbd5e1',borderRadius:9,background:'#fff'}}><option value="">Chagua shule</option>{schools.map(s=><option key={s.id} value={s.id}>{s.school_name}</option>)}</select></label>}
      {!isSuperAdmin && schoolName && <div style={{color:'#173b5e',fontWeight:700}}>{schoolName}</div>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10}}>
        <label style={{display:'grid',gap:6,fontWeight:600}}>Tarehe<input type="date" value={date} onChange={e=>setDate(e.target.value)} style={{padding:11,border:'1px solid #cbd5e1',borderRadius:9}}/></label>
        <label style={{display:'grid',gap:6,fontWeight:600}}>Aina ya mahudhurio<select value={kind} onChange={e=>setKind(e.target.value as any)} style={{padding:11,border:'1px solid #cbd5e1',borderRadius:9}}><option value="student">Wanafunzi</option><option value="staff">Walimu na wafanyakazi</option></select></label>
        {kind==='student' && <label style={{display:'grid',gap:6,fontWeight:600}}>Darasa<select value={classId} onChange={e=>setClassId(e.target.value)} style={{padding:11,border:'1px solid #cbd5e1',borderRadius:9}}><option value="all">Madarasa yote</option>{classes.map(c=><option key={c.id} value={c.id}>{c.class_name}</option>)}</select></label>}
      </div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        {(['present','absent','late','excused'] as AttendanceStatus[]).map(s=><span key={s} style={{background:'#f1f5f9',padding:'7px 10px',borderRadius:9,fontSize:13}}>{statusLabels[s]}: <b>{count(s)}</b></span>)}
      </div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <button type="button" disabled={!!saving || loading || !visiblePeople.length} onClick={()=>void markAll('present')} style={{padding:'10px 13px',border:0,borderRadius:9,background:'#e8f7ef',color:'#16734b',fontWeight:700}}>Weka wote Yupo</button>
        <button type="button" disabled={!!saving || loading || !visiblePeople.length} onClick={()=>void markAll('absent')} style={{padding:'10px 13px',border:0,borderRadius:9,background:'#fff1f0',color:'#b42318',fontWeight:700}}>Weka wote Hajafika</button>
      </div>
      {error && <p role="alert" style={{margin:0,padding:11,borderRadius:8,background:'#fff1f0',color:'#b42318'}}>{error}</p>}
      {message && <p role="status" style={{margin:0,padding:11,borderRadius:8,background:'#ecfdf3',color:'#16734b'}}>{message}</p>}
    </div>
    {loading ? <p>Inapakia orodha...</p> : visiblePeople.length===0 ? <div style={{background:'#fff',padding:20,borderRadius:12,color:'#64748b'}}>Hakuna watu waliopatikana kwenye kundi hili.</div> : <div style={{display:'grid',gap:10}}>
      {visiblePeople.map(person=>{
        const key=`${person.source}:${person.id}`;
        return <article key={key} style={{display:'grid',gap:10,background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,padding:13}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><b style={{color:'#173b5e'}}>{person.name}</b><span style={{color:'#64748b',fontSize:12}}>{person.source==='student' ? `${person.admission_no || ''} · ${person.class_name}` : person.source==='teacher' ? `Mwalimu · ${person.admission_no || ''}` : 'Mfanyakazi'}</span></div>
          <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:8}}>
            <select value={statuses[key] || ''} onChange={e=>setStatuses(prev=>({...prev,[key]:e.target.value as AttendanceStatus}))} style={{minWidth:0,padding:10,border:'1px solid #cbd5e1',borderRadius:8,background:'#fff'}}>
              <option value="">Chagua hali</option>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
            <button type="button" disabled={!!saving} onClick={()=>void savePerson(person)} style={{display:'flex',justifyContent:'center',alignItems:'center',gap:6,padding:10,border:0,borderRadius:8,background:'#173b5e',color:'#fff',fontWeight:700}}>{saving===key?<RefreshCw size={15}/>:<Check size={15}/>} Hifadhi</button>
          </div>
          <input value={notes[key]||''} onChange={e=>setNotes(prev=>({...prev,[key]:e.target.value}))} placeholder="Maelezo (si lazima)" style={{padding:10,border:'1px solid #e2e8f0',borderRadius:8}}/>
        </article>;
      })}
    </div>}
    <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:16,padding:18,display:'grid',gap:12}}>
      <div><h3 style={{margin:0,color:'#173b5e',fontSize:21}}>Ripoti za mahudhurio</h3><p style={{margin:'5px 0 0',color:'#64748b'}}>Angalia muhtasari wa kila mtu kwa kipindi ulichochagua.</p></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>
        <label style={{display:'grid',gap:6,fontWeight:600}}>Kuanzia<input type="date" value={reportFrom} onChange={e=>setReportFrom(e.target.value)} style={{padding:10,border:'1px solid #cbd5e1',borderRadius:8}}/></label>
        <label style={{display:'grid',gap:6,fontWeight:600}}>Mpaka<input type="date" value={reportTo} onChange={e=>setReportTo(e.target.value)} style={{padding:10,border:'1px solid #cbd5e1',borderRadius:8}}/></label>
      </div>
      <button type="button" disabled={reportLoading || !schoolId} onClick={()=>void loadReport()} style={{padding:11,border:0,borderRadius:9,background:'#173b5e',color:'#fff',fontWeight:700}}>{reportLoading?'Inatengeneza ripoti...':'Tengeneza ripoti'}</button>
      {reportError && <p role="alert" style={{margin:0,color:'#b42318'}}>{reportError}</p>}
      {reportRows.length>0 && <>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <span style={{background:'#f1f5f9',padding:8,borderRadius:8}}>Yupo: <b>{reportTotals.present}</b></span>
          <span style={{background:'#f1f5f9',padding:8,borderRadius:8}}>Hajafika: <b>{reportTotals.absent}</b></span>
          <span style={{background:'#f1f5f9',padding:8,borderRadius:8}}>Kawahi: <b>{reportTotals.late}</b></span>
          <span style={{background:'#f1f5f9',padding:8,borderRadius:8}}>Ruhusa: <b>{reportTotals.excused}</b></span>
        </div>
        <div style={{overflowX:'auto',WebkitOverflowScrolling:'touch'}}>
          <table style={{width:'100%',minWidth:650,borderCollapse:'collapse',fontSize:13}}>
            <thead><tr style={{background:'#eaf1f7',textAlign:'left'}}>{['Jina','Aina','Yupo','Hajafika','Kawahi','Ruhusa','Jumla'].map(x=><th key={x} style={{padding:9}}>{x}</th>)}</tr></thead>
            <tbody>{reportPeople.map(row=><tr key={row.person_id} style={{borderBottom:'1px solid #e2e8f0'}}>
              <td style={{padding:9,fontWeight:600}}>{row.person?.name || 'Akaunti haipo kwenye orodha ya sasa'}</td>
              <td style={{padding:9}}>{row.person_type==='student'?'Mwanafunzi':row.person_type==='teacher'?'Mwalimu':'Mfanyakazi'}</td>
              <td style={{padding:9}}>{row.present}</td><td style={{padding:9}}>{row.absent}</td><td style={{padding:9}}>{row.late}</td><td style={{padding:9}}>{row.excused}</td><td style={{padding:9,fontWeight:700}}>{row.total}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      {!reportLoading && reportRows.length===0 && !reportError && <p style={{margin:0,color:'#64748b'}}>Chagua kipindi kisha bonyeza “Tengeneza ripoti”.</p>}
    </div>
  </section>;
}
