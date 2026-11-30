
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from './supabase';

type School = { id: string; school_name: string };

type Subject = {
  id: string;
  school_id: string;
  subject_code: string;
  subject_name: string;
  education_level: string;
};

const levels = [
  'Primary',
  'Ordinary Secondary',
  'Advanced Secondary'
];

function makeSubjectCode(name: string, existing: Subject[], editingId: string | null, level: string) {
  const words = name.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().match(/[A-Z0-9]+/g) || [];
  if (!words.length) return '';
  const base = words.length === 1 ? words[0].slice(0, 3) : words.map(word => word[0]).join('').slice(0, 6);
  const used = new Set(existing.filter(item => item.id !== editingId && item.education_level === level).map(item => item.subject_code.toUpperCase()));
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(base + suffix)) suffix += 1;
  return base + suffix;
}

const emptyForm = {
  subject_code: '',
  subject_name: '',
  education_level: 'Primary'
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  fontSize: 15,
  background: 'white'
};

const buttonStyle: React.CSSProperties = {
  padding: '11px 16px',
  border: 0,
  borderRadius: 9,
  background: '#173b5e',
  color: 'white',
  fontWeight: 700,
  cursor: 'pointer'
};

export default function SubjectsModule({ view = 'all' }: { view?: 'all' | 'add' | 'list' }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [isStaffTeacher, setIsStaffTeacher] = useState(false);
  const [schoolId, setSchoolId] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadSubjects(id: string) {
    if (!supabase || !id) {
      setSubjects([]);
      return;
    }

    const { data, error } = await supabase
      .from('subjects')
      .select('id,school_id,subject_code,subject_name,education_level')
      .eq('school_id', id)
      .order('subject_name');

    if (error) throw error;
    setSubjects((data || []) as Subject[]);
  }

  useEffect(() => {
    let active = true;

    async function initialise() {
      try {
        if (!supabase) throw new Error('Supabase haijaunganishwa.');

        const { data: roleData, error: roleError } = await supabase.rpc('get_my_staff_role');
        if (roleError) throw roleError;
        const staff = Array.isArray(roleData) ? roleData[0] : roleData;
        const teacher = staff?.is_active && staff.role === 'teacher';
        const academicStaff = staff?.is_active && staff.role === 'academic';
        let rows: School[] = [];

        if (teacher || academicStaff) {
          const { data: assignedSchool, error: schoolError } = await supabase.rpc('get_my_school_for_staff');
          if (schoolError) throw schoolError;
          rows = (Array.isArray(assignedSchool) ? assignedSchool : assignedSchool ? [assignedSchool] : [])
            .map((school: any) => ({ id: school.id, school_name: school.school_name }));
        } else {
          const { data, error } = await supabase
            .from('schools')
            .select('id,school_name')
            .order('school_name');
          if (error) throw error;
          rows = (data || []) as School[];
        }

        if (!active) return;
        setIsStaffTeacher(!!teacher);
        setSchools(rows);

        if (rows.length) {
          setSchoolId(rows[0].id);

          const result = await supabase
            .from('subjects')
            .select('id,school_id,subject_code,subject_name,education_level')
            .eq('school_id', rows[0].id)
            .order('subject_name');

          if (result.error) throw result.error;

          if (active) {
            setSubjects((result.data || []) as Subject[]);
          }
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }

    initialise();
    return () => { active = false; };
  }, []);

  async function changeSchool(id: string) {
    setSchoolId(id);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setNotice('');

    try {
      setLoading(true);
      await loadSubjects(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setNotice('');
  }

  function editSubject(item: Subject) {
    setEditingId(item.id);
    setForm({
      subject_code: item.subject_code,
      subject_name: item.subject_name,
      education_level: item.education_level
    });
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveSubject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!supabase || !schoolId) {
      setError('Chagua shule kwanza.');
      return;
    }

    const name = form.subject_name.trim();
    const code = makeSubjectCode(name, subjects, editingId, form.education_level);

    if (!name || !code) {
      setError('Ingiza jina sahihi la somo ili code ijitengeneze.');
      return;
    }

    const duplicate = subjects.some(item =>
      item.id !== editingId &&
      item.education_level === form.education_level &&
      (
        item.subject_name.toLowerCase() === name.toLowerCase()
      )
    );

    if (duplicate) {
      setError('Code au jina la somo tayari lipo kwenye ngazi hii.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      school_id: schoolId,
      subject_code: code,
      subject_name: name,
      education_level: form.education_level
    };

    try {
      const result = editingId
        ? await supabase
            .from('subjects')
            .update(payload)
            .eq('id', editingId)
            .eq('school_id', schoolId)
        : await supabase
            .from('subjects')
            .insert(payload);

      if (result.error) throw result.error;

      setNotice(editingId ? 'Somo limehaririwa.' : 'Somo limeongezwa.');
      setEditingId(null);
      setForm(emptyForm);
      await loadSubjects(schoolId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteSubject(item: Subject) {
    if (!supabase) return;

    if (!window.confirm(`Una uhakika unataka kufuta ${item.subject_name}?`)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('subjects')
        .delete()
        .eq('id', item.id)
        .eq('school_id', schoolId);

      if (error) throw error;

      setSubjects(current => current.filter(row => row.id !== item.id));
      setNotice('Somo limefutwa.');

      if (editingId === item.id) cancelEdit();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();

    return subjects.filter(item =>
      (!q ||
        item.subject_name.toLowerCase().includes(q) ||
        item.subject_code.toLowerCase().includes(q)) &&
      (levelFilter === 'All' || item.education_level === levelFilter)
    );
  }, [subjects, search, levelFilter]);

  return (
    <div className="subjects-module">
      <style>{`
        .subjects-module {
          display: grid;
          gap: 20px;
          color: #243447;
          width: 100%;
          min-width: 0;
        }

        .subjects-card {
          background: white;
          padding: 20px;
          border: 1px solid #e2e8f0;
          border-radius: 18px;
          min-width: 0;
        }

        .subjects-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 14px;
          table-layout: auto;
        }

        .subjects-table th,
        .subjects-table td {
          padding: 12px;
          text-align: left;
          border-bottom: 1px solid #e2e8f0;
          vertical-align: middle;
        }

        .subjects-table th {
          background: #f8fafc;
          font-weight: 700;
        }

        .subject-name-cell {
          overflow-wrap: anywhere;
          word-break: normal;
        }

        .subject-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .subject-action-btn {
          padding: 9px 13px;
          border: 0;
          border-radius: 9px;
          color: white;
          font-weight: 700;
          cursor: pointer;
          min-height: 40px;
        }

        .subject-edit {
          background: #173b5e;
        }

        .subject-delete {
          background: #b42318;
        }

        .subjects-table-wrap {
          width: 100%;
          max-width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: thin;
          margin-top: 14px;
        }

        .subjects-table {
          min-width: 720px;
          width: 100%;
          border-collapse: collapse;
        }

        .subjects-table th,
        .subjects-table td {
          white-space: nowrap;
        }

        .subject-name-cell {
          min-width: 190px;
        }

        @media (max-width: 600px) {
          .subjects-card {
            padding: 15px;
            border-radius: 15px;
          }

          .subjects-card h2 {
            font-size: 21px;
            line-height: 1.35;
          }

          /* Keep each subject on one horizontal row; swipe left/right to see all columns. */
          .subjects-table-wrap {
            margin-left: -2px;
            width: calc(100% + 4px);
            padding-bottom: 8px;
          }

          .subjects-table {
            display: table;
            width: max-content;
            min-width: 720px;
            table-layout: auto;
          }

          .subjects-table thead {
            display: table-header-group;
          }

          .subjects-table tbody {
            display: table-row-group;
          }

          .subjects-table tr {
            display: table-row;
          }

          .subjects-table th,
          .subjects-table td {
            display: table-cell;
            padding: 13px 15px;
            white-space: nowrap;
            vertical-align: middle;
          }

          .subjects-table td::before {
            content: none;
          }

          .subject-actions {
            display: flex;
            flex-wrap: nowrap;
            gap: 8px;
          }

          .subject-action-btn {
            flex: 0 0 auto;
            min-width: 86px;
            padding: 10px 12px;
            font-size: 14px;
          }
        }
      `}</style>

      {(view === 'all' || view === 'add') && (<section className="subjects-card">
        <h2>{editingId ? 'Hariri Somo' : 'Usajili wa Masomo'}</h2>

        {error && <p style={{ color: '#b42318' }}>{error}</p>}
        {notice && <p style={{ color: '#16845b' }}>{notice}</p>}

        {!isStaffTeacher && <label>
          Chagua shule
          <select
            style={inputStyle}
            value={schoolId}
            disabled={!!editingId}
            onChange={e => changeSchool(e.target.value)}
          >
            <option value="">Chagua shule</option>
            {schools.map(s => (
              <option key={s.id} value={s.id}>{s.school_name}</option>
            ))}
          </select>
        </label>}

        {!isStaffTeacher && <form
          onSubmit={saveSubject}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))',
            gap: 14,
            marginTop: 16
          }}
        >
          <label>
            Code ya somo *
            <input
              style={inputStyle}
              value={makeSubjectCode(form.subject_name, subjects, editingId, form.education_level)}
              placeholder="Itajazwa moja kwa moja (mfano: MAT)"
              readOnly
              aria-readonly="true"
              title="Code hutengenezwa moja kwa moja kutokana na jina la somo"
            />
          </label>

          <label>
            Jina la somo *
            <input
              style={inputStyle}
              required
              value={form.subject_name}
              placeholder="Mfano: Mathematics"
              onChange={e => setForm({
                ...form,
                subject_name: e.target.value,
                subject_code: makeSubjectCode(e.target.value, subjects, editingId, form.education_level)
              })}
            />
          </label>

          <label>
            Ngazi ya elimu *
            <select
              style={inputStyle}
              value={form.education_level}
              onChange={e => setForm({
                ...form,
                education_level: e.target.value,
                subject_code: makeSubjectCode(form.subject_name, subjects, editingId, e.target.value)
              })}
            >
              {levels.map(level => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </label>

          <div style={{
            display: 'flex',
            gap: 8,
            alignItems: 'end',
            flexWrap: 'wrap'
          }}>
            <button style={buttonStyle} disabled={saving || !schoolId}>
              {saving ? 'Inahifadhi...' :
                editingId ? 'Hifadhi Mabadiliko' : 'Sajili Somo'}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                style={{ ...buttonStyle, background: '#64748b' }}
              >
                Ghairi
              </button>
            )}
          </div>
        </form>}
      </section>)}

      {(view === 'all' || view === 'list') && (<section className="subjects-card">
        <h2>Masomo Yaliyosajiliwa ({visible.length})</h2>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))',
          gap: 10
        }}>
          <input
            style={inputStyle}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tafuta kwa jina au code..."
          />

          <select
            style={inputStyle}
            value={levelFilter}
            onChange={e => setLevelFilter(e.target.value)}
          >
            <option value="All">Ngazi zote</option>
            {levels.map(level => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </div>

        {loading ? <p>Inapakia...</p> :
          visible.length === 0 ? <p>Hakuna masomo yaliyopatikana.</p> : (
          <div className="subjects-table-wrap" role="region" aria-label="Masomo yaliyosajiliwa; telezesha kushoto au kulia kuona safu zote" tabIndex={0}>
          <table className="subjects-table">
            <thead>
              <tr>
                <th>Na.</th>
                <th>Code</th>
                <th>Jina la somo</th>
                <th>Ngazi</th>
                {!isStaffTeacher && <th>Vitendo</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((item, index) => (
                <tr key={item.id}>
                  <td data-label="Na.">{index + 1}</td>
                  <td data-label="Code">{item.subject_code}</td>
                  <td data-label="Jina la somo" className="subject-name-cell">
                    {item.subject_name}
                  </td>
                  <td data-label="Ngazi">{item.education_level}</td>
                  {!isStaffTeacher && <td data-label="Vitendo" className="subject-actions-cell">
                    <div className="subject-actions">
                      <button
                        onClick={() => editSubject(item)}
                        className="subject-action-btn subject-edit"
                      >
                        Hariri
                      </button>
                      <button
                        onClick={() => deleteSubject(item)}
                        className="subject-action-btn subject-delete"
                      >
                        Futa
                      </button>
                    </div>
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>)}
    </div>
  );
}
