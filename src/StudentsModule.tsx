
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import BulkImportPanel from './BulkImportPanel';

type School = {
  id: string;
  school_name: string;
  school_code?: string;
};

type Student = {
  id: string;
  school_id: string;
  admission_no: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  gender?: string | null;
  date_of_birth?: string | null;
  photo_url?: string | null;
  phone?: string | null;
  address?: string | null;
  admission_date?: string | null;
  status?: string | null;
  photo_display?: string | null;
};

const BUCKET = 'student-photos';

const emptyForm = {
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: '',
  date_of_birth: '',
  phone: '',
  address: '',
  admission_date: '',
  status: 'Active'
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '12px 14px',
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  fontSize: 15,
  background: '#fff',
  color: '#1e293b'
};

const labelStyle: React.CSSProperties = {
  display: 'grid',
  gap: 7,
  fontWeight: 600,
  color: '#334155',
  fontSize: 14
};

const buttonStyle: React.CSSProperties = {
  border: 0,
  borderRadius: 9,
  padding: '10px 14px',
  background: '#173b5e',
  color: '#fff',
  fontWeight: 700,
  cursor: 'pointer'
};

function normalizeStudentName(first?: string | null, middle?: string | null, last?: string | null) {
  return [first, middle, last]
    .filter(Boolean)
    .join(' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‐‑‒–—-]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export default function StudentsModule({ isStaffTeacher = false, view = 'all' }: { isStaffTeacher?: boolean; view?: 'all' | 'register' | 'import' | 'list' }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<Student | null>(null);

  useEffect(() => {
    setShowForm(view === 'register');
    setShowBulkImport(view === 'import');
  }, [view]);

  async function getPhotoUrl(path?: string | null) {
    if (!path) return null;

    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600);

    if (error) {
      console.error('Photo URL error:', error.message);
      return null;
    }

    return data.signedUrl;
  }

  async function fetchAllStudents(id: string): Promise<Student[]> {
    const pageSize = 500;
    const allRows: Student[] = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .eq('school_id', id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      const page = (data || []) as Student[];
      allRows.push(...page);
      if (page.length < pageSize) break;
    }
    return allRows;
  }

  async function loadStudents(id = schoolId) {
    if (!id) {
      setStudents([]);
      return;
    }

    const rows = await fetchAllStudents(id);

    const withPhotos = await Promise.all(
      rows.map(async student => ({
        ...student,
        photo_display: await getPhotoUrl(student.photo_url)
      }))
    );

    setStudents(withPhotos);
  }

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        setLoading(true);
        setError('');

        // Staff accounts are not school_members. Resolve their own school
        // through the SECURITY DEFINER RPC instead of querying the schools
        // table directly (which is intentionally not readable by staff RLS).
        // Resolve staff accounts using the dedicated school RPC first.
        // Fall back to the staff-role RPC because some deployed database
        // versions expose school_id there even if the school RPC is stale.
        let assignedSchool: { id?: string; school_id?: string; school_name?: string } | null = null;

        const { data: assignedData, error: assignedError } =
          await supabase.rpc('get_my_school_for_staff');

        if (!assignedError) {
          assignedSchool = Array.isArray(assignedData)
            ? assignedData[0]
            : assignedData;
        }

        if (!assignedSchool?.id && !assignedSchool?.school_id) {
          const { data: staffData, error: staffError } =
            await supabase.rpc('get_my_staff_role');

          if (!staffError) {
            const staff = Array.isArray(staffData) ? staffData[0] : staffData;
            if (staff?.is_active && staff?.school_id) {
              assignedSchool = {
                id: staff.school_id,
                school_name: 'Shule yangu'
              };
            }
          }
        }

        if (!active) return;

        let rows: School[] = [];

        const staffSchoolId = assignedSchool?.id || assignedSchool?.school_id;

        if (staffSchoolId) {
          rows = [{
            id: staffSchoolId,
            school_name: assignedSchool?.school_name || 'Shule yangu'
          }];
        } else {
          // Platform and school administrators retain their existing
          // multi-school / membership-based school selection.
          const { data, error } = await supabase
            .from('schools')
            .select('id, school_name, school_code')
            .order('school_name');

          if (error) throw error;
          rows = (data || []) as School[];
        }

        if (!active) return;
        setSchools(rows);

        if (rows.length) {
          setSchoolId(rows[0].id);

          const studentRows = await fetchAllStudents(rows[0].id);

          const withPhotos = await Promise.all(
            studentRows.map(async student => ({
              ...student,
              photo_display: await getPhotoUrl(student.photo_url)
            }))
          );

          if (active) setStudents(withPhotos);
        }
      } catch (e) {
        if (active) {
          setError(
            e instanceof Error
              ? e.message
              : 'Imeshindikana kupakia taarifa.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitialData();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelectedPhoto(null);
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  async function changeSchool(id: string) {
    setSchoolId(id);
    setEditingId(null);
    setForm(emptyForm);
    setPhotoFile(null);
    setPhotoPreview('');
    setError('');
    setMessage('');

    try {
      setLoading(true);
      await loadStudents(id);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Imeshindikana kupakia wanafunzi.'
      );
    } finally {
      setLoading(false);
    }
  }

  function choosePhoto(file?: File) {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Chagua faili la picha.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Picha isiwe kubwa kuliko MB 5.');
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setError('');
  }

  function startEdit(student: Student) {
    setEditingId(student.id);
    setShowForm(true);

    setForm({
      first_name: student.first_name || '',
      middle_name: student.middle_name || '',
      last_name: student.last_name || '',
      gender: student.gender || '',
      date_of_birth: student.date_of_birth || '',
      phone: student.phone || '',
      address: student.address || '',
      admission_date: student.admission_date || '',
      status: student.status || 'Active'
    });

    setPhotoFile(null);
    setPhotoPreview(student.photo_display || '');
    setError('');
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setPhotoFile(null);
    setPhotoPreview('');
    setError('');
    setMessage('');
  }

  async function uploadPhoto(): Promise<string | null> {
    if (!photoFile) return null;

    const extension =
      photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';

    const filePath =
      `${schoolId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, photoFile, {
        cacheControl: '3600',
        upsert: false,
        contentType: photoFile.type
      });

    if (error) throw error;

    return filePath;
  }

  async function saveStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId) {
      setError('Chagua shule kwanza.');
      return;
    }

    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('Jaza jina la kwanza na jina la mwisho.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    let uploadedPath: string | null = null;

    try {
      if (!editingId) {
        const targetName = normalizeStudentName(form.first_name, form.middle_name, form.last_name);
        const pageSize = 500;
        for (let from = 0; ; from += pageSize) {
          const { data: existingRows, error: duplicateCheckError } = await supabase
            .from('students')
            .select('id,admission_no,first_name,middle_name,last_name')
            .eq('school_id', schoolId)
            .order('id')
            .range(from, from + pageSize - 1);
          if (duplicateCheckError) throw duplicateCheckError;
          const duplicate = (existingRows || []).find(student =>
            normalizeStudentName(student.first_name, student.middle_name, student.last_name) === targetName
          );
          if (duplicate) {
            throw new Error(`Mwanafunzi mwenye majina haya tayari yupo (Namba: ${duplicate.admission_no}). Hakiki kabla ya kusajili tena.`);
          }
          if ((existingRows || []).length < pageSize) break;
        }
      }

      if (photoFile) uploadedPath = await uploadPhoto();

      const payload: Record<string, unknown> = {
        school_id: schoolId,
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(),
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        admission_date: form.admission_date || null,
        status: form.status
      };

      if (uploadedPath) {
        payload.photo_url = uploadedPath;
      } else if (!editingId) {
        payload.photo_url = null;
      }

      if (editingId) {
        const { error } = await supabase
          .from('students')
          .update(payload)
          .eq('id', editingId)
          .eq('school_id', schoolId);
        if (error) throw error;
        setMessage('Taarifa za mwanafunzi zimehaririwa kikamilifu.');
      } else {
        const { data, error } = await supabase
          .from('students')
          .insert(payload)
          .select('admission_no')
          .single();
        if (error) throw error;
        setMessage(`Mwanafunzi amesajiliwa kikamilifu. Namba yake ya usajili ni ${data.admission_no}.`);
      }

      setEditingId(null);
      setShowForm(false);
      setForm(emptyForm);
      setPhotoFile(null);
      setPhotoPreview('');

      await loadStudents(schoolId);
    } catch (e) {
      const err = e as { message?: string; code?: string };

      if (uploadedPath) {
        await supabase.storage.from(BUCKET).remove([uploadedPath]);
      }

      setError(
        err.code === '23505'
          ? 'Namba hii ya usajili tayari imetumika.'
          : err.message || 'Imeshindikana kuhifadhi taarifa.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteStudent(student: Student) {
    const fullName = [
      student.first_name,
      student.middle_name,
      student.last_name
    ].filter(Boolean).join(' ');

    const confirmed = window.confirm(
      `Una uhakika unataka kumfuta ${fullName} (${student.admission_no})? Kitendo hiki hakiwezi kurejeshwa.`
    );

    if (!confirmed) return;

    setDeletingId(student.id);
    setError('');
    setMessage('');

    try {
      const { error } = await supabase
        .from('students')
        .delete()
        .eq('id', student.id)
        .eq('school_id', schoolId);

      if (error) throw error;

      if (
        student.photo_url &&
        !student.photo_url.startsWith('http://') &&
        !student.photo_url.startsWith('https://')
      ) {
        const { error: photoError } = await supabase.storage
          .from(BUCKET)
          .remove([student.photo_url]);

        if (photoError) {
          console.error('Photo deletion error:', photoError.message);
        }
      }

      setStudents(current =>
        current.filter(item => item.id !== student.id)
      );

      if (selectedPhoto?.id === student.id) {
        setSelectedPhoto(null);
      }

      if (editingId === student.id) cancelEdit();

      setMessage(`${fullName} amefutwa kikamilifu.`);
    } catch (e) {
      const err = e as { message?: string };
      setError(err.message || 'Imeshindikana kufuta mwanafunzi.');
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteSelectedStudents() {
    const selected = students.filter(student => selectedStudentIds.includes(student.id));
    if (!selected.length) {
      setError('Chagua angalau mwanafunzi mmoja wa kufuta.');
      return;
    }

    const confirmed = window.confirm(
      `Una uhakika unataka kufuta wanafunzi ${selected.length} waliochaguliwa? Taarifa zao zitafutwa kwenye shule hii. Kitendo hiki hakiwezi kurejeshwa.`
    );
    if (!confirmed) return;

    setBulkDeleting(true);
    setError('');
    setMessage('');

    try {
      const { error } = await supabase
        .from('students')
        .delete()
        .in('id', selected.map(student => student.id))
        .eq('school_id', schoolId);

      if (error) throw error;

      const photoPaths = selected
        .map(student => student.photo_url)
        .filter((path): path is string =>
          Boolean(path) &&
          !path!.startsWith('http://') &&
          !path!.startsWith('https://')
        );

      if (photoPaths.length) {
        const { error: photoError } = await supabase.storage
          .from(BUCKET)
          .remove(photoPaths);
        if (photoError) console.error('Bulk photo deletion error:', photoError.message);
      }

      setStudents(current => current.filter(student => !selectedStudentIds.includes(student.id)));
      setSelectedStudentIds([]);
      setMessage(`Wanafunzi ${selected.length} wamefutwa kikamilifu.`);
    } catch (e) {
      const err = e as { message?: string };
      setError(err.message || 'Imeshindikana kufuta wanafunzi waliochaguliwa.');
    } finally {
      setBulkDeleting(false);
    }
  }

  async function refreshStudents() {
    try {
      setError('');
      await loadStudents(schoolId);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Imeshindikana kuonyesha wanafunzi.'
      );
    }
  }

  const filteredStudents = students.filter(student => {
    const name = [
      student.first_name,
      student.middle_name,
      student.last_name,
      student.admission_no,
      student.phone
    ].filter(Boolean).join(' ').toLowerCase();

    return name.includes(search.toLowerCase());
  });

  return (
    <div style={{ display: 'grid', gap: 22, color: '#243447' }}>
      {!isStaffTeacher && (
        <section style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 18,
          padding: 20
        }}>
          <label style={{ ...labelStyle }}>
            Chagua shule
            <select
              style={inputStyle}
              value={schoolId}
              onChange={e => changeSchool(e.target.value)}
              disabled={!!editingId || loading}
            >
              <option value="" disabled>Chagua shule</option>
              {schools.map(school => (
                <option key={school.id} value={school.id}>
                  {school.school_name}
                  {school.school_code ? ` (${school.school_code})` : ''}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}
      {!isStaffTeacher && (view !== 'list' || !!editingId) && (
      <section style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 18,
        padding: 20
      }}>
        <h2 style={{ marginTop: 0 }}>
          {editingId
            ? 'Hariri Taarifa za Mwanafunzi'
            : 'Usajili wa Wanafunzi'}
        </h2>

        <p style={{ color: '#64748b' }}>
          Sajili wanafunzi na uhifadhi taarifa pamoja na picha zao.
        </p>

        {error && (
          <div role="alert" style={{
            background: '#fff1f0',
            color: '#b42318',
            padding: 12,
            borderRadius: 9,
            marginBottom: 14
          }}>
            {error}
          </div>
        )}

        {message && (
          <div role="status" style={{
            background: '#ecfdf3',
            color: '#16845b',
            padding: 12,
            borderRadius: 9,
            marginBottom: 14
          }}>
            {message}
          </div>
        )}

        {schools.length === 0 && !loading ? (
          <p>Hakuna shule iliyosajiliwa. Sajili shule kwanza.</p>
        ) : (
          <>
            {view !== 'register' && !editingId && schoolId && (
              <div style={{ marginBottom: 18 }}>
                <button
                  type="button"
                  onClick={() => setShowBulkImport(true)}
                  style={{
                    ...buttonStyle,
                    width: '100%',
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    fontSize: 16
                  }}
                >
                  <span aria-hidden="true">⇧</span>
                  Import Wanafunzi (Excel / CSV / Copy-Paste)
                </button>
              </div>
            )}

            {showBulkImport && !editingId && schoolId && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Import wanafunzi"
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 1000,
                  background: 'rgba(15,23,42,0.62)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 14,
                  overflowY: 'auto'
                }}
              >
                <div style={{
                  width: '100%',
                  maxWidth: 680,
                  maxHeight: '92vh',
                  overflowY: 'auto',
                  background: '#fff',
                  borderRadius: 18,
                  padding: 16,
                  boxShadow: '0 20px 60px rgba(0,0,0,0.25)'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginBottom: 12
                  }}>
                    <h3 style={{ margin: 0 }}>Import Wanafunzi</h3>
                    <button
                      type="button"
                      onClick={() => setShowBulkImport(false)}
                      aria-label="Funga"
                      style={{ ...buttonStyle, background: '#64748b', padding: '8px 13px' }}
                    >
                      Funga ✕
                    </button>
                  </div>
                  <BulkImportPanel
                    kind="students"
                    schoolId={schoolId}
                    onComplete={async () => {
                      await loadStudents(schoolId);
                      setShowBulkImport(false);
                    }}
                  />
                </div>
              </div>
            )}

            {view !== 'import' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '8px 0 16px', padding: 14, borderRadius: 12, background: '#f1f5f9' }}>
              <div>
                <strong style={{ color: '#173b5e' }}>{showForm ? (editingId ? 'Unahariri taarifa' : 'Fomu ya usajili') : 'Usajili wa Wanafunzi'}</strong>
                <div style={{ color: '#64748b', fontSize: 13, marginTop: 3 }}>{showForm ? 'Jaza taarifa kisha hifadhi.' : 'Fungua fomu pale unapohitaji kusajili mwanafunzi mpya.'}</div>
              </div>
              <button type="button" onClick={() => { if (showForm && editingId) cancelEdit(); setShowForm(value => !value); setError(''); setMessage(''); }} style={{ ...buttonStyle, minHeight: 44 }}>
                {showForm ? 'Funga fomu' : '+ Sajili Mwanafunzi'}
              </button>
            </div>
            )}

            {showForm && (
            <form
              onSubmit={saveStudent}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))',
                gap: 14
              }}
            >
              <label style={labelStyle}>
                Namba ya usajili
                <input
                  style={{ ...inputStyle, background: '#f1f5f9', color: '#475569' }}
                  value={editingId
                    ? students.find(student => student.id === editingId)?.admission_no || ''
                    : 'Itatolewa na mfumo baada ya kuhifadhi'}
                  readOnly
                />
                <span style={{ color: '#64748b', fontSize: 12, fontWeight: 400 }}>
                  {editingId ? 'Namba hii haiwezi kubadilishwa.' : 'Mfumo utatoa namba ya kipekee moja kwa moja baada ya usajili.'}
                </span>
              </label>

              <label style={labelStyle}>
                Jina la kwanza *
                <input
                  style={inputStyle}
                  required
                  value={form.first_name}
                  onChange={e => setForm({ ...form, first_name: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Jina la kati
                <input
                  style={inputStyle}
                  value={form.middle_name}
                  onChange={e => setForm({ ...form, middle_name: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Jina la mwisho *
                <input
                  style={inputStyle}
                  required
                  value={form.last_name}
                  onChange={e => setForm({ ...form, last_name: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Jinsia
                <select
                  style={inputStyle}
                  value={form.gender}
                  onChange={e => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="">Chagua jinsia</option>
                  <option value="Male">Mwanaume</option>
                  <option value="Female">Mwanamke</option>
                </select>
              </label>

              <label style={labelStyle}>
                Tarehe ya kuzaliwa
                <input
                  style={inputStyle}
                  type="date"
                  value={form.date_of_birth}
                  onChange={e => setForm({ ...form, date_of_birth: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Tarehe ya kujiunga
                <input
                  style={inputStyle}
                  type="date"
                  value={form.admission_date}
                  onChange={e => setForm({ ...form, admission_date: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Namba ya simu
                <input
                  style={inputStyle}
                  value={form.phone}
                  onChange={e => setForm({ ...form, phone: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Anwani
                <input
                  style={inputStyle}
                  value={form.address}
                  onChange={e => setForm({ ...form, address: e.target.value })}
                />
              </label>

              <label style={labelStyle}>
                Picha ya mwanafunzi
                <input
                  style={inputStyle}
                  type="file"
                  accept="image/*"
                  onChange={e => choosePhoto(e.target.files?.[0])}
                />
                <span style={{
                  color: '#64748b',
                  fontSize: 12,
                  fontWeight: 400
                }}>
                  JPG, PNG au picha nyingine. Upeo MB 5.
                </span>
              </label>

              {photoPreview && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12
                }}>
                  <img
                    src={photoPreview}
                    alt="Picha ya mwanafunzi"
                    style={{
                      width: 90,
                      height: 90,
                      objectFit: 'cover',
                      borderRadius: 12,
                      border: '1px solid #cbd5e1'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFile(null);
                      setPhotoPreview('');
                    }}
                    style={{ ...buttonStyle, background: '#64748b' }}
                  >
                    Ondoa picha
                  </button>
                </div>
              )}

              <label style={labelStyle}>
                Hali ya mwanafunzi
                <select
                  style={inputStyle}
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                >
                  <option value="Active">Anaendelea</option>
                  <option value="Inactive">Hajasoma kwa sasa</option>
                  <option value="Transferred">Amehamia</option>
                  <option value="Graduated">Amemaliza</option>
                </select>
              </label>

              <div style={{
                display: 'flex',
                alignItems: 'end',
                gap: 8,
                flexWrap: 'wrap'
              }}>
                <button
                  style={buttonStyle}
                  type="submit"
                  disabled={saving || !schoolId}
                >
                  {saving
                    ? 'Inahifadhi...'
                    : editingId
                      ? 'Hifadhi Mabadiliko'
                      : 'Sajili Mwanafunzi'}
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
            </form>
            )}
          </>
        )}
      </section>

      )}

      {view !== 'register' && view !== 'import' && (
      <section style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 18,
        padding: 20,
        overflowX: 'auto'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <h2>Wanafunzi ({filteredStudents.length})</h2>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!isStaffTeacher && (
            <button
              type="button"
              style={{ ...buttonStyle, background: selectMode ? '#173b5e' : '#eaf1f7', color: selectMode ? '#fff' : '#173b5e' }}
              onClick={() => {
                setSelectMode(current => {
                  if (current) setSelectedStudentIds([]);
                  return !current;
                });
              }}
            >
              {selectMode ? 'Funga Select' : 'Select'}
            </button>
            )}
            <button
              type="button"
              style={{
                ...buttonStyle,
                background: '#eaf1f7',
                color: '#173b5e'
              }}
              onClick={refreshStudents}
            >
              Onyesha upya
            </button>
          </div>
        </div>

        {!isStaffTeacher && selectMode && selectedStudentIds.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14, padding: 12, background: '#fff1f0', borderRadius: 10 }}>
            <strong>{selectedStudentIds.length} wamechaguliwa</strong>
            <button
              type="button"
              onClick={deleteSelectedStudents}
              disabled={bulkDeleting}
              style={{ ...buttonStyle, background: '#b42318' }}
            >
              {bulkDeleting ? 'Inafuta...' : `Futa waliochaguliwa (${selectedStudentIds.length})`}
            </button>
          </div>
        )}

        <input
          style={{ ...inputStyle, marginBottom: 16 }}
          placeholder="Tafuta kwa jina, namba ya usajili au simu..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {loading ? (
          <p>Inapakia...</p>
        ) : filteredStudents.length === 0 ? (
          <p>Hakuna wanafunzi waliopatikana.</p>
        ) : (
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            minWidth: 850
          }}>
            <thead>
              <tr>
                {!isStaffTeacher && selectMode && (
                  <th style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    <input
                      type="checkbox"
                      aria-label="Chagua wanafunzi wote wanaoonekana"
                      checked={filteredStudents.length > 0 && filteredStudents.every(student => selectedStudentIds.includes(student.id))}
                      onChange={event => setSelectedStudentIds(current => event.target.checked
                        ? Array.from(new Set([...current, ...filteredStudents.map(student => student.id)]))
                        : current.filter(id => !filteredStudents.some(student => student.id === id))
                      )}
                    />
                  </th>
                )}
                {[
                  'Na.',
                  'Picha',
                  'Namba',
                  'Jina kamili',
                  'Jinsia',
                  'Simu',
                  'Tarehe ya kujiunga',
                  'Hali',
                  'Vitendo'
                ].filter((_, index) => !isStaffTeacher || index < 7).map(item => (
                  <th
                    key={item}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderBottom: '1px solid #e2e8f0'
                    }}
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filteredStudents.map((student, index) => (
                <tr key={student.id}>
                  {selectMode && (
                    <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                      <input
                        type="checkbox"
                        aria-label={`Chagua ${student.first_name} ${student.last_name}`}
                        checked={selectedStudentIds.includes(student.id)}
                        onChange={event => setSelectedStudentIds(current =>
                          event.target.checked
                            ? [...current, student.id]
                            : current.filter(id => id !== student.id)
                        )}
                      />
                    </td>
                  )}
                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0', fontWeight: 700 }}>
                    {index + 1}
                  </td>
                  <td style={{
                    padding: 10,
                    borderBottom: '1px solid #e2e8f0'
                  }}>
                    {student.photo_display ? (
                      <button
                        type="button"
                        onClick={() => setSelectedPhoto(student)}
                        aria-label="Fungua picha kwa ukubwa mkubwa"
                        style={{
                          border: 0,
                          padding: 0,
                          background: 'transparent',
                          cursor: 'zoom-in'
                        }}
                      >
                        <img
                          src={student.photo_display}
                          alt={`Picha ya ${student.first_name} ${student.last_name}`}
                          style={{
                            width: 52,
                            height: 52,
                            borderRadius: 8,
                            objectFit: 'cover',
                            display: 'block'
                          }}
                        />
                      </button>
                    ) : '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {student.admission_no}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {[student.first_name, student.middle_name, student.last_name]
                      .filter(Boolean).join(' ')}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {student.gender === 'Male'
                      ? 'Mwanaume'
                      : student.gender === 'Female'
                        ? 'Mwanamke'
                        : '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {student.phone || '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {student.admission_date || '—'}
                  </td>

                  {!isStaffTeacher && (
                    <>
                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {student.status || '—'}
                  </td>

                  <td style={{
                    padding: 10,
                    borderBottom: '1px solid #e2e8f0',
                    whiteSpace: 'nowrap'
                  }}>
                    <button
                      type="button"
                      onClick={() => startEdit(student)}
                      style={{
                        ...buttonStyle,
                        padding: '8px 12px',
                        marginRight: 7
                      }}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteStudent(student)}
                      disabled={deletingId === student.id}
                      style={{
                        ...buttonStyle,
                        padding: '8px 12px',
                        background: '#b42318'
                      }}
                    >
                      {deletingId === student.id ? 'Inafuta...' : 'Delete'}
                    </button>
                  </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      )}

      {selectedPhoto?.photo_display && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Picha ya mwanafunzi"
          onClick={() => setSelectedPhoto(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedPhoto(null)}
            aria-label="Funga picha"
            style={{
              position: 'absolute',
              top: 18,
              right: 18,
              border: 0,
              borderRadius: 999,
              width: 44,
              height: 44,
              background: '#fff',
              color: '#173b5e',
              fontSize: 26,
              cursor: 'pointer'
            }}
          >
            ×
          </button>

          <div
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: 'min(900px, 100%)',
              maxHeight: '90vh',
              display: 'grid',
              justifyItems: 'center',
              gap: 12
            }}
          >
            <img
              src={selectedPhoto.photo_display}
              alt={`Picha ya ${selectedPhoto.first_name} ${selectedPhoto.last_name}`}
              style={{
                display: 'block',
                maxWidth: '100%',
                maxHeight: '78vh',
                objectFit: 'contain',
                borderRadius: 12,
                background: '#fff'
              }}
            />

            <div style={{
              color: '#fff',
              textAlign: 'center',
              fontWeight: 700
            }}>
              {[
                selectedPhoto.first_name,
                selectedPhoto.middle_name,
                selectedPhoto.last_name
              ].filter(Boolean).join(' ')}
              {' — '}
              {selectedPhoto.admission_no}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
