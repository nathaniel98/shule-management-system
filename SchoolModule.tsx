import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';

type School = {
  id: string;
  school_name: string;
  school_code: string;
  school_type: string;
  education_system: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  logo_url?: string | null;
  created_at?: string;
};

type SchoolForm = {
  school_name: string;
  school_code: string;
  school_type: string;
  education_system: string;
  email: string;
  phone: string;
  address: string;
  admin_username: string;
  admin_email: string;
  admin_password: string;
};

const emptyForm: SchoolForm = {
  school_name: '',
  school_code: '',
  school_type: 'Private',
  education_system: 'Zanzibar',
  email: '',
  phone: '',
  address: '',
  admin_username: '',
  admin_email: '',
  admin_password: '',
};

const inputStyle = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  boxSizing: 'border-box' as const,
  padding: '12px 14px',
  border: '1px solid #cbd5e1',
  borderRadius: 10,
  fontSize: 16,
  lineHeight: 1.4,
  background: '#fff',
  color: '#172b3d',
};

const labelStyle = {
  display: 'grid',
  minWidth: 0,
  width: '100%',
  gap: 8,
  fontWeight: 600 as const,
  color: '#334155',
  fontSize: 14,
};

const cardStyle = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 16,
  padding: 'clamp(14px, 3vw, 20px)',
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  boxSizing: 'border-box' as const,
  overflow: 'hidden',
};

export function SchoolModule() {
  const [schools, setSchools] = useState<School[]>([]);
  const [form, setForm] = useState<SchoolForm>({ ...emptyForm });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);

  async function loadSchools() {
    if (!supabase) {
      setError('Supabase haijaunganishwa. Hakikisha VITE_SUPABASE_URL na VITE_SUPABASE_ANON_KEY zimewekwa kwenye Vercel.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const { data, error: loadError } = await supabase
      .from('schools')
      .select('*')
      .order('created_at', { ascending: false });

    if (loadError) {
      setError(
        loadError.code === '42501'
          ? 'Huna ruhusa ya kuona taarifa za shule. Kagua sera ya SELECT ya RLS.'
          : `Imeshindikana kupakia shule: ${loadError.message}`
      );
    } else {
      setSchools((data ?? []) as School[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadSchools();
  }, []);

  async function registerSchool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setError('Supabase haijaunganishwa.');
      return;
    }

    if (!form.school_name.trim()) {
      setError('Jina la shule linahitajika.');
      return;
    }

    if (!form.education_system) {
      setError('Chagua mfumo wa elimu wa shule.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    if (editingSchoolId) {
      const { error: updateError } = await supabase.from('schools').update({
        school_name: form.school_name.trim(),
        school_type: form.school_type,
        education_system: form.education_system,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
      }).eq('id', editingSchoolId);

      if (updateError) {
        setError(`Imeshindikana kuhariri shule: ${updateError.message}`);
      } else {
        setMessage('Taarifa za shule zimehaririwa kikamilifu.');
        setForm({ ...emptyForm });
        setEditingSchoolId(null);
        setShowForm(false);
        await loadSchools();
      }
      setSaving(false);
      return;
    }

    const { data: result, error: createError } = await supabase.functions.invoke('create-school-admin', {
      body: {
        school_name: form.school_name.trim(),
        school_type: form.school_type,
        education_system: form.education_system,
        school_email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        username: form.admin_username.trim().toLowerCase(),
        admin_email: form.admin_email.trim().toLowerCase(),
        password: form.admin_password
      }
    });

    if (createError || !result?.success) {
      let detail = result?.error || '';
      let stage = result?.stage || '';
      const responseContext = (createError as any)?.context;
      if ((!detail || !stage) && responseContext && typeof responseContext.clone === 'function') {
        try {
          const responseBody = await responseContext.clone().json();
          detail = responseBody?.error || detail;
          stage = responseBody?.stage || stage;
        } catch {
          // Keep the SDK error below when the response has no JSON body.
        }
      }
      const stageNames: Record<string, string> = {
        server_configuration: 'Mipangilio ya seva',
        authentication: 'Uthibitishaji wa akaunti',
        super_admin_check: 'Uhakiki wa Super Admin',
        request_body: 'Taarifa zilizotumwa',
        validation: 'Ukaguzi wa taarifa',
        username_check: 'Ukaguzi wa username',
        create_school: 'Kutengeneza shule kwenye database',
        create_auth_user: 'Kutengeneza akaunti ya Admin',
        create_school_member: 'Kuunganisha Admin na shule',
        create_admin_profile: 'Kutengeneza profile ya Admin',
      };
      const stageText = stageNames[stage] || stage;
      setError(
        detail
          ? `Usajili umeshindikana${stageText ? ` — ${stageText}` : ''}: ${detail}`
          : createError?.message || 'Usajili wa shule na akaunti umeshindikana. Tafadhali kagua Logs za Edge Function.'
      );
    } else {
      setMessage(`Shule imesajiliwa. Username ya msimamizi: ${result.username}. Barua pepe ya kuingia: ${result.admin_email}`);
      setForm({ ...emptyForm });
      setShowForm(false);
      await loadSchools();
    }

    setSaving(false);
  }

  function editSchool(school: School) {
    setEditingSchoolId(school.id);
    setForm({
      school_name: school.school_name || '',
      school_code: school.school_code || '',
      school_type: school.school_type || 'Private',
      education_system: school.education_system || 'Zanzibar',
      email: school.email || '',
      phone: school.phone || '',
      address: school.address || '',
      admin_username: '',
      admin_email: '',
      admin_password: '',
    });
    setShowForm(true);
    setError('');
    setMessage('Hariri taarifa za shule. Username na password za admin hazibadilishwi hapa.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }


  async function uploadSchoolLogo(file?: File) {
    if (!file || !editingSchoolId || !supabase) return;
    if (!file.type.startsWith('image/')) { setError('Chagua picha ya shule (JPG, PNG au WEBP).'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Picha ya shule isizidi MB 5.'); return; }
    setLogoUploading(true); setError(''); setMessage('');
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `${editingSchoolId}/logo-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('school-logos').upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('school-logos').getPublicUrl(path);
      const { error: updateError } = await supabase.from('schools').update({ logo_url: data.publicUrl }).eq('id', editingSchoolId);
      if (updateError) throw updateError;
      setMessage('Picha ya shule imehifadhiwa.'); await loadSchools();
    } catch (e) { setError(e instanceof Error ? e.message : 'Imeshindikana kuhifadhi picha ya shule.'); }
    finally { setLogoUploading(false); }
  }

  async function deleteSchool(school: School) {
    const confirmed = window.confirm(
      `Una uhakika unataka kufuta usajili wa shule "${school.school_name}" (${school.school_code})? Kitendo hiki hakiwezi kutenguliwa.`
    );

    if (!confirmed) return;

    if (!supabase) {
      setError('Supabase haijaunganishwa.');
      return;
    }

    setError('');
    setMessage('');

    const { data, error: deleteError } = await supabase
      .from('schools')
      .delete()
      .eq('id', school.id)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      setError(
        deleteError.code === '23503'
          ? 'Shule hii haiwezi kufutwa kwa sababu ina taarifa zinazohusiana nayo, kama wanafunzi au madarasa. Ondoa au hamisha taarifa hizo kwanza.'
          : `Imeshindikana kufuta shule: ${deleteError.message}`
      );
      return;
    }

    if (!data) {
      setError('Shule haikufutwa. Hakikisha una ruhusa ya kufuta shule kupitia sera za RLS.');
      return;
    }

    setMessage(`Usajili wa shule "${school.school_name}" umefutwa.`);
    await loadSchools();
  }

  return (
    <section
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 18,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        overflowX: 'hidden',
      }}
    >
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', color: '#173b5e', fontSize: 'clamp(22px, 5vw, 30px)' }}>Dashboard ya Shule</h2>
            <p style={{ margin: 0, color: '#64748b' }}>Jumla ya shule zilizosajiliwa na orodha ya majina.</p>
          </div>
          <strong style={{ fontSize: 34, color: '#173b5e' }}>{loading ? '...' : schools.length}</strong>
        </div>
        <button type="button" onClick={() => { setShowForm(value => !value); if (showForm) { setEditingSchoolId(null); setForm({ ...emptyForm }); } setError(''); setMessage(''); }}
          style={{ marginTop: 18, padding: '12px 18px', minHeight: 46, border: 0, borderRadius: 10, background: '#173b5e', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
          {showForm ? 'Funga fomu' : '+ Sajili shule mpya'}
        </button>
      </div>

      {showForm && <div style={cardStyle}>
        <h2 style={{ margin: '0 0 8px', color: '#173b5e', fontSize: 'clamp(22px, 5vw, 30px)' }}>
          {editingSchoolId ? 'Hariri Taarifa za Shule' : 'Usajili wa Shule'}
        </h2>

        <p style={{ margin: '0 0 20px', color: '#64748b', lineHeight: 1.6 }}>
          Sajili shule na angalia orodha ya shule zilizosajiliwa.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fff1f0',
              color: '#9f2929',
              padding: 13,
              borderRadius: 9,
              marginBottom: 15,
              overflowWrap: 'anywhere',
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            style={{
              background: '#ecfdf3',
              color: '#166534',
              padding: 13,
              borderRadius: 9,
              marginBottom: 15,
            }}
          >
            {message}
          </div>
        )}

        <form onSubmit={registerSchool} style={{ width: '100%', minWidth: 0 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              gap: 16,
              width: '100%',
              minWidth: 0,
            }}
          >
            <label style={labelStyle}>
              Jina la shule *
              <input
                style={inputStyle}
                required
                value={form.school_name}
                onChange={(event) => setForm({ ...form, school_name: event.target.value })}
                placeholder="Jina la shule"
                autoComplete="organization"
              />
            </label>

            <div
              style={{
                padding: 13,
                borderRadius: 10,
                background: '#f1f5f9',
                color: '#475569',
                fontSize: 13,
                lineHeight: 1.5,
              }}
            >
              <strong>Namba ya shule:</strong> {editingSchoolId ? 'Namba ya shule haiwezi kubadilishwa hapa.' : 'Itatengenezwa na mfumo moja kwa moja baada ya kusajili shule.'}
              <br />
              Mfano: {form.education_system === 'Tanzania Mainland' ? 'TZA' : 'ZNZ'}/SCH/{new Date().getFullYear()}/0001
            </div>

            <label style={labelStyle}>
              Aina ya shule *
              <select
                style={inputStyle}
                value={form.school_type}
                onChange={(event) => setForm({ ...form, school_type: event.target.value })}
              >
                <option value="Private">Private</option>
                <option value="Public">Public</option>
              </select>
            </label>

            <label style={labelStyle}>
              Mfumo wa elimu *
              <select
                style={inputStyle}
                required
                value={form.education_system}
                onChange={(event) => setForm({ ...form, education_system: event.target.value })}
              >
                <option value="Zanzibar">Zanzibar</option>
                <option value="Tanzania Mainland">Tanzania Bara</option>
              </select>
            </label>

            <label style={labelStyle}>
              Barua pepe
              <input
                style={inputStyle}
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="Barua pepe"
                autoComplete="email"
              />
            </label>

            {!editingSchoolId && <label style={labelStyle}>
              Username ya msimamizi wa shule *
              <input style={inputStyle} required minLength={3} maxLength={30} pattern="[a-zA-Z0-9._-]+"
                value={form.admin_username}
                onChange={(event) => setForm({ ...form, admin_username: event.target.value })}
                placeholder="mfano: brightfuture" autoComplete="username" />
            </label>}
            {!editingSchoolId && <label style={labelStyle}>
              Barua pepe ya msimamizi *
              <input style={inputStyle} required type="email" value={form.admin_email}
                onChange={(event) => setForm({ ...form, admin_email: event.target.value })}
                placeholder="admin@shule.co.tz" autoComplete="email" />
            </label>}
            {!editingSchoolId && <label style={labelStyle}>
              Nenosiri la mwanzo * (angalau herufi/namba 4)
              <input style={inputStyle} required type="password" minLength={4} value={form.admin_password}
                onChange={(event) => setForm({ ...form, admin_password: event.target.value })}
                placeholder="Tengeneza nenosiri salama" autoComplete="new-password" />
            </label>}
            <label style={labelStyle}>
              Namba ya simu
              <input
                style={inputStyle}
                type="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                placeholder="Namba ya simu"
                autoComplete="tel"
              />
            </label>

            <label style={labelStyle}>
              Anwani ya shule
              <input
                style={inputStyle}
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
                placeholder="Mkoa, wilaya au eneo la shule"
                autoComplete="street-address"
              />
            </label>
            {editingSchoolId && <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
              <label style={labelStyle}>Picha / Nembo ya shule
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={logoUploading} onChange={event => { void uploadSchoolLogo(event.target.files?.[0]); event.currentTarget.value = ''; }} style={inputStyle} />
              </label>
              {schools.find(s => s.id === editingSchoolId)?.logo_url && <img src={schools.find(s => s.id === editingSchoolId)?.logo_url || ''} alt="Nembo ya shule" style={{ width: 90, height: 90, objectFit: 'contain', borderRadius: 12, border: '1px solid #e2e8f0', padding: 6 }} />}
              <small style={{ color: '#64748b' }}>{logoUploading ? 'Inapakia picha...' : 'Picha ya shule itatumika kama nembo ya wasifu wake. JPG, PNG au WEBP hadi MB 5.'}</small>
            </div>}
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{
              marginTop: 18,
              width: '100%',
              maxWidth: 240,
              minHeight: 48,
              padding: '12px 20px',
              border: 0,
              borderRadius: 10,
              background: saving ? '#94a3b8' : '#173b5e',
              color: '#fff',
              fontWeight: 700,
              fontSize: 15,
              cursor: saving ? 'wait' : 'pointer',
            }}
          >
            {saving ? 'Inahifadhi...' : editingSchoolId ? 'Hifadhi Mabadiliko' : 'Sajili Shule'}
          </button>
        </form>
      </div>}

      <div style={cardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            minWidth: 0,
          }}
        >
          <h2 style={{ margin: 0, color: '#173b5e', fontSize: 'clamp(20px, 4.5vw, 28px)' }}>
            Shule zilizosajiliwa ({schools.length})
          </h2>

          <button
            type="button"
            onClick={() => void loadSchools()}
            disabled={loading}
            style={{
              padding: '10px 14px',
              minHeight: 42,
              border: '1px solid #cbd5e1',
              borderRadius: 9,
              background: '#fff',
              color: '#173b5e',
              fontWeight: 600,
              cursor: loading ? 'wait' : 'pointer',
            }}
          >
            {loading ? 'Inapakia...' : 'Onyesha upya'}
          </button>
        </div>

        {loading ? (
          <p style={{ color: '#64748b' }}>Inapakia taarifa...</p>
        ) : schools.length === 0 ? (
          <p style={{ color: '#64748b' }}>Bado hakuna shule zilizosajiliwa.</p>
        ) : (
          <div
            style={{
              overflowX: 'auto',
              overflowY: 'hidden',
              marginTop: 12,
              width: '100%',
              maxWidth: '100%',
              minWidth: 0,
              WebkitOverflowScrolling: 'touch',
            }}
          >
            <table
              style={{
                width: '100%',
                minWidth: 620,
                borderCollapse: 'collapse',
              }}
            >
              <thead>
                <tr>
                  {['Jina la shule', 'Namba ya shule', 'Aina', 'Mfumo wa elimu', 'Simu', 'Kitendo'].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        textAlign: 'left',
                        padding: '12px 10px',
                        borderBottom: '1px solid #e2e8f0',
                        color: '#475569',
                        fontSize: 13,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {schools.map((school) => (
                  <tr key={school.id}>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>{school.logo_url ? <img src={school.logo_url} alt="" style={{ width: 34, height: 34, objectFit: 'contain', borderRadius: 8 }} /> : null}{school.school_name}</div>
                    </td>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      {school.school_code}
                    </td>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      {school.school_type}
                    </td>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      {school.education_system}
                    </td>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      {school.phone || '—'}
                    </td>
                    <td style={{ padding: 11, borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => editSchool(school)}
                        style={{
                          padding: '8px 12px',
                          border: '1px solid #bfdbfe',
                          borderRadius: 8,
                          background: '#eff6ff',
                          color: '#1d4ed8',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Hariri
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSchool(school)}
                        style={{
                          padding: '8px 12px',
                          border: '1px solid #fecaca',
                          borderRadius: 8,
                          background: '#fff1f2',
                          color: '#b91c1c',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Futa
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
