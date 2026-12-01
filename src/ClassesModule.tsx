
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from './supabase';

type School = {
  id: string;
  school_name: string;
  school_code?: string | null;
};

type EnrolledStudent = { id: string; admission_no: string; first_name: string; middle_name: string | null; last_name: string; gender?: string | null; stream_name?: string | null; accommodation_type?: string | null; };

type SchoolClass = {
  id: string;
  school_id: string | null;
  class_name: string;
  education_level: string;
  sort_order: number | null;
};

const emptyForm = {
  class_name: '',
  education_level: 'Primary',
  sort_order: ''
};

const input: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  fontSize: 15
};

const button: React.CSSProperties = {
  padding: '10px 14px',
  border: 0,
  borderRadius: 9,
  background: '#173b5e',
  color: 'white',
  fontWeight: 700
};

const educationLevels = [
  'Baby Class',
  'Nursery',
  'Primary',
  'O Level',
  'A Level'
];

export default function ClassesModule({ view = 'all' }: { view?: 'all' | 'add' | 'list' }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('All');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [classStudents, setClassStudents] = useState<EnrolledStudent[]>([]);
  const [academicYears, setAcademicYears] = useState<{id:string;year_name:string;is_current:boolean}[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [classCounts, setClassCounts] = useState<Record<string, number>>({});
  const [studentSearch, setStudentSearch] = useState('');
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState('');

  async function loadAcademicYears(id: string) {
    const { data, error } = await supabase.from('academic_years').select('id,year_name,is_current').eq('school_id', id).order('year_name', { ascending: false });
    if (error) throw error;
    const rows = (data || []) as {id:string;year_name:string;is_current:boolean}[];
    setAcademicYears(rows);
    const current = rows.find(row => row.is_current) || rows[0];
    setSelectedYearId(current?.id || '');
    return current?.id || '';
  }

  async function loadClassCounts(id: string, yearId: string) {
    if (!id || !yearId) {
      setClassCounts({});
      return;
    }

    // Fetch exact server-side counts per class. Loading all enrollment rows
    // into the browser is capped by Supabase's row limit and undercounts
    // classes when a school has many students.
    const { data: schoolClasses, error: classesError } = await supabase
      .from('classes')
      .select('id')
      .eq('school_id', id);

    if (classesError) throw classesError;

    const entries = await Promise.all(
      (schoolClasses || []).map(async (schoolClass) => {
        const { count, error } = await supabase
          .from('student_enrollments')
          .select('id', { count: 'exact', head: true })
          .eq('class_id', schoolClass.id)
          .eq('academic_year_id', yearId)
          .or('status.eq.Active,status.is.null');

        if (error) throw error;
        return [schoolClass.id, count || 0] as const;
      })
    );

    setClassCounts(Object.fromEntries(entries));
  }

  async function loadClasses(id: string) {
    if (!id) {
      setClasses([]);
      return;
    }

    const { data, error } = await supabase
      .from('classes')
      .select('id,school_id,class_name,education_level,sort_order')
      .eq('school_id', id)
      .order('sort_order', {
        ascending: true,
        nullsFirst: false
      });

    if (error) throw error;

    setClasses((data || []) as SchoolClass[]);
  }

  useEffect(() => {
    let active = true;

    async function initialise() {
      try {
        // School staff (including Academic) must use their assigned school.
        // Only the platform owner may browse the full schools list.
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) throw new Error('Tafadhali ingia tena kwenye mfumo.');

        let rows: School[] = [];
        if ((user.email || '').toLowerCase() === 'goodlucknoel19@gmail.com') {
          const { data, error } = await supabase
            .from('schools')
            .select('id,school_name,school_code')
            .order('school_name');
          if (error) throw error;
          rows = (data || []) as School[];
        } else {
          const { data, error } = await supabase.rpc('get_my_school_for_staff');
          if (error) throw error;
          const assigned = Array.isArray(data) ? data[0] : data;
          if (assigned?.id) {
            rows = [{
              id: assigned.id,
              school_name: assigned.school_name,
              school_code: assigned.school_code || null
            }];
          }
          if (!rows.length) {
            throw new Error('Akaunti hii haijaunganishwa na shule. Wasiliana na msimamizi wa shule.');
          }
        }

        if (!active) return;
        setSchools(rows);

        if (rows.length > 0) {
          setSchoolId(rows[0].id);
          await loadClasses(rows[0].id);
          const yearId = await loadAcademicYears(rows[0].id);
          await loadClassCounts(rows[0].id, yearId);
        }
      } catch (e) {
        if (active) {
          setError((e as Error).message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    initialise();

    return () => {
      active = false;
    };
  }, []);

  async function changeSchool(id: string) {
    setSchoolId(id);
    setEditingId(null);
    setForm(emptyForm);
    setSelectedClassId(null);
    setClassStudents([]);
    setError('');
    setNotice('');

    try {
      setLoading(true);
      await loadClasses(id);
      const yearId = await loadAcademicYears(id);
      await loadClassCounts(id, yearId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function showClassStudents(item: SchoolClass) {
    if (selectedClassId === item.id) {
      setSelectedClassId(null);
      setClassStudents([]);
      setStudentsError('');
      return;
    }

    setSelectedClassId(item.id);
    setClassStudents([]);
    setStudentsError('');
    setStudentsLoading(true);

    try {
      if (!selectedYearId) throw new Error('Shule hii haina mwaka wa masomo uliosajiliwa.');

      const { data: enrollments, error: enrollmentError } = await supabase
        .from('student_enrollments')
        .select('student_id')
        .eq('class_id', item.id)
        .eq('academic_year_id', selectedYearId)
        .or('status.eq.Active,status.is.null');

      if (enrollmentError) throw enrollmentError;

      const studentIds = [...new Set((enrollments || []).map((row: any) => row.student_id))];
      if (!studentIds.length) {
        setClassStudents([]);
        return;
      }

      const [{ data: studentRows, error: studentError }, { data: enrollmentRows, error: detailsError }] = await Promise.all([
        supabase.from('students').select('id,admission_no,first_name,middle_name,last_name,gender').in('id', studentIds).eq('school_id', schoolId).order('first_name'),
        supabase.from('student_enrollments').select('student_id,stream_id,accommodation_type').eq('class_id', item.id).eq('academic_year_id', selectedYearId).or('status.eq.Active,status.is.null')
      ]);
      if (studentError) throw studentError;
      if (detailsError) throw detailsError;
      const streamIds = [...new Set((enrollmentRows || []).map((row: any) => row.stream_id).filter(Boolean))];
      const streamNames: Record<string,string> = {};
      if (streamIds.length) {
        const { data: streamRows, error: streamError } = await supabase.from('streams').select('id,stream_name').in('id', streamIds);
        if (streamError) throw streamError;
        (streamRows || []).forEach((row: any) => { streamNames[row.id] = row.stream_name; });
      }
      const enrollmentByStudent = new Map((enrollmentRows || []).map((row: any) => [row.student_id, row]));
      setClassStudents((studentRows || []).map((student: any) => {
        const enrollment: any = enrollmentByStudent.get(student.id);
        return { ...student, stream_name: enrollment?.stream_id ? streamNames[enrollment.stream_id] || '—' : 'Bila mkondo', accommodation_type: enrollment?.accommodation_type || '—' };
      }) as EnrolledStudent[]);
    } catch (e) {
      setStudentsError((e as Error).message || 'Imeshindikana kupakia wanafunzi wa darasa.');
    } finally {
      setStudentsLoading(false);
    }
  }

  function editClass(item: SchoolClass) {
    setEditingId(item.id);

    setForm({
      class_name: item.class_name,
      education_level: item.education_level,
      sort_order:
        item.sort_order == null
          ? ''
          : String(item.sort_order)
    });

    setError('');
    setNotice('');
  }

  async function saveClass(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!schoolId || !form.class_name.trim()) {
      setError('Chagua shule na jaza jina la darasa.');
      return;
    }

    if (!educationLevels.includes(form.education_level)) {
      setError('Chagua ngazi sahihi ya elimu.');
      return;
    }

    const order =
      form.sort_order.trim() === ''
        ? null
        : Number(form.sort_order);

    if (
      order !== null &&
      (!Number.isInteger(order) || order < 0)
    ) {
      setError('Mpangilio lazima uwe namba kamili isiyo hasi.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    // Check the school-scoped unique class name before attempting the insert.
    // This gives the user a clear message instead of exposing a PostgreSQL
    // duplicate-key error when a class already exists.
    try {
      let duplicateQuery = supabase
        .from('classes')
        .select('id,class_name')
        .eq('school_id', schoolId)
        .ilike('class_name', form.class_name.trim());
      if (editingId) duplicateQuery = duplicateQuery.neq('id', editingId);
      const { data: duplicateRows, error: duplicateError } = await duplicateQuery.limit(1);
      if (duplicateError) throw duplicateError;
      if (duplicateRows?.length) {
        setError(`Darasa "${duplicateRows[0].class_name}" tayari lipo kwenye shule hii. Fungua orodha ya madarasa kuliona badala ya kulisajili tena.`);
        setSaving(false);
        return;
      }
    } catch (checkError) {
      setError((checkError as Error).message || 'Imeshindikana kuhakiki jina la darasa.');
      setSaving(false);
      return;
    }

    const payload = {
      school_id: schoolId,
      class_name: form.class_name.trim(),
      education_level: form.education_level,
      sort_order: order
    };

    try {
      const result = editingId
        ? await supabase
            .from('classes')
            .update(payload)
            .eq('id', editingId)
            .eq('school_id', schoolId)
        : await supabase
            .from('classes')
            .insert(payload);

      if (result.error) throw result.error;

      setNotice(
        editingId
          ? 'Darasa limehaririwa.'
          : 'Darasa limeongezwa.'
      );

      setEditingId(null);
      setForm(emptyForm);

      await loadClasses(schoolId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteClass(item: SchoolClass) {
    if (
      !window.confirm(
        `Una uhakika unataka kufuta ${item.class_name}?`
      )
    ) {
      return;
    }

    try {
      setError('');
      setNotice('');

      const { error } = await supabase
        .from('classes')
        .delete()
        .eq('id', item.id)
        .eq('school_id', schoolId);

      if (error) throw error;

      setClasses(current =>
        current.filter(row => row.id !== item.id)
      );

      setNotice('Darasa limefutwa.');

      if (editingId === item.id) {
        setEditingId(null);
        setForm(emptyForm);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const levels = Array.from(
    new Set(classes.map(item => item.education_level))
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();

    return classes.filter(item =>
      (!q || item.class_name.toLowerCase().includes(q)) &&
      (level === 'All' || item.education_level === level)
    );
  }, [classes, search, level]);

  return (
    <div
      style={{
        display: 'grid',
        gap: 22,
        color: '#243447'
      }}
    >
      {(view === 'all' || view === 'add') && (<section
        style={{
          background: 'white',
          padding: 20,
          border: '1px solid #e2e8f0',
          borderRadius: 18
        }}
      >
        <h2>
          {editingId ? 'Hariri Darasa' : 'Usajili wa Madarasa'}
        </h2>

        {error && (
          <p style={{ color: '#b42318' }}>{error}</p>
        )}

        {notice && (
          <p style={{ color: '#16845b' }}>{notice}</p>
        )}

        <label>
          Chagua shule
          <select
            style={input}
            value={schoolId}
            disabled={!!editingId}
            onChange={e => changeSchool(e.target.value)}
          >
            <option value="">Chagua shule</option>

            {schools.map(s => (
              <option key={s.id} value={s.id}>
                {s.school_name}
              </option>
            ))}
          </select>
        </label>

        <form
          onSubmit={saveClass}
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit,minmax(190px,1fr))',
            gap: 14,
            marginTop: 18
          }}
        >
          <label>
            Jina la darasa *
            <input
              style={input}
              required
              placeholder="Mfano: Darasa la I"
              value={form.class_name}
              onChange={e =>
                setForm({
                  ...form,
                  class_name: e.target.value
                })
              }
            />
          </label>

          <label>
            Ngazi ya elimu *
            <select
              style={input}
              required
              value={form.education_level}
              onChange={e =>
                setForm({
                  ...form,
                  education_level: e.target.value
                })
              }
            >
              <option value="Baby Class">Baby Class</option>
              <option value="Nursery">Nursery</option>
              <option value="Primary">Primary</option>
              <option value="O Level">O Level</option>
              <option value="A Level">A Level</option>
            </select>
          </label>

          <label>
            Mpangilio
            <input
              style={input}
              type="number"
              min="0"
              step="1"
              value={form.sort_order}
              onChange={e =>
                setForm({
                  ...form,
                  sort_order: e.target.value
                })
              }
            />
          </label>

          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'end',
              flexWrap: 'wrap'
            }}
          >
            <button
              style={button}
              disabled={saving || !schoolId}
            >
              {saving
                ? 'Inahifadhi...'
                : editingId
                  ? 'Hifadhi Mabadiliko'
                  : 'Sajili Darasa'}
            </button>

            {editingId && (
              <button
                type="button"
                style={{
                  ...button,
                  background: '#64748b'
                }}
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                  setError('');
                  setNotice('');
                }}
              >
                Ghairi
              </button>
            )}
          </div>
        </form>
      </section>)}

      {(view === 'all' || view === 'list') && (<>
<section
        style={{
          background: 'white',
          padding: 20,
          border: '1px solid #e2e8f0',
          borderRadius: 18,
          overflowX: 'auto'
        }}
      >
        <h2>Madarasa ({visible.length})</h2>
        <label style={{display:'block',marginBottom:12,fontWeight:600}}>
          Chagua shule
          <select
            style={input}
            value={schoolId}
            onChange={e => changeSchool(e.target.value)}
            disabled={loading || !!editingId}
          >
            <option value="">Chagua shule</option>
            {schools.map(school => (
              <option key={school.id} value={school.id}>
                {school.school_name}
                {school.school_code ? ` (${school.school_code})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label style={{display:'block',marginBottom:12,fontWeight:600}}>
          Mwaka wa masomo
          <select style={input} value={selectedYearId} onChange={async e => {
            const yearId=e.target.value; setSelectedYearId(yearId); setSelectedClassId(null); setClassStudents([]); setStudentSearch('');
            try { await loadClassCounts(schoolId,yearId); } catch(err) { setError((err as Error).message); }
          }}>
            {academicYears.map(year => <option key={year.id} value={year.id}>{year.year_name}{year.is_current?' (Wa sasa)':''}</option>)}
          </select>
        </label>

        {!selectedClassId ? (
          <>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit,minmax(190px,1fr))',
            gap: 10
          }}
        >
          <input
            style={input}
            placeholder="Tafuta darasa..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            style={input}
            value={level}
            onChange={e => setLevel(e.target.value)}
          >
            <option value="All">Ngazi zote</option>

            {levels.map(x => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p>Inapakia...</p>
        ) : visible.length === 0 ? (
          <p>Hakuna madarasa yaliyopatikana.</p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              gap: 12,
              marginTop: 16,
              width: '100%',
              minWidth: 0
            }}
          >
            {visible.map(item => (
              <div
                key={item.id}
                className="[&::-webkit-scrollbar]:hidden"
                style={{
                  width: '100%',
                  minWidth: 0,
                  overflowX: 'auto',
                  overflowY: 'hidden',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  WebkitOverflowScrolling: 'touch',
                  overscrollBehaviorX: 'contain'
                }}
              >
                <article style={{ border: '1px solid #dbe4ed', borderRadius: 14, padding: '12px 14px', background: selectedClassId === item.id ? '#eff6ff' : '#fff', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'nowrap', minWidth: 690, width: 'max-content' }}>
                  <div style={{ minWidth: 230, display: 'flex', alignItems: 'baseline', gap: 9, whiteSpace: 'nowrap' }}>
                    <h3 style={{ margin: 0, fontSize: 16, whiteSpace: 'nowrap' }}>{item.class_name}</h3>
                    <span style={{ color: '#64748b', fontSize: 12, whiteSpace: 'nowrap' }}>{item.education_level}</span>
                  </div>
                  <span style={{ background: '#eaf1f7', color: '#173b5e', borderRadius: 20, padding: '7px 10px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{classCounts[item.id] || 0} wanafunzi</span>
                  <button type="button" style={{ ...button, background: selectedClassId === item.id ? '#64748b' : '#256b8a', whiteSpace: 'nowrap' }} onClick={() => showClassStudents(item)}>{selectedClassId === item.id ? 'Ficha wanafunzi' : 'Tazama wanafunzi'}</button>
                  <button type="button" style={{ ...button, background: '#eaf1f7', color: '#173b5e', whiteSpace: 'nowrap' }} onClick={() => editClass(item)}>Hariri</button>
                  <button type="button" style={{ ...button, background: '#fff1f0', color: '#b42318', whiteSpace: 'nowrap' }} onClick={() => deleteClass(item)}>Futa</button>
                </article>
              </div>
            ))}
          </div>
        )}
          </>
        ) : (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              style={{ ...button, background: '#64748b' }}
              onClick={() => {
                setSelectedClassId(null);
                setClassStudents([]);
                setStudentsError('');
                setStudentSearch('');
              }}
            >
              ← Rudi kwenye madarasa
            </button>
          </div>
        )}
      </section>

      {selectedClassId && (
        <section style={{ background: '#fff', padding: 20, border: '1px solid #e2e8f0', borderRadius: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, color: '#173b5e' }}>
              Wanafunzi wa {classes.find(item => item.id === selectedClassId)?.class_name || 'Darasa'}
              {' '}({classStudents.length})
            </h2>
            <button type="button" style={{ ...button, background: '#64748b' }} onClick={() => { setSelectedClassId(null); setClassStudents([]); setStudentsError(''); }}>
              Funga
            </button>
          </div>
          <input style={{...input,marginTop:14}} placeholder="Tafuta mwanafunzi kwa jina au namba ya usajili..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} />
          {studentsLoading ? (
            <p>Inapakia wanafunzi...</p>
          ) : studentsError ? (
            <p style={{ color: '#b42318' }}>{studentsError}</p>
          ) : classStudents.filter(student => { const q=studentSearch.trim().toLowerCase(); return !q || `${student.first_name} ${student.middle_name || ''} ${student.last_name} ${student.admission_no}`.toLowerCase().includes(q); }).length === 0 ? (
            <p style={{ color: '#64748b' }}>Hakuna mwanafunzi aliyesajiliwa katika darasa hili kwa mwaka wa masomo wa sasa.</p>
          ) : (
            <div style={{ overflowX: 'auto', marginTop: 12 }}>
              <table style={{ width: '100%', minWidth: 420, borderCollapse: 'collapse' }}>
                <thead><tr>
                  <th style={{ textAlign: 'left', padding: 10 }}>Na.</th>
                  <th style={{ textAlign: 'left', padding: 10 }}>Namba ya usajili</th>
                  <th style={{ textAlign: 'left', padding: 10 }}>Jina kamili</th>
                  <th style={{ textAlign: 'left', padding: 10 }}>Jinsia</th><th style={{ textAlign: 'left', padding: 10 }}>Mkondo</th><th style={{ textAlign: 'left', padding: 10 }}>Malazi</th>
                </tr></thead>
                <tbody>
                  {classStudents.filter(student => { const q=studentSearch.trim().toLowerCase(); return !q || `${student.first_name} ${student.middle_name || ''} ${student.last_name} ${student.admission_no}`.toLowerCase().includes(q); }).map((student, index) => (
                    <tr key={student.id}>
                      <td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{index + 1}</td>
                      <td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{student.admission_no}</td>
                      <td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{[student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')}</td>
                      <td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{student.gender || '—'}</td><td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{student.stream_name || 'Bila mkondo'}</td><td style={{ padding: 10, borderTop: '1px solid #e2e8f0' }}>{student.accommodation_type || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      </>)}
    </div>
  );
}
