import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

type School = { id: string; school_name: string };
type Basic = { id: string; name: string };
type TimetableEntry = {
  id: string; school_id: string; academic_year_id: string; class_id: string; stream_id: string | null;
  subject_id: string | null; teacher_id: string | null; day_of_week: number; start_time: string; end_time: string;
  room: string | null; is_published: boolean; entry_type: 'lesson' | 'break';
};
const days = ['Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi', 'Jumapili'];
const inputStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', fontSize: 14 };
const buttonStyle: React.CSSProperties = { padding: '10px 14px', border: 0, borderRadius: 8, background: '#173b5e', color: '#fff', fontWeight: 700, cursor: 'pointer' };
const emptyForm = { entry_type: 'lesson', academic_year_id: '', class_id: '', stream_id: '', subject_id: '', teacher_id: '', day_of_week: '1', start_time: '08:00', end_time: '08:40', room: '' };

export default function TimetableModule({ isSuperAdmin, staffRole, activeMenuAction }: { isSuperAdmin: boolean; staffRole: string | null; activeMenuAction?: string }) {
  const canManage = isSuperAdmin || ['school_admin', 'academic', 'head_teacher'].includes(staffRole || '');
  const isTeacher = ['teacher', 'class_teacher'].includes(staffRole || '');
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [printSchool, setPrintSchool] = useState<{ school_name: string; address?: string | null; phone?: string | null; email?: string | null } | null>(null);
  const [printBranding, setPrintBranding] = useState<{ logo_path: string | null; letterhead_path: string | null } | null>(null);
  const [years, setYears] = useState<Basic[]>([]);
  const [classes, setClasses] = useState<Basic[]>([]);
  const [streams, setStreams] = useState<{ id: string; class_id: string; name: string }[]>([]);
  const [subjects, setSubjects] = useState<Basic[]>([]);
  const [teachers, setTeachers] = useState<Basic[]>([]);
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [yearFilter, setYearFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [streamFilter, setStreamFilter] = useState('');
  const isWeeklyView = activeMenuAction !== 'timetable:1';
  const [myTeacherId, setMyTeacherId] = useState('');
  const [myClassId, setMyClassId] = useState('');

  useEffect(() => {
    let alive = true;
    async function loadPrintIdentity() {
      if (!supabase || !schoolId) {
        setPrintSchool(null);
        setPrintBranding(null);
        return;
      }
      const [schoolResult, brandingResult] = await Promise.all([
        supabase.from('schools').select('school_name,address,phone,email').eq('id', schoolId).maybeSingle(),
        supabase.from('school_branding').select('logo_path,letterhead_path').eq('school_id', schoolId).maybeSingle()
      ]);
      if (!alive) return;
      setPrintSchool((schoolResult.data as any) || null);
      setPrintBranding((brandingResult.data as any) || null);
    }
    void loadPrintIdentity();
    return () => { alive = false; };
  }, [schoolId]);

  const schoolBrandingUrl = (path: string | null | undefined) =>
    path && supabase ? supabase.storage.from('school-branding').getPublicUrl(path).data.publicUrl : '';

  async function loadEntries(id: string, yearId: string) {
    if (!supabase || !id) { setEntries([]); return; }
    let query = supabase.from('school_timetable').select('*').eq('school_id', id).order('day_of_week').order('start_time');
    if (yearId) query = query.eq('academic_year_id', yearId);
    if (!canManage && staffRole === 'teacher') {
      query = query.eq('is_published', true);
      if (myTeacherId) query = query.or(`teacher_id.eq.${myTeacherId},entry_type.eq.break`);
    }
    if (!canManage && staffRole === 'class_teacher' && myClassId) query = query.eq('class_id', myClassId).eq('is_published', true);
    const { data, error: queryError } = await query;
    if (queryError) throw queryError;
    setEntries((data || []) as TimetableEntry[]);
  }

  useEffect(() => {
    let alive = true;
    async function init() {
      try {
        if (!supabase) throw new Error('Supabase haijaunganishwa. Kagua Vercel environment variables.');
        let availableSchools: School[] = [];
        let assignedClassId = '';
        if (isSuperAdmin) {
          const { data, error: e } = await supabase.from('schools').select('id,school_name').order('school_name');
          if (e) throw e;
          availableSchools = (data || []) as School[];
        } else if (staffRole === 'school_admin') {
          const { data, error: e } = await supabase.from('school_admin_profiles').select('school_id').maybeSingle();
          if (e) throw e;
          let assignedSchoolId = (data as any)?.school_id || '';
          if (!assignedSchoolId) {
            const { data: authData, error: authError } = await supabase.auth.getUser();
            if (authError) throw authError;
            const userId = authData.user?.id;
            if (userId) {
              const { data: membership, error: membershipError } = await supabase.from('school_members').select('school_id').eq('user_id', userId).eq('role', 'school_admin').eq('is_active', true).order('created_at', { ascending: true }).limit(1).maybeSingle();
              if (membershipError) throw membershipError;
              assignedSchoolId = membership?.school_id || '';
            }
          }
          if (assignedSchoolId) {
            const { data: school, error: schoolError } = await supabase.from('schools').select('id,school_name').eq('id', assignedSchoolId).maybeSingle();
            if (schoolError) throw schoolError;
            if (school) availableSchools = [school as School];
          }
        } else {
          const { data: roleData, error: roleError } = await supabase.rpc('get_my_staff_role');
          if (roleError) throw roleError;
          const staff = Array.isArray(roleData) ? roleData[0] : roleData;
          assignedClassId = staff?.class_id || '';
          if (staff?.school_id) {
            const { data: schoolRows, error: schoolRpcError } = await supabase.rpc('get_my_school_for_staff');
            if (!schoolRpcError) {
              availableSchools = (Array.isArray(schoolRows) ? schoolRows : schoolRows ? [schoolRows] : [])
                .map((s: any) => ({ id: s.id, school_name: s.school_name }));
            }
            if (!availableSchools.length) {
              const { data: school, error: schoolError } = await supabase.from('schools').select('id,school_name').eq('id', staff.school_id).maybeSingle();
              if (schoolError) throw schoolError;
              if (school) availableSchools = [school as School];
            }
          }
          if (staff?.staff_account_id && staffRole === 'teacher') {
            const { data: teacherId, error: teacherError } = await supabase.rpc('get_my_timetable_teacher_id');
            if (teacherError) throw teacherError;
            setMyTeacherId(teacherId || '');
          }
        }
        if (!alive) return;
        setSchools(availableSchools);
        setMyClassId(assignedClassId);
        const first = availableSchools[0]?.id || '';
        setSchoolId(first);
        if (!first) throw new Error('Akaunti hii haijaunganishwa na shule. Wasiliana na msimamizi.');
        const [yr, cls, sub, tch] = await Promise.all([
          supabase.from('academic_years').select('id,year_name').eq('school_id', first).order('year_name', { ascending: false }),
          supabase.from('classes').select('id,class_name').eq('school_id', first).order('sort_order'),
          supabase.from('subjects').select('id,subject_name').eq('school_id', first).order('subject_name'),
          supabase.from('teachers').select('id,first_name,middle_name,last_name').eq('school_id', first).order('first_name')
        ]);
        if (yr.error) throw yr.error; if (cls.error) throw cls.error; if (sub.error) throw sub.error; if (tch.error) throw tch.error;
        const yearRows = (yr.data || []).map((x: any) => ({ id: x.id, name: x.year_name }));
        setYears(yearRows); setYearFilter(yearRows[0]?.id || '');
        setClasses((cls.data || []).map((x: any) => ({ id: x.id, name: x.class_name })));
        setSubjects((sub.data || []).map((x: any) => ({ id: x.id, name: x.subject_name })));
        setTeachers((tch.data || []).map((x: any) => ({ id: x.id, name: [x.first_name,x.middle_name,x.last_name].filter(Boolean).join(' ') })));
        const { data: streamRows, error: streamError } = await supabase.from('streams').select('id,class_id,stream_name').in('class_id', (cls.data || []).map((x: any) => x.id));
        if (streamError) throw streamError;
        setStreams((streamRows || []).map((x: any) => ({ id: x.id, class_id: x.class_id, name: x.stream_name })));
        await loadEntries(first, yearRows[0]?.id || '');
      } catch (e) {
        if (alive) setError((e as Error).message || 'Imeshindikana kupakia ratiba.');
      } finally { if (alive) setLoading(false); }
    }
    void init();
    return () => { alive = false; };
  // initial role/school context only
  }, []);

  async function changeSchool(id: string) {
    setSchoolId(id); setEntries([]); setError(''); setNotice('');
    try {
      setLoading(true);
      const [yr, cls, sub, tch] = await Promise.all([
        supabase!.from('academic_years').select('id,year_name').eq('school_id', id).order('year_name', { ascending: false }),
        supabase!.from('classes').select('id,class_name').eq('school_id', id).order('sort_order'),
        supabase!.from('subjects').select('id,subject_name').eq('school_id', id).order('subject_name'),
        supabase!.from('teachers').select('id,first_name,middle_name,last_name').eq('school_id', id).order('first_name')
      ]);
      if (yr.error) throw yr.error; if (cls.error) throw cls.error; if (sub.error) throw sub.error; if (tch.error) throw tch.error;
      const yrRows = (yr.data || []).map((x: any) => ({ id: x.id, name: x.year_name }));
      setYears(yrRows); setYearFilter(yrRows[0]?.id || '');
      setClasses((cls.data || []).map((x: any) => ({ id: x.id, name: x.class_name })));
      setSubjects((sub.data || []).map((x: any) => ({ id: x.id, name: x.subject_name })));
      setTeachers((tch.data || []).map((x: any) => ({ id: x.id, name: [x.first_name,x.middle_name,x.last_name].filter(Boolean).join(' ') })));
      const { data: streamRows, error: streamError } = await supabase!.from('streams').select('id,class_id,stream_name').in('class_id', (cls.data || []).map((x: any) => x.id));
      if (streamError) throw streamError;
      setStreams((streamRows || []).map((x: any) => ({ id: x.id, class_id: x.class_id, name: x.stream_name })));
      await loadEntries(id, yrRows[0]?.id || '');
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }

  // Keep the form's actual academic_year_id synchronized with the selected filter.
  // Previously the select displayed yearFilter as a fallback while form.academic_year_id
  // stayed empty, so save() rejected a visibly selected year.
  useEffect(() => {
    if (!editingId) {
      setForm(f => ({ ...f, academic_year_id: yearFilter || '' }));
    }
  }, [yearFilter, editingId]);

  useEffect(() => {
    if (!schoolId || !yearFilter) return;
    void loadEntries(schoolId, yearFilter).catch(e => setError((e as Error).message));
  }, [schoolId, yearFilter, myTeacherId, myClassId]);

  const visibleEntries = useMemo(() => entries.filter(e => (!classFilter || e.class_id === classFilter) && (!streamFilter || e.stream_id === streamFilter)), [entries, classFilter, streamFilter]);
  const weekDays = useMemo(() => entries.some(e => e.day_of_week === 6) ? days.slice(0, 6) : days.slice(0, 5), [entries]);
  const timeSlots = useMemo(() => Array.from(new Set(visibleEntries.map(e => e.start_time.slice(0, 5) + '–' + e.end_time.slice(0, 5)))).sort((a, b) => a.localeCompare(b)), [visibleEntries]);
  const className = (id: string) => classes.find(x => x.id === id)?.name || 'Darasa';
  const streamName = (id: string | null) => streams.find(x => x.id === id)?.name || '';
  const subjectName = (id: string | null) => subjects.find(x => x.id === id)?.name || 'Somo';
  const entrySubject = (entry: TimetableEntry) => entry.entry_type === 'break' ? 'Mapumziko ya Chai' : subjectName(entry.subject_id);
  const entryTeacher = (entry: TimetableEntry) => entry.entry_type === 'break' ? '—' : teacherName(entry.teacher_id);
  const teacherName = (id: string | null) => teachers.find(x => x.id === id)?.name || 'Mwalimu hajapangwa';

  function startEdit(entry: TimetableEntry) {
    setEditingId(entry.id);
    setForm({ entry_type: entry.entry_type || 'lesson', academic_year_id: entry.academic_year_id, class_id: entry.class_id, stream_id: entry.stream_id || '', subject_id: entry.subject_id || '', teacher_id: entry.teacher_id || '', day_of_week: String(entry.day_of_week), start_time: entry.start_time.slice(0,5), end_time: entry.end_time.slice(0,5), room: entry.room || '' });
    setError(''); setNotice('');
  }
  function cancelEdit() { setEditingId(null); setForm(emptyForm); }

  async function save() {
    if (!supabase || !canManage) return;
    const isBreak = form.entry_type === 'break';
    if (!form.academic_year_id || !form.class_id || form.class_id === '' || (!isBreak && !form.subject_id) || !form.day_of_week || !form.start_time || !form.end_time) {
      setError(isBreak ? 'Jaza mwaka, darasa, siku na muda wa mapumziko.' : 'Jaza mwaka, darasa, somo, siku na muda wa kipindi.'); return;
    }
    if (form.start_time >= form.end_time) { setError('Muda wa kuanza lazima uwe kabla ya muda wa kumaliza.'); return; }
    setSaving(true); setError(''); setNotice('');
    const classIds = form.class_id === 'all' && isBreak ? classes.map(x => x.id) : [form.class_id];
    const basePayload = { school_id: schoolId, academic_year_id: form.academic_year_id, stream_id: isBreak ? null : form.stream_id || null, subject_id: isBreak ? null : form.subject_id, teacher_id: isBreak ? null : form.teacher_id || null, day_of_week: Number(form.day_of_week), start_time: form.start_time, end_time: form.end_time, room: isBreak ? null : form.room.trim() || null, entry_type: isBreak ? 'break' : 'lesson' };
    try {
      if (editingId) {
        const result = await supabase.from('school_timetable').update({ ...basePayload, class_id: classIds[0] }).eq('id', editingId).eq('school_id', schoolId);
        if (result.error) throw result.error;
        setNotice('Ratiba imebadilishwa.');
      } else {
        const entriesToInsert = classIds
          .filter(classId => !isBreak || !entries.some(e => e.entry_type === 'break' && e.class_id === classId && e.day_of_week === Number(form.day_of_week) && e.start_time.slice(0,5) === form.start_time && e.end_time.slice(0,5) === form.end_time))
          .map(classId => ({ ...basePayload, class_id: classId, is_published: isBreak }));
        if (!entriesToInsert.length) {
          setNotice('Mapumziko ya muda huu tayari yamewekwa kwa madarasa yote uliyochagua.');
          return;
        }
        const result = await supabase.from('school_timetable').insert(entriesToInsert);
        if (result.error) throw result.error;
        const skippedCount = classIds.length - entriesToInsert.length;
        setNotice(isBreak
          ? (skippedCount ? `Mapumziko yameongezwa kwa madarasa ${entriesToInsert.length}; ${skippedCount} yaliyokuwa tayari yameachwa.` : 'Mapumziko ya chai yameongezwa na kuchapishwa.')
          : 'Ratiba imeongezwa.');
      }
      cancelEdit();
      await loadEntries(schoolId, yearFilter);
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }

  async function togglePublish(entry: TimetableEntry) {
    if (!supabase || !canManage) return;
    const { error: e } = await supabase.from('school_timetable').update({ is_published: !entry.is_published }).eq('id', entry.id).eq('school_id', schoolId);
    if (e) { setError(e.message); return; }
    await loadEntries(schoolId, yearFilter);
  }
  async function remove(entry: TimetableEntry) {
    if (!supabase || !canManage || !window.confirm('Una uhakika unataka kufuta kipindi hiki?')) return;
    const { error: e } = await supabase.from('school_timetable').delete().eq('id', entry.id).eq('school_id', schoolId);
    if (e) { setError(e.message); return; }
    setNotice('Kipindi kimefutwa.');
    await loadEntries(schoolId, yearFilter);
  }

  if (loading) return <section className="panel module-panel"><p>Inapakia ratiba za masomo...</p></section>;
  return <section className="panel module-panel">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><h2 style={{ margin: 0 }}>Ratiba za Masomo</h2><p className="muted">Ratiba ya vipindi kwa siku, darasa na mwalimu</p></div>
      {isSuperAdmin && schools.length > 1 && <select style={{ ...inputStyle, maxWidth: 260 }} value={schoolId} onChange={e => void changeSchool(e.target.value)}><option value="">Chagua shule</option>{schools.map(s => <option key={s.id} value={s.id}>{s.school_name}</option>)}</select>}
    </div>
    {error && <div role="alert" style={{ margin: '12px 0', padding: 12, background: '#fff1f2', color: '#be123c', borderRadius: 8 }}>{error}</div>}
    {notice && <div role="status" style={{ margin: '12px 0', padding: 12, background: '#ecfdf5', color: '#047857', borderRadius: 8 }}>{notice}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, margin: '16px 0' }}>
      <label>Mwaka wa masomo<select style={inputStyle} value={yearFilter} onChange={e => setYearFilter(e.target.value)}>{years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>
      <label>Darasa<select style={inputStyle} value={classFilter} onChange={e => { setClassFilter(e.target.value); setStreamFilter(''); }}><option value="">Madarasa yote</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Mkondo<select style={inputStyle} value={streamFilter} onChange={e => setStreamFilter(e.target.value)}><option value="">Mikondo yote</option>{streams.filter(s => !classFilter || s.class_id === classFilter).map(s => <option key={s.id} value={s.id}>{className(s.class_id)} - {s.name}</option>)}</select></label>
    </div>
    {isWeeklyView ? <div className="timetable-week-view" style={{ margin: '18px 0', width: '100%', maxWidth: '100%', minWidth: 0 }}>
      <div className="timetable-print-letterhead">
        {schoolBrandingUrl(printBranding?.letterhead_path) ? (
          <img className="timetable-print-letterhead-image" src={schoolBrandingUrl(printBranding?.letterhead_path)} alt={printSchool?.school_name ? `Letterhead ya ${printSchool.school_name}` : 'Letterhead ya shule'} />
        ) : (
          <div className="timetable-print-school-identity">
            {schoolBrandingUrl(printBranding?.logo_path) && <img src={schoolBrandingUrl(printBranding?.logo_path)} alt="Nembo ya shule" />}
            <div>
              <h2>{printSchool?.school_name || schools.find(s => s.id === schoolId)?.school_name || 'Shule'}</h2>
              <p>{[printSchool?.address, printSchool?.phone, printSchool?.email].filter(Boolean).join(' • ')}</p>
            </div>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div><h3 style={{ margin: 0 }}>Ratiba ya Wiki</h3><p className="muted" style={{ margin: '5px 0 0' }}>{classFilter ? className(classFilter) : 'Madarasa yote'}{streamFilter ? ' / ' + streamName(streamFilter) : ''} · {years.find(y => y.id === yearFilter)?.name || ''}</p></div>
        <button type="button" style={buttonStyle} onClick={() => window.print()}>Chapisha / Hifadhi PDF</button>
      </div>
      {visibleEntries.length === 0 ? <div className="muted" style={{ padding: 18, background: '#f8fafc', borderRadius: 10 }}>Hakuna vipindi vya kuonyesha kwa mwaka, darasa na mkondo uliochagua.</div> :
      <div className="timetable-week-scroll" role="region" aria-label="Ratiba ya wiki, sogeza jedwali kulia au kushoto" tabIndex={0}>
        <table className="timetable-week-table">
          <thead><tr>
            <th>Siku</th><th>Muda</th><th>Somo</th><th>Darasa</th><th>Mkondo</th><th>Mwalimu</th><th>Chumba</th>
          </tr></thead>
          <tbody>{visibleEntries.slice().sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time)).map(e => (
            <tr key={e.id} className={e.entry_type === 'break' ? 'timetable-break-row' : undefined}>
              <td className="timetable-day-cell">{weekDays[e.day_of_week - 1] || '—'}</td>
              <td className="timetable-time-cell">{e.start_time.slice(0,5)}–{e.end_time.slice(0,5)}</td>
              <td className={e.entry_type === 'break' ? 'timetable-break-cell' : 'timetable-subject-cell'}>{entrySubject(e)}</td>
              <td>{className(e.class_id)}</td>
              <td>{streamName(e.stream_id) || '—'}</td>
              <td>{entryTeacher(e)}</td>
              <td>{e.room || '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>}
    </div> : null}
    {canManage && !isWeeklyView && <div style={{ border: '1px solid #dbe5ef', borderRadius: 12, padding: 14, marginBottom: 18, background: '#f8fafc' }}>
      <h3 style={{ marginTop: 0 }}>{editingId ? 'Hariri kipindi' : 'Ongeza kipindi kwenye ratiba'}</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }}>
        <label>Mwaka<select style={inputStyle} value={form.academic_year_id} onChange={e => setForm(f => ({ ...f, academic_year_id: e.target.value }))}>{years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select></label>
        <label>Aina ya kipindi<select style={inputStyle} value={form.entry_type} onChange={e => setForm(f => ({ ...f, entry_type: e.target.value, class_id: e.target.value === 'break' ? (f.class_id || 'all') : (f.class_id === 'all' ? '' : f.class_id), stream_id: '', subject_id: '', teacher_id: '' }))}><option value="lesson">Somo</option><option value="break">Mapumziko ya chai</option></select></label>
        <label>{form.entry_type === 'break' ? 'Darasa / matumizi' : 'Darasa'}<select style={inputStyle} value={form.class_id} onChange={e => setForm(f => ({ ...f, class_id: e.target.value, stream_id: '' }))}><option value="">Chagua darasa</option>{form.entry_type === 'break' && <option value="all">Madarasa yote (mapumziko ya shule)</option>}{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        {form.entry_type === 'lesson' && <>
        <label>Mkondo<select style={inputStyle} value={form.stream_id} onChange={e => setForm(f => ({ ...f, stream_id: e.target.value }))}><option value="">Darasa lote / hakuna</option>{streams.filter(s => s.class_id === form.class_id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Somo<select style={inputStyle} value={form.subject_id} onChange={e => setForm(f => ({ ...f, subject_id: e.target.value }))}><option value="">Chagua somo</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Mwalimu<select style={inputStyle} value={form.teacher_id} onChange={e => setForm(f => ({ ...f, teacher_id: e.target.value }))}><option value="">Chagua mwalimu</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        </>}
        <label>Siku<select style={inputStyle} value={form.day_of_week} onChange={e => setForm(f => ({ ...f, day_of_week: e.target.value }))}>{days.slice(0,6).map((d,i) => <option key={i} value={i+1}>{d}</option>)}</select></label>
        <label>Muda wa kuanza<input type="time" style={inputStyle} value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))}/></label>
        <label>Muda wa kumaliza<input type="time" style={inputStyle} value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))}/></label>
        {form.entry_type === 'lesson' && <label>Chumba / eneo<input style={inputStyle} value={form.room} onChange={e => setForm(f => ({ ...f, room: e.target.value }))} placeholder="Mf. Chumba 2"/></label>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}><button style={buttonStyle} disabled={saving} onClick={() => void save()}>{saving ? 'Inahifadhi...' : editingId ? 'Hifadhi mabadiliko' : 'Ongeza kipindi'}</button>{editingId && <button style={{ ...buttonStyle, background: '#64748b' }} onClick={cancelEdit}>Ghairi</button>}</div>
    </div>}
    {!isWeeklyView && (visibleEntries.length === 0 ? <p className="muted">Hakuna ratiba iliyopatikana kwa vichujio hivi. {canManage ? 'Ongeza kipindi kipya hapo juu.' : 'Ratiba inaweza kuwa haijachapishwa bado.'}</p> :
    <div className="timetable-manage-scroll"><table className="timetable-manage-table" style={{ borderCollapse: 'collapse' }}><thead><tr>{['Siku','Muda','Aina','Darasa / Mkondo','Somo','Mwalimu','Chumba',...(canManage ? ['Hali','Vitendo'] : [])].map(h => <th key={h} style={{ textAlign: 'left', padding: 10, background: '#eef4f9', borderBottom: '1px solid #dbe5ef' }}>{h}</th>)}</tr></thead><tbody>{visibleEntries.map(e => <tr key={e.id} className={e.entry_type === 'break' ? 'timetable-break-row' : undefined}>{[
      days[e.day_of_week - 1] || '—', e.start_time.slice(0,5) + '–' + e.end_time.slice(0,5), e.entry_type === 'break' ? 'Mapumziko' : 'Somo', className(e.class_id) + (streamName(e.stream_id) ? ' / ' + streamName(e.stream_id) : ''), entrySubject(e), entryTeacher(e), e.room || '—'
    ].map((v,i) => <td key={i} style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>{v}</td>)}{canManage && <><td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>{e.is_published ? 'Imechapishwa' : 'Rasimu'}</td><td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}><div className="timetable-manage-actions" style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}><button style={{ ...buttonStyle, padding: '6px 9px' }} onClick={() => startEdit(e)}>Hariri</button><button style={{ ...buttonStyle, padding: '6px 9px', background: e.is_published ? '#64748b' : '#047857' }} onClick={() => void togglePublish(e)}>{e.is_published ? 'Ficha' : 'Chapisha'}</button><button style={{ ...buttonStyle, padding: '6px 9px', background: '#be123c' }} onClick={() => void remove(e)}>Futa</button></div></td></>}</tr>)}</tbody></table></div>)}
    {!canManage && isTeacher && <p className="muted" style={{ marginTop: 12 }}>Unaona vipindi ulivyopangiwa pekee. Ratiba hii ni ya kusoma tu.</p>}
  </section>;
}
