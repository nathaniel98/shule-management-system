
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type CSSProperties,
  useRef
} from 'react';
import { Printer, FileDown, FileSpreadsheet, ChevronDown } from 'lucide-react';
import { supabase } from './supabase';
import BulkImportPanel from './BulkImportPanel';

type School = {
  id: string;
  school_name: string;
  school_code?: string | null;
};

type Teacher = {
  id: string;
  school_id: string;
  employee_no: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  photo_url?: string | null;
  employment_date?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type TeacherForm = {
  employee_no: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  phone: string;
  email: string;
  address: string;
  photo_url: string;
  employment_date: string;
  status: string;
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return fallback;
}

function generateEmployeeNo(): string {
  const year = new Date().getFullYear();
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  const serial = (values[0] % 1000000).toString().padStart(6, '0');
  return `AJR-${year}-${serial}`;
}

const emptyForm: TeacherForm = {
  employee_no: generateEmployeeNo(),
  first_name: '',
  middle_name: '',
  last_name: '',
  phone: '',
  email: '',
  address: '',
  photo_url: '',
  employment_date: '',
  status: 'Active'
};

const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '12px 14px',
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  fontSize: 15,
  background: '#fff',
  color: '#1e293b'
};

const labelStyle: CSSProperties = {
  display: 'grid',
  gap: 7,
  fontWeight: 600,
  color: '#334155',
  fontSize: 14
};

const buttonStyle: CSSProperties = {
  border: 0,
  borderRadius: 9,
  padding: '10px 14px',
  background: '#173b5e',
  color: '#fff',
  fontWeight: 700,
  cursor: 'pointer'
};

export default function TeachersModule({ view = 'all', isSuperAdmin = false }: { view?: 'all' | 'register' | 'import' | 'list'; isSuperAdmin?: boolean }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [form, setForm] = useState<TeacherForm>(emptyForm);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);

  useEffect(() => {
    if (view === 'register') { setShowForm(true); setShowBulkImport(false); }
    else if (view === 'import') { setShowForm(false); setShowBulkImport(true); }
    else if (view === 'list') { setShowForm(false); setShowBulkImport(false); }
    else { setShowForm(false); setShowBulkImport(false); }
  }, [view]);

  async function loadTeachers(id: string) {
    if (!id) {
      setTeachers([]);
      return;
    }

    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .eq('school_id', id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    setTeachers((data || []) as Teacher[]);
  }

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        setLoading(true);
        setError('');

        let rows: School[] = [];

        if (isSuperAdmin) {
          // Platform Super Admin must be able to choose any school,
          // including when opening the teachers list directly.
          const { data, error } = await supabase
            .from('schools')
            .select('id, school_name, school_code')
            .order('school_name');
          if (error) throw error;
          rows = (data || []) as School[];
        } else {
          // Staff users resolve their assigned school through the staff RPC.
          const { data: assignedData, error: assignedError } =
            await supabase.rpc('get_my_school_for_staff');
          if (assignedError) throw assignedError;

          const assignedSchool = Array.isArray(assignedData)
            ? assignedData[0]
            : assignedData;

          if (assignedSchool?.id) {
            rows = [{
              id: assignedSchool.id,
              school_name: assignedSchool.school_name || 'Shule yangu'
            }];
          } else {
            const { data, error } = await supabase
              .from('schools')
              .select('id, school_name, school_code')
              .order('school_name');
            if (error) throw error;
            rows = (data || []) as School[];
          }
        }

        if (!active) return;
        setSchools(rows);

        if (rows.length > 0) {
          const firstSchoolId = rows[0].id;
          setSchoolId(firstSchoolId);

          const result = await supabase
            .from('teachers')
            .select('*')
            .eq('school_id', firstSchoolId)
            .order('created_at', { ascending: false });

          if (result.error) throw result.error;

          if (active) {
            setTeachers((result.data || []) as Teacher[]);
          }
        }
      } catch (e) {
        if (active) {
          setError(
            getErrorMessage(e, 'Imeshindikana kupakia walimu.')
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
  }, [isSuperAdmin]);

  async function changeSchool(id: string) {
    setSchoolId(id);
    setEditingId(null);
    setForm({ ...emptyForm, employee_no: generateEmployeeNo() });
    setSearch('');
    setError('');
    setMessage('');

    try {
      setLoading(true);
      await loadTeachers(id);
    } catch (e) {
      setError(
        getErrorMessage(e, 'Imeshindikana kupakia walimu.')
      );
    } finally {
      setLoading(false);
    }
  }

  function startEdit(t: Teacher) {
    setEditingId(t.id);
    setShowForm(true);

    setForm({
      employee_no: t.employee_no || '',
      first_name: t.first_name || '',
      middle_name: t.middle_name || '',
      last_name: t.last_name || '',
      phone: t.phone || '',
      email: t.email || '',
      address: t.address || '',
      photo_url: t.photo_url || '',
      employment_date: t.employment_date || '',
      status: t.status || 'Active'
    });

    setError('');
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ ...emptyForm, employee_no: generateEmployeeNo() });
    setError('');
    setMessage('');
  }

  async function saveTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId) {
      setError('Sajili shule kwanza au chagua shule.');
      return;
    }

    if (
      !form.employee_no.trim() ||
      !form.first_name.trim() ||
      !form.last_name.trim()
    ) {
      setError(
        'Jina la kwanza na jina la mwisho vinahitajika.'
      );
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    const payload = {
      school_id: schoolId,
      employee_no: form.employee_no.trim(),
      first_name: form.first_name.trim(),
      middle_name: form.middle_name.trim() || null,
      last_name: form.last_name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      photo_url: form.photo_url.trim() || null,
      employment_date: form.employment_date || null,
      status: form.status
    };

    try {
      let photoUrl = form.photo_url.trim() || null;
      if (photoFile) {
        const extension = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const safeExtension = /^[a-z0-9]+$/.test(extension) ? extension : 'jpg';
        const filePath = `${schoolId}/${form.employee_no}-${Date.now()}.${safeExtension}`;
        const { error: uploadError } = await supabase!.storage.from('teacher-photos').upload(filePath, photoFile, { upsert: true, contentType: photoFile.type || 'image/jpeg' });
        if (uploadError) throw uploadError;
        const { data: publicUrl } = supabase!.storage.from('teacher-photos').getPublicUrl(filePath);
        photoUrl = publicUrl.publicUrl;
      }
      const savedPayload = { ...payload, photo_url: photoUrl };
      const result = editingId
        ? await supabase
            .from('teachers')
            .update(savedPayload)
            .eq('id', editingId)
            .eq('school_id', schoolId)
        : await supabase
            .from('teachers')
            .insert(savedPayload);

      if (result.error) throw result.error;

      setMessage(
        editingId
          ? 'Taarifa za mwalimu zimehaririwa kikamilifu.'
          : 'Mwalimu amesajiliwa kikamilifu.'
      );

      setEditingId(null);
      setShowForm(false);
      setForm({ ...emptyForm, employee_no: generateEmployeeNo() });
      setPhotoFile(null);
      setPhotoPreview('');

      await loadTeachers(schoolId);
    } catch (e) {
      const err = e as { code?: string };

      setError(
        err.code === '23505'
          ? 'Namba hii ya ajira tayari imetumika.'
          : getErrorMessage(e, 'Imeshindikana kuhifadhi taarifa.')
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteTeacher(t: Teacher) {
    const name = [
      t.first_name,
      t.middle_name,
      t.last_name
    ].filter(Boolean).join(' ');

    const confirmed = window.confirm(
      `Una uhakika unataka kumfuta ${name} (${t.employee_no})? Kitendo hiki hakiwezi kurejeshwa.`
    );

    if (!confirmed) return;

    setDeletingId(t.id);
    setError('');
    setMessage('');

    try {
      const { error } = await supabase
        .from('teachers')
        .delete()
        .eq('id', t.id)
        .eq('school_id', schoolId);

      if (error) throw error;

      setTeachers(current =>
        current.filter(item => item.id !== t.id)
      );

      if (editingId === t.id) {
        setEditingId(null);
        setForm(emptyForm);
      }

      setMessage(`${name} amefutwa kikamilifu.`);
    } catch (e) {
      setError(
        getErrorMessage(e, 'Imeshindikana kufuta mwalimu.')
      );
    } finally {
      setDeletingId(null);
    }
  }

  const visibleTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return teachers.filter(t => {
      const matchesSearch =
        !q ||
        [
          t.employee_no,
          t.first_name,
          t.middle_name,
          t.last_name,
          t.phone,
          t.email
        ].some(value =>
          (value || '').toLowerCase().includes(q)
        );

      const matchesStatus =
        statusFilter === 'All' ||
        (t.status || 'Active') === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [teachers, search, statusFilter]);

  function exportTeachersExcel() {
    const headers = ['Namba ya ajira', 'Jina kamili', 'Simu', 'Barua pepe', 'Tarehe ya kuajiriwa', 'Hali'];
    const rows = visibleTeachers.map(t => [
      t.employee_no || '',
      [t.first_name, t.middle_name, t.last_name].filter(Boolean).join(' '),
      t.phone || '',
      t.email || '',
      t.employment_date || '',
      t.status || ''
    ]);
    const escape = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const table = `<table><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const content = `<html><head><meta charset="UTF-8"></head><body><h2>Orodha ya Walimu</h2>${table}</body></html>`;
    const blob = new Blob(['\\ufeff', content], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'orodha-ya-walimu.xls';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  }

  function downloadTeachersPdf() {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setError('Ruhusu popup kwenye kivinjari ili kufungua ukurasa wa PDF.');
      return;
    }
    const headers = ['Namba ya ajira', 'Jina kamili', 'Simu', 'Barua pepe', 'Tarehe ya kuajiriwa', 'Hali'];
    const rows = visibleTeachers.map(t => [
      t.employee_no || '—',
      [t.first_name, t.middle_name, t.last_name].filter(Boolean).join(' '),
      t.phone || '—',
      t.email || '—',
      t.employment_date || '—',
      t.status || '—'
    ]);
    const escape = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    printWindow.document.write(`<!doctype html><html><head><meta charset="UTF-8"><title>Orodha ya Walimu</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 6px}p{color:#64748b;margin:0 0 18px}
      table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eef3f8}
      @media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}
    </style></head><body><h2>Orodha ya Walimu</h2><p>Jumla: ${rows.length}</p><table><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=()=>{window.print()}</script></body></html>`);
    printWindow.document.close();
    setShowExportMenu(false);
  }

  async function refresh() {
    try {
      setError('');
      await loadTeachers(schoolId);
    } catch (e) {
      setError(
        getErrorMessage(e, 'Imeshindikana kuonyesha walimu.')
      );
    }
  }

  return (
    <div style={{ display: 'grid', gap: 22, color: '#243447' }}>
      {isSuperAdmin && (
        <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 16 }}>
          <label style={labelStyle}>
            Chagua shule
            <select
              style={inputStyle}
              value={schoolId}
              disabled={loading && schools.length === 0}
              onChange={e => changeSchool(e.target.value)}
            >
              <option value="">Chagua shule</option>
              {schools.map(s => (
                <option key={s.id} value={s.id}>
                  {s.school_name}{s.school_code ? ` (${s.school_code})` : ''}
                </option>
              ))}
            </select>
          </label>
          {schools.find(s => s.id === schoolId) && (
            <p style={{ margin: '8px 0 0', color: '#64748b', fontSize: 12 }}>
              Unaangalia walimu wa: <strong>{schools.find(s => s.id === schoolId)?.school_name}</strong>
            </p>
          )}
        </section>
      )}

      {(view === 'all' || view === 'register' || view === 'import') && <section style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 18,
        padding: 20
      }}>
        <h2 style={{ marginTop: 0 }}>
          {editingId
            ? 'Hariri Taarifa za Mwalimu'
            : 'Usajili wa Walimu'}
        </h2>

        <p style={{ color: '#64748b' }}>
          Sajili walimu na uhifadhi taarifa kwenye Supabase.
        </p>

        {error && (
          <div role="alert" style={{
            background: '#fff1f0',
            color: '#b42318',
            padding: 12,
            borderRadius: 9,
            marginBottom: 14,
            overflowWrap: 'anywhere'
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

        {!schools.length && !loading ? (
          <p>Hakuna shule iliyosajiliwa. Sajili shule kwanza.</p>
        ) : (
          <>
            {!isSuperAdmin && <label style={{ ...labelStyle, marginBottom: 16 }}>
              Chagua shule
              <select style={inputStyle} value={schoolId} disabled={!!editingId} onChange={e => changeSchool(e.target.value)}>
                {schools.map(s => <option key={s.id} value={s.id}>{s.school_name}{s.school_code ? ` (${s.school_code})` : ''}</option>)}
              </select>
            </label>}

            {!editingId && schoolId && (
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
                  Import Walimu (Excel / CSV / Copy-Paste)
                </button>
              </div>
            )}

            {showBulkImport && !editingId && schoolId && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Import walimu"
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
                    <h3 style={{ margin: 0 }}>Import Walimu</h3>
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
                    kind="teachers"
                    schoolId={schoolId}
                    onComplete={async () => {
                      await loadTeachers(schoolId);
                      setShowBulkImport(false);
                    }}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '8px 0 16px', padding: 14, borderRadius: 12, background: '#f1f5f9' }}>
              <div>
                <strong style={{ color: '#173b5e' }}>{showForm ? (editingId ? 'Unahariri taarifa' : 'Fomu ya usajili') : 'Usajili wa Walimu'}</strong>
                <div style={{ color: '#64748b', fontSize: 13, marginTop: 3 }}>{showForm ? 'Jaza taarifa kisha hifadhi.' : 'Fungua fomu pale unapohitaji kusajili mwalimu mpya.'}</div>
              </div>
              <button type="button" onClick={() => { if (showForm && editingId) cancelEdit(); setShowForm(value => !value); setError(''); setMessage(''); }} style={{ ...buttonStyle, minHeight: 44 }}>
                {showForm ? 'Funga fomu' : '+ Sajili Mwalimu'}
              </button>
            </div>

            {showForm && (
            <form
              onSubmit={saveTeacher}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))',
                gap: 14
              }}
            >
              <label style={labelStyle}>
                Namba ya ajira *
                <input
                  style={{ ...inputStyle, background: '#f1f5f9', fontWeight: 700 }}
                  required
                  readOnly
                  value={form.employee_no}
                  aria-readonly="true"
                />
                {!editingId && (
                  <small style={{ color: '#64748b', fontWeight: 400 }}>
                    Namba inatengenezwa na mfumo moja kwa moja.
                  </small>
                )}
              </label>

              <label style={labelStyle}>
                Jina la kwanza *
                <input
                  style={inputStyle}
                  required
                  value={form.first_name}
                  onChange={e =>
                    setForm({ ...form, first_name: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Jina la kati
                <input
                  style={inputStyle}
                  value={form.middle_name}
                  onChange={e =>
                    setForm({ ...form, middle_name: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Jina la mwisho *
                <input
                  style={inputStyle}
                  required
                  value={form.last_name}
                  onChange={e =>
                    setForm({ ...form, last_name: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Namba ya simu
                <input
                  style={inputStyle}
                  value={form.phone}
                  onChange={e =>
                    setForm({ ...form, phone: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Barua pepe
                <input
                  style={inputStyle}
                  type="email"
                  value={form.email}
                  onChange={e =>
                    setForm({ ...form, email: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Anwani
                <input
                  style={inputStyle}
                  value={form.address}
                  onChange={e =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </label>

              <div style={{ display: 'grid', gap: 9 }}>
                <label style={labelStyle}>Picha ya mwalimu
                  <input ref={photoInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => {
                    const file = e.target.files?.[0] || null;
                    if (!file) return;
                    if (!file.type.startsWith('image/')) { setError('Chagua faili la picha pekee.'); e.target.value = ''; return; }
                    if (file.size > 5 * 1024 * 1024) { setError('Picha isiwe kubwa kuliko MB 5.'); e.target.value = ''; return; }
                    setPhotoFile(file);
                    setPhotoPreview(URL.createObjectURL(file));
                    setForm(current => ({ ...current, photo_url: '' }));
                    setError('');
                  }} />
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  {(photoPreview || form.photo_url) && <img src={photoPreview || form.photo_url} alt="Picha ya mwalimu" style={{ width: 76, height: 76, objectFit: 'cover', borderRadius: 12, border: '1px solid #cbd5e1' }} />}
                  <button type="button" onClick={() => photoInputRef.current?.click()} style={{ ...buttonStyle, minHeight: 44 }}>📷 {photoFile || form.photo_url ? 'Badili picha' : 'Pakia picha kutoka kifaa'}</button>
                  {(photoFile || form.photo_url) && <button type="button" onClick={() => { setPhotoFile(null); setPhotoPreview(''); setForm(current => ({ ...current, photo_url: '' })); if (photoInputRef.current) photoInputRef.current.value = ''; }} style={{ ...buttonStyle, background: '#eef2f6', color: '#334155' }}>Ondoa picha</button>}
                </div>
                <small style={{ color: '#64748b' }}>Chagua picha kutoka kwenye simu, kompyuta au piga picha kwa kamera. Ukubwa wa juu MB 5.</small>
                <label style={labelStyle}>Au weka kiungo cha picha (URL)
                  <input
                    style={inputStyle}
                    type="url"
                    value={form.photo_url}
                    onChange={e => {
                      setPhotoFile(null);
                      setPhotoPreview('');
                      if (photoInputRef.current) photoInputRef.current.value = '';
                      setForm(current => ({ ...current, photo_url: e.target.value }));
                    }}
                    placeholder="https://mfano.com/picha.jpg"
                  />
                </label>
                <small style={{ color: '#64748b' }}>Tumia njia moja tu: pakia picha au weka URL ya picha iliyo mtandaoni.</small>
              </div>

              <label style={labelStyle}>
                Tarehe ya kuajiriwa
                <input
                  style={inputStyle}
                  type="date"
                  value={form.employment_date}
                  onChange={e =>
                    setForm({ ...form, employment_date: e.target.value })
                  }
                />
              </label>

              <label style={labelStyle}>
                Hali ya mwalimu
                <select
                  style={inputStyle}
                  value={form.status}
                  onChange={e =>
                    setForm({ ...form, status: e.target.value })
                  }
                >
                  <option value="Active">Anaendelea</option>
                  <option value="Inactive">Hafanyi kazi kwa sasa</option>
                  <option value="Transferred">Amehamia</option>
                  <option value="Retired">Amestaafu</option>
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
                      : 'Sajili Mwalimu'}
                </button>

                {editingId && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    style={{
                      ...buttonStyle,
                      background: '#64748b'
                    }}
                  >
                    Ghairi
                  </button>
                )}
              </div>
            </form>
            )}
          </>
        )}
      </section>}

      {(view === 'all' || view === 'list') && <section style={{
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
          <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
            <h2 style={{margin:0}}>Walimu ({visibleTeachers.length})</h2>
            <div style={{position:'relative'}}>
              <button
                type="button"
                aria-label="Chapisha au pakua orodha ya walimu"
                title="Chapisha au pakua"
                onClick={() => setShowExportMenu(value => !value)}
                style={{...buttonStyle,display:'inline-flex',alignItems:'center',gap:8,background:'#eaf1f7',color:'#173b5e'}}
              >
                <Printer size={19}/> <ChevronDown size={16}/>
              </button>
              {showExportMenu && (
                <div style={{position:'absolute',top:'calc(100% + 8px)',left:0,zIndex:20,minWidth:210,background:'#fff',border:'1px solid #dbe3ec',borderRadius:12,boxShadow:'0 12px 28px rgba(15,23,42,.16)',padding:7}}>
                  <button type="button" onClick={downloadTeachersPdf} style={{width:'100%',border:0,background:'transparent',padding:'12px 10px',display:'flex',alignItems:'center',gap:10,textAlign:'left',color:'#173b5e',cursor:'pointer',borderRadius:8}}>
                    <FileDown size={18}/> Pakua PDF / Chapisha
                  </button>
                  <button type="button" onClick={exportTeachersExcel} style={{width:'100%',border:0,background:'transparent',padding:'12px 10px',display:'flex',alignItems:'center',gap:10,textAlign:'left',color:'#173b5e',cursor:'pointer',borderRadius:8}}>
                    <FileSpreadsheet size={18}/> Export to Excel
                  </button>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            style={{
              ...buttonStyle,
              background: '#eaf1f7',
              color: '#173b5e'
            }}
            onClick={refresh}
          >
            Onyesha upya
          </button>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))',
          gap: 10,
          margin: '12px 0 18px'
        }}>
          <input
            style={inputStyle}
            placeholder="Tafuta jina, namba ya ajira, simu..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            style={inputStyle}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">Hali zote</option>
            <option value="Active">Anaendelea</option>
            <option value="Inactive">Hafanyi kazi kwa sasa</option>
            <option value="Transferred">Amehamia</option>
            <option value="Retired">Amestaafu</option>
          </select>
        </div>

        {loading ? (
          <p>Inapakia...</p>
        ) : !visibleTeachers.length ? (
          <p>
            {teachers.length
              ? 'Hakuna mwalimu anayelingana na utafutaji wako.'
              : 'Hakuna walimu waliosajiliwa katika shule hii.'}
          </p>
        ) : (
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            minWidth: 760
          }}>
            <thead>
              <tr>
                {[
                  'Namba ya ajira',
                  'Jina kamili',
                  'Simu',
                  'Barua pepe',
                  'Tarehe ya kuajiriwa',
                  'Hali',
                  'Vitendo'
                ].map(x => (
                  <th
                    key={x}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderBottom: '1px solid #e2e8f0'
                    }}
                  >
                    {x}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {visibleTeachers.map(t => (
                <tr key={t.id}>
                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {t.employee_no}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {[t.first_name, t.middle_name, t.last_name]
                      .filter(Boolean).join(' ')}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {t.phone || '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {t.email || '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {t.employment_date || '—'}
                  </td>

                  <td style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>
                    {t.status || '—'}
                  </td>

                  <td style={{
                    padding: 10,
                    borderBottom: '1px solid #e2e8f0',
                    whiteSpace: 'nowrap'
                  }}>
                    <button
                      type="button"
                      onClick={() => startEdit(t)}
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
                      onClick={() => deleteTeacher(t)}
                      disabled={deletingId === t.id}
                      style={{
                        ...buttonStyle,
                        padding: '8px 12px',
                        background: '#b42318'
                      }}
                    >
                      {deletingId === t.id ? 'Inafuta...' : 'Delete'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>}
    </div>
  );
}
