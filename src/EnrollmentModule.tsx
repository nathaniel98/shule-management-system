
import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

type School = { id: string; school_name: string };
type SchoolClass = {
  id: string;
  school_id: string;
  class_name: string;
  education_level: string;
};
type Stream = { id: string; class_id: string; stream_name: string };
type AcademicYear = {
  id: string;
  school_id: string;
  year_name: string;
  is_current: boolean;
};
type Student = {
  id: string;
  school_id: string;
  admission_no: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  status: string | null;
};
type Enrollment = {
  id: string;
  student_id: string;
  class_id: string;
  stream_id: string | null;
  academic_year_id: string;
  accommodation_type: string;
  enrollment_date: string | null;
  status: string | null;
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: 12,
  border: '1px solid #cbd5e1',
  borderRadius: 9,
  fontSize: 15,
  background: '#fff',
  boxSizing: 'border-box',
};

const buttonStyle: React.CSSProperties = {
  padding: '11px 16px',
  border: 0,
  borderRadius: 8,
  background: '#173b5e',
  color: '#fff',
  fontWeight: 700,
  cursor: 'pointer',
};

const cardStyle: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 15,
  padding: 20,
};

export default function EnrollmentModule({ view = 'all' }: { view?: 'all' | 'register' | 'transfer' | 'list' }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [streams, setStreams] = useState<Stream[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [streamId, setStreamId] = useState('');
  const [accommodationType, setAccommodationType] = useState('Day');

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>([]);
  const [transferClassId, setTransferClassId] = useState('');
  const [transferStreamId, setTransferStreamId] = useState('');

  const [editing, setEditing] = useState<Enrollment | null>(null);
  const [editClassId, setEditClassId] = useState('');
  const [editStreamId, setEditStreamId] = useState('');
  const [editAccommodation, setEditAccommodation] = useState('Day');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const currentYear =
    years.find(y => y.school_id === schoolId && y.is_current) ||
    years.find(y => y.school_id === schoolId);

  const availableClasses = useMemo(
    () => classes.filter(c => c.school_id === schoolId),
    [classes, schoolId]
  );

  const availableStreams = useMemo(
    () => streams.filter(s => s.class_id === classId),
    [streams, classId]
  );

  const editStreams = useMemo(
    () => streams.filter(s => s.class_id === editClassId),
    [streams, editClassId]
  );

  const transferStreams = useMemo(
    () => streams.filter(s => s.class_id === transferClassId),
    [streams, transferClassId]
  );

  // Mwanafunzi mwenye usajili hai katika mwaka huu asionekane tena
  // kwenye orodha ya kuongeza, hata kama usajili wake ni wa darasa jingine.
  const enrolledIds = useMemo(
    () => new Set(
      enrollments
        .filter(e => !e.status || e.status === 'Active')
        .map(e => e.student_id)
    ),
    [enrollments]
  );

  const classEnrollments = useMemo(
    () => enrollments.filter(e =>
      e.class_id === classId && (!e.status || e.status === 'Active')
    ),
    [enrollments, classId]
  );

  const availableStudents = useMemo(
    () => students.filter(s => !enrolledIds.has(s.id)),
    [students, enrolledIds]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();

    return availableStudents.filter(s =>
      [
        s.first_name,
        s.middle_name,
        s.last_name,
        s.admission_no,
      ].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [availableStudents, search]);

  const enrolledStudents = useMemo(
    () => students.filter(s =>
      classEnrollments.some(e => e.student_id === s.id)
    ),
    [students, classEnrollments]
  );

  // Search also filters students already in the selected class roster.
  const filteredEnrolledStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrolledStudents;

    return enrolledStudents.filter(s =>
      [s.first_name, s.middle_name, s.last_name, s.admission_no]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [enrolledStudents, search]);

  async function loadInitial() {
    setLoading(true);
    setError('');

    try {
      // School staff (including Academic) must use their assigned school.
      // Only the platform owner may browse the full schools list.
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Tafadhali ingia tena kwenye mfumo.');

      let schoolRows: School[] = [];
      if ((user.email || '').toLowerCase() === 'goodlucknoel19@gmail.com') {
        const { data, error } = await supabase
          .from('schools')
          .select('id,school_name')
          .order('school_name');
        if (error) throw error;
        schoolRows = (data || []) as School[];
      } else {
        const { data, error } = await supabase.rpc('get_my_school_for_staff');
        if (error) throw error;
        const assigned = Array.isArray(data) ? data[0] : data;
        if (assigned?.id) {
          schoolRows = [{
            id: assigned.id,
            school_name: assigned.school_name,
          }];
        }
      }

      const [classResult, streamResult, yearResult] = await Promise.all([
        supabase.from('classes')
          .select('id,school_id,class_name,education_level')
          .order('sort_order'),

        supabase.from('streams')
          .select('id,class_id,stream_name')
          .order('stream_name'),

        supabase.from('academic_years')
          .select('id,school_id,year_name,is_current')
          .order('year_name', { ascending: false }),
      ]);

      if (classResult.error) throw classResult.error;
      if (streamResult.error) throw streamResult.error;
      if (yearResult.error) throw yearResult.error;

      setSchools(schoolRows);
      setClasses((classResult.data || []) as SchoolClass[]);
      setStreams((streamResult.data || []) as Stream[]);
      setYears((yearResult.data || []) as AcademicYear[]);

      if (schoolRows.length) setSchoolId(schoolRows[0].id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitial();
  }, []);

  async function loadClassData(
    selectedSchoolId = schoolId,
    selectedClassId = classId
  ) {
    if (!selectedSchoolId || !selectedClassId) {
      setStudents([]);
      setEnrollments([]);
      return;
    }

    const selectedYear =
      years.find(y =>
        y.school_id === selectedSchoolId && y.is_current
      ) ||
      years.find(y => y.school_id === selectedSchoolId);

    if (!selectedYear) {
      setError('Shule hii haina mwaka wa masomo uliosajiliwa.');
      return;
    }

    setLoading(true);
    setError('');
    setSelectedIds([]);

    try {
      // Supabase/PostgREST returns at most 1,000 rows by default.
      // Fetch in pages so large schools are not incorrectly shown as having
      // unassigned students simply because later rows were omitted.
      const pageSize = 500;
      const studentRows: Student[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase.from('students')
          .select(
            'id,school_id,admission_no,first_name,middle_name,last_name,status'
          )
          .eq('school_id', selectedSchoolId)
          .order('first_name')
          .order('id')
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = (data || []) as Student[];
        studentRows.push(...page);
        if (page.length < pageSize) break;
      }
      setStudents(studentRows);

      // Load every enrollment for the selected year, also with pagination.
      const enrollmentRows: Enrollment[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase.from('student_enrollments')
          .select(
            'id,student_id,class_id,stream_id,academic_year_id,accommodation_type,enrollment_date,status'
          )
          .eq('academic_year_id', selectedYear.id)
          .order('id')
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = (data || []) as Enrollment[];
        enrollmentRows.push(...page);
        if (page.length < pageSize) break;
      }
      setEnrollments(enrollmentRows);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function changeSchool(id: string) {
    setSchoolId(id);
    setClassId('');
    setStreamId('');
    setStudents([]);
    setEnrollments([]);
    setSelectedIds([]);
    setSelectedEnrollmentIds([]);
    setEditing(null);
    setError('');
    setMessage('');
  }

  function changeClass(id: string) {
    setClassId(id);
    setStreamId('');
    setSelectedIds([]);
    setSelectedEnrollmentIds([]);
    setEditing(null);
    setMessage('');
    void loadClassData(schoolId, id);
  }

  function toggleStudent(id: string, checked: boolean) {
    setSelectedIds(previous =>
      checked
        ? [...new Set([...previous, id])]
        : previous.filter(x => x !== id)
    );
  }

  function selectAllVisible(checked: boolean) {
    const visible = filteredStudents.map(s => s.id);

    setSelectedIds(previous =>
      checked
        ? [...new Set([...previous, ...visible])]
        : previous.filter(id => !visible.includes(id))
    );
  }

  async function enrollStudents() {
    if (!schoolId || !classId || !currentYear) {
      setError('Chagua shule, darasa na mwaka wa masomo.');
      return;
    }

    if (!selectedIds.length) {
      setError('Chagua angalau mwanafunzi mmoja.');
      return;
    }

    if (!['Day', 'Boarding'].includes(accommodationType)) {
      setError('Chagua aina sahihi ya malazi.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const selectedClass = classes.find(c => c.id === classId);

      if (!selectedClass || selectedClass.school_id !== schoolId) {
        throw new Error('Darasa ulilochagua si la shule hii.');
      }

      // Gawa IDs katika mafungu madogo. Orodha ndefu ya UUID 198+
      // kwenye .in() inaweza kuzidi kikomo cha URL cha PostgREST na
      // kurudisha Bad Request wakati wa usajili wa darasa zima.
      const chunks: string[][] = [];
      for (let index = 0; index < selectedIds.length; index += 40) {
        chunks.push(selectedIds.slice(index, index + 40));
      }

      const selectedStudents: { id: string; school_id: string }[] = [];
      const existingEnrollmentIds: string[] = [];
      const studentsWithEnrollment = new Set<string>();

      for (const chunk of chunks) {
        const { data: studentRows, error: studentError } =
          await supabase.from('students')
            .select('id,school_id')
            .in('id', chunk);
        if (studentError) throw studentError;
        selectedStudents.push(...(studentRows || []));

        // Unique constraint is one enrollment per student per academic year.
        // Find any existing year record, not just records in the destination class.
        const { data: existingRows, error: checkError } =
          await supabase.from('student_enrollments')
            .select('id,student_id')
            .eq('academic_year_id', currentYear.id)
            .in('student_id', chunk);
        if (checkError) throw checkError;
        (existingRows || []).forEach(row => {
          existingEnrollmentIds.push(row.id);
          studentsWithEnrollment.add(row.student_id);
        });
      }

      if (
        selectedStudents.length !== selectedIds.length ||
        selectedStudents.some(s => s.school_id !== schoolId)
      ) {
        throw new Error(
          'Mwanafunzi na darasa lazima viwe vya shule moja.'
        );
      }

      const newIds = selectedIds.filter(id => !studentsWithEnrollment.has(id));
      const existingPayload = {
        class_id: classId,
        stream_id: streamId || null,
        accommodation_type: accommodationType,
        status: 'Active',
      };

      // Update existing year records (move student to the chosen class/stream)
      // rather than inserting a second row that violates the unique constraint.
      for (let index = 0; index < existingEnrollmentIds.length; index += 40) {
        const { error: updateError } = await supabase
          .from('student_enrollments')
          .update(existingPayload)
          .in('id', existingEnrollmentIds.slice(index, index + 40));
        if (updateError) throw updateError;
      }

      const payload = newIds.map(studentId => ({
        student_id: studentId,
        class_id: classId,
        stream_id: streamId || null,
        academic_year_id: currentYear.id,
        accommodation_type: accommodationType,
        enrollment_date: new Date().toISOString().slice(0, 10),
        status: 'Active',
      }));

      // Insert only students with no enrollment in this academic year.
      for (let index = 0; index < payload.length; index += 40) {
        const { error: insertError } = await supabase
          .from('student_enrollments')
          .insert(payload.slice(index, index + 40));
        if (insertError) throw insertError;
      }

      setMessage(
        `${selectedIds.length} mwanafunzi wamepangiwa darasa na mkondo.`
      );
      setSelectedIds([]);
      await loadClassData();
    } catch (e) {
      setError(`Imeshindikana: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(enrollment: Enrollment) {
    setEditing(enrollment);
    setEditClassId(enrollment.class_id);
    setEditStreamId(enrollment.stream_id || '');
    setEditAccommodation(enrollment.accommodation_type || 'Day');
    setError('');
    setMessage('');
  }

  async function saveEdit() {
    if (!editing) return;

    if (!editClassId) {
      setError('Chagua darasa.');
      return;
    }

    if (!['Day', 'Boarding'].includes(editAccommodation)) {
      setError('Chagua aina sahihi ya malazi.');
      return;
    }

    const targetClass = classes.find(c => c.id === editClassId);

    if (!targetClass || targetClass.school_id !== schoolId) {
      setError('Darasa ulilochagua si la shule hii.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const { data: duplicate, error: duplicateError } =
        await supabase.from('student_enrollments')
          .select('id')
          .eq('student_id', editing.student_id)
          .eq('class_id', editClassId)
          .eq('academic_year_id', editing.academic_year_id)
          .neq('id', editing.id);

      if (duplicateError) throw duplicateError;

      if (duplicate && duplicate.length > 0) {
        throw new Error(
          'Mwanafunzi huyu tayari amesajiliwa kwenye darasa hilo kwa mwaka huu.'
        );
      }

      const { error: updateError } = await supabase
        .from('student_enrollments')
        .update({
          class_id: editClassId,
          stream_id: editStreamId || null,
          accommodation_type: editAccommodation,
        })
        .eq('id', editing.id);

      if (updateError) throw updateError;

      setEditing(null);
      setMessage('Taarifa za usajili zimehaririwa kikamilifu.');
      await loadClassData();
    } catch (e) {
      setError(`Imeshindikana kuhariri: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  function toggleEnrollmentSelection(id: string, checked: boolean) {
    setSelectedEnrollmentIds(previous =>
      checked
        ? [...new Set([...previous, id])]
        : previous.filter(value => value !== id)
    );
  }

  function selectAllVisibleEnrollments(checked: boolean) {
    const visibleIds = classEnrollments
      .filter(enrollment => filteredEnrolledStudents.some(student => student.id === enrollment.student_id))
      .map(enrollment => enrollment.id);
    setSelectedEnrollmentIds(previous =>
      checked
        ? [...new Set([...previous, ...visibleIds])]
        : previous.filter(id => !visibleIds.includes(id))
    );
  }

  async function transferSelectedStudents() {
    if (!selectedEnrollmentIds.length) {
      setError('Chagua wanafunzi unaotaka kuwahamisha.');
      return;
    }
    if (!transferClassId) {
      setError('Chagua darasa jipya.');
      return;
    }

    const targetClass = classes.find(item => item.id === transferClassId);
    if (!targetClass || targetClass.school_id !== schoolId) {
      setError('Darasa jipya ulilochagua si la shule hii.');
      return;
    }
    if (transferStreamId) {
      const targetStream = streams.find(item => item.id === transferStreamId);
      if (!targetStream || targetStream.class_id !== transferClassId) {
        setError('Mkondo uliochagua si wa darasa jipya.');
        return;
      }
    }

    const selectedEnrollments = classEnrollments.filter(item => selectedEnrollmentIds.includes(item.id));
    if (selectedEnrollments.length !== selectedEnrollmentIds.length) {
      setError('Baadhi ya usajili uliochagua haupatikani tena. Tafadhali pakia upya orodha.');
      return;
    }

    const selectedStudentIds = selectedEnrollments.map(item => item.student_id);
    const academicYearId = selectedEnrollments[0]?.academic_year_id;
    if (!academicYearId || selectedEnrollments.some(item => item.academic_year_id !== academicYearId)) {
      setError('Wanafunzi uliochagua hawapo kwenye mwaka mmoja wa masomo.');
      return;
    }

    if (!window.confirm(`Una uhakika unataka kuhamisha wanafunzi ${selectedEnrollments.length} kwenda ${targetClass.class_name}${transferStreams.find(item => item.id === transferStreamId) ? ' - ' + transferStreams.find(item => item.id === transferStreamId)?.stream_name : ''}?`)) return;

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data: duplicates, error: duplicateError } = await supabase
        .from('student_enrollments')
        .select('student_id')
        .in('student_id', selectedStudentIds)
        .eq('class_id', transferClassId)
        .eq('academic_year_id', academicYearId)
        .not('id', 'in', `(${selectedEnrollmentIds.join(',')})`);
      if (duplicateError) throw duplicateError;
      if (duplicates?.length) {
        const duplicateIds = new Set(duplicates.map(item => item.student_id));
        const duplicateNames = students
          .filter(student => duplicateIds.has(student.id))
          .map(studentName);
        throw new Error(`Wanafunzi hawa tayari wamesajiliwa kwenye darasa jipya: ${duplicateNames.join(', ')}`);
      }

      const { error: updateError } = await supabase
        .from('student_enrollments')
        .update({ class_id: transferClassId, stream_id: transferStreamId || null })
        .in('id', selectedEnrollmentIds);
      if (updateError) throw updateError;

      setSelectedEnrollmentIds([]);
      setTransferClassId('');
      setTransferStreamId('');
      setMessage(`Wanafunzi ${selectedEnrollmentIds.length} wamehamishwa kikamilifu kwenda ${targetClass.class_name}.`);
      await loadClassData();
    } catch (e) {
      setError(`Imeshindikana kuhamisha wanafunzi: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  async function removeEnrollment(enrollment: Enrollment) {
    const student = students.find(s => s.id === enrollment.student_id);
    const name = student
      ? `${student.first_name} ${student.last_name}`
      : 'mwanafunzi huyu';

    if (!window.confirm(
      `Una uhakika unataka kumwondoa ${name} kwenye darasa hili?`
    )) return;

    setError('');
    setMessage('');
    setSaving(true);

    try {
      const { data, error } = await supabase
        .from('student_enrollments')
        .delete()
        .eq('id', enrollment.id)
        .select('id')
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          'Hakuna rekodi iliyofutwa. Huenda akaunti haina ruhusa ya DELETE (RLS), au usajili huu haupo tena.'
        );
      }

      setMessage('Mwanafunzi ameondolewa darasani kikamilifu.');
      await loadClassData();
    } catch (e) {
      setError(`Imeshindikana kuondoa darasani: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  function studentName(s: Student) {
    return [
      s.first_name,
      s.middle_name,
      s.last_name,
    ].filter(Boolean).join(' ');
  }

  return (
    <div style={{
      display: 'grid',
      gap: 20,
      color: '#243447',
      width: '100%',
      minWidth: 0,
    }}>
      <section style={cardStyle}>
        <h2 style={{ marginTop: 0, color: '#173b5e' }}>
          {view === 'register' ? 'Sajili Wanafunzi Darasani' : view === 'transfer' ? 'Hamisha Darasa / Mkondo' : view === 'list' ? 'Orodha ya Usajili' : 'Usajili wa Wanafunzi Madarasani'}
        </h2>

        <p style={{ color: '#64748b' }}>
          {view === 'register'
            ? 'Chagua darasa na mkondo, kisha wapangie wanafunzi ambao bado hawajasajiliwa kwenye mwaka huu.'
            : view === 'transfer'
              ? 'Chagua darasa la sasa, kisha teua wanafunzi na darasa jipya la kuwahamishia.'
              : view === 'list'
                ? 'Tazama, tafuta na hariri wanafunzi waliosajiliwa kwenye darasa na mwaka wa masomo.'
                : 'Unganisha wanafunzi waliosajiliwa na madarasa yao. Huhitaji kusajili taarifa za mwanafunzi tena.'}
        </p>

        {error && (
          <div style={{
            background: '#fee2e2',
            color: '#991b1b',
            padding: 12,
            borderRadius: 8,
            marginBottom: 14,
            overflowWrap: 'anywhere',
          }}>
            {error}
          </div>
        )}

        {message && (
          <div style={{
            background: '#dcfce7',
            color: '#166534',
            padding: 12,
            borderRadius: 8,
            marginBottom: 14,
          }}>
            {message}
          </div>
        )}

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))',
          gap: 14,
        }}>
          <label>
            <strong>Shule</strong>
            <select
              style={inputStyle}
              value={schoolId}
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

          <label>
            <strong>Darasa</strong>
            <select
              style={inputStyle}
              value={classId}
              onChange={e => changeClass(e.target.value)}
              disabled={!schoolId}
            >
              <option value="">Chagua darasa</option>
              {availableClasses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.class_name} ({c.education_level})
                </option>
              ))}
            </select>
          </label>

          <label>
            <strong>Mkondo</strong>
            <select
              style={inputStyle}
              value={streamId}
              onChange={e => setStreamId(e.target.value)}
              disabled={!classId}
            >
              <option value="">Bila mkondo / wote</option>
              {availableStreams.map(s => (
                <option key={s.id} value={s.id}>
                  {s.stream_name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <strong>Aina ya Malazi</strong>
            <select
              style={inputStyle}
              value={accommodationType}
              onChange={e => setAccommodationType(e.target.value)}
            >
              <option value="Day">Kutwa (Day)</option>
              <option value="Boarding">Bweni (Boarding)</option>
            </select>
          </label>
        </div>

        {schoolId && (
          <p style={{ color: '#475569', marginBottom: 0 }}>
            Mwaka wa masomo:{' '}
            <strong>{currentYear?.year_name || 'Haujapatikana'}</strong>
          </p>
        )}
      </section>

      {classId && (
        <>
          {(view === 'all' || view === 'register') && <section style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>
              Ongeza Wanafunzi Darasani
            </h3>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))',
              gap: 12,
              marginBottom: 16,
            }}>
              <div>
                <strong>{students.length}</strong>
                <div style={{ color: '#64748b' }}>Wanafunzi wa shule</div>
              </div>
              <div>
                <strong>{enrolledStudents.length}</strong>
                <div style={{ color: '#64748b' }}>Waliopo darasa hili</div>
              </div>
              <div>
                <strong>{availableStudents.length}</strong>
                <div style={{ color: '#64748b' }}>Bado hawajapangiwa darasa mwaka huu</div>
              </div>
            </div>

            <input
              style={{ ...inputStyle, marginBottom: 14 }}
              placeholder="Tafuta kwa jina au namba ya usajili..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            {loading ? (
              <p>Inapakia wanafunzi...</p>
            ) : filteredStudents.length === 0 ? (
              <p style={{ color: '#64748b' }}>
                Hakuna wanafunzi wapya wa kuongezwa kwenye darasa hili.
              </p>
            ) : (
              <>
                <label style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  marginBottom: 12,
                  fontWeight: 700,
                }}>
                  <input
                    type="checkbox"
                    checked={
                      filteredStudents.length > 0 &&
                      filteredStudents.every(s => selectedIds.includes(s.id))
                    }
                    onChange={e => selectAllVisible(e.target.checked)}
                  />
                  Chagua wote wanaoonekana
                </label>

                <div style={{
                  display: 'grid',
                  gap: 9,
                  maxHeight: 430,
                  overflowY: 'auto',
                }}>
                  {filteredStudents.map(student => (
                    <label
                      key={student.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 12,
                        border: '1px solid #e2e8f0',
                        borderRadius: 9,
                        background: selectedIds.includes(student.id)
                          ? '#eff6ff'
                          : '#fff',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(student.id)}
                        onChange={e =>
                          toggleStudent(student.id, e.target.checked)
                        }
                      />
                      <span style={{ minWidth: 0 }}>
                        <strong>{studentName(student)}</strong>
                        <span style={{
                          display: 'block',
                          color: '#64748b',
                          fontSize: 13,
                        }}>
                          {student.admission_no}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  style={{ ...buttonStyle, marginTop: 17 }}
                  disabled={
                    saving || selectedIds.length === 0 || !currentYear
                  }
                  onClick={() => void enrollStudents()}
                >
                  {saving
                    ? 'Inasajili...'
                    : `Sajili Darasani (${selectedIds.length})`}
                </button>
              </>
            )}
          </section>}

          {(view === 'all' || view === 'transfer' || view === 'list') && <section style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>
              Wanafunzi Waliopo Darasani ({enrolledStudents.length})
            </h3>

            {enrolledStudents.length > 0 && (view === 'all' || view === 'transfer') && (
              <div style={{ display: 'grid', gap: 12, marginBottom: 16, padding: 14, border: '1px solid #dbeafe', borderRadius: 12, background: '#f8fbff' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={classEnrollments.filter(item => filteredEnrolledStudents.some(student => student.id === item.student_id)).length > 0 && classEnrollments.filter(item => filteredEnrolledStudents.some(student => student.id === item.student_id)).every(item => selectedEnrollmentIds.includes(item.id))}
                    onChange={event => selectAllVisibleEnrollments(event.target.checked)}
                  />
                  Chagua wanafunzi wa kuwahamisha ({selectedEnrollmentIds.length})
                </label>
                {selectedEnrollmentIds.length > 0 && (
                  <>
                    <strong>Hamisha wanafunzi waliochaguliwa</strong>
                    <label style={{ display: 'grid', gap: 6 }}>
                      Darasa jipya
                      <select style={inputStyle} value={transferClassId} onChange={event => { setTransferClassId(event.target.value); setTransferStreamId(''); }} disabled={saving}>
                        <option value="">Chagua darasa jipya</option>
                        {availableClasses.map(item => <option key={item.id} value={item.id}>{item.class_name}</option>)}
                      </select>
                    </label>
                    <label style={{ display: 'grid', gap: 6 }}>
                      Mkondo mpya
                      <select style={inputStyle} value={transferStreamId} onChange={event => setTransferStreamId(event.target.value)} disabled={saving || !transferClassId}>
                        <option value="">Bila mkondo</option>
                        {transferStreams.map(item => <option key={item.id} value={item.id}>{item.stream_name}</option>)}
                      </select>
                    </label>
                    <button type="button" style={buttonStyle} disabled={saving || !transferClassId} onClick={() => void transferSelectedStudents()}>
                      {saving ? 'Inahamisha...' : `Hamisha Wanafunzi (${selectedEnrollmentIds.length})`}
                    </button>
                  </>
                )}
              </div>
            )}

            {enrolledStudents.length === 0 ? (
              <p style={{ color: '#64748b' }}>
                Hakuna mwanafunzi aliyeunganishwa na darasa hili bado.
              </p>
            ) : filteredEnrolledStudents.length === 0 ? (
              <p style={{ color: '#64748b' }}>
                Hakuna mwanafunzi wa darasa hili anayelingana na utafutaji wako.
              </p>
            ) : (
              <div style={{
                display: 'grid',
                gap: 8,
                width: '100%',
                minWidth: 0,
              }}>
                {classEnrollments.filter(enrollment =>
                  filteredEnrolledStudents.some(student => student.id === enrollment.student_id)
                ).map(enrollment => {
                  const student = students.find(
                    s => s.id === enrollment.student_id
                  );

                  if (!student) return null;

                  return (
                    <div
                      key={enrollment.id}
                      className="class-roster-student-row"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'nowrap',
                        gap: 12,
                        width: '100%',
                        maxWidth: '100%',
                        minWidth: 0,
                        overflowX: 'auto',
                        overflowY: 'hidden',
                        WebkitOverflowScrolling: 'touch',
                        scrollbarWidth: 'none',
                        boxSizing: 'border-box',
                        border: '1px solid #e2e8f0',
                        borderRadius: 9,
                        padding: '10px 12px',
                      }}
                    >
                      {(view === 'all' || view === 'transfer') && <input
                        type="checkbox"
                        aria-label={`Chagua ${studentName(student)} kwa uhamisho`}
                        checked={selectedEnrollmentIds.includes(enrollment.id)}
                        onChange={event => toggleEnrollmentSelection(enrollment.id, event.target.checked)}
                        style={{ flex: '0 0 auto' }}
                      />}
                      <span style={{
                        whiteSpace: 'nowrap',
                        minWidth: 'max-content',
                        flex: '0 0 auto',
                        fontWeight: 400,
                        textDecoration: 'none',
                      }}>
                        {studentName(student)}
                      </span>

                      <span style={{
                        color: '#64748b',
                        fontSize: 13,
                        whiteSpace: 'nowrap',
                        flex: '0 0 auto',
                      }}>
                        {student.admission_no}
                      </span>

                      <span style={{
                        color: '#64748b',
                        fontSize: 13,
                        whiteSpace: 'nowrap',
                        flex: '0 0 auto',
                      }}>
                        {enrollment.accommodation_type === 'Boarding'
                          ? 'Bweni'
                          : 'Kutwa'}
                      </span>

                      {editing?.id === enrollment.id ? (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'nowrap',
                          gap: 8,
                          flex: '0 0 auto',
                          minWidth: 'max-content',
                        }}>
                          <select
                            aria-label="Darasa"
                            style={{ ...inputStyle, width: 150 }}
                            value={editClassId}
                            onChange={e => {
                              setEditClassId(e.target.value);
                              setEditStreamId('');
                            }}
                          >
                            {availableClasses.map(c => (
                              <option key={c.id} value={c.id}>
                                {c.class_name}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Mkondo"
                            style={{ ...inputStyle, width: 130 }}
                            value={editStreamId}
                            onChange={e => setEditStreamId(e.target.value)}
                          >
                            <option value="">Bila mkondo</option>
                            {editStreams.map(s => (
                              <option key={s.id} value={s.id}>
                                {s.stream_name}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Aina ya malazi"
                            style={{ ...inputStyle, width: 130 }}
                            value={editAccommodation}
                            onChange={e => setEditAccommodation(e.target.value)}
                          >
                            <option value="Day">Kutwa</option>
                            <option value="Boarding">Bweni</option>
                          </select>

                          <button
                            type="button"
                            style={{ ...buttonStyle, whiteSpace: 'nowrap' }}
                            disabled={saving}
                            onClick={() => void saveEdit()}
                          >
                            {saving ? 'Inahifadhi...' : 'Hifadhi'}
                          </button>

                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              background: '#64748b',
                              whiteSpace: 'nowrap',
                            }}
                            onClick={() => setEditing(null)}
                          >
                            Ghairi
                          </button>
                        </div>
                      ) : (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'nowrap',
                          gap: 7,
                          marginLeft: 'auto',
                          flex: '0 0 auto',
                        }}>
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              padding: '8px 12px',
                              whiteSpace: 'nowrap',
                            }}
                            onClick={() => startEdit(enrollment)}
                          >
                            Hariri
                          </button>

                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              padding: '8px 12px',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              whiteSpace: 'nowrap',
                            }}
                            disabled={saving}
                            onClick={() => void removeEnrollment(enrollment)}
                          >
                            Futa
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>}
        </>
      )}

      {!classId && (view === 'all' || view === 'register') && (
        <div style={{
          background: '#eff6ff',
          color: '#1e40af',
          padding: 15,
          borderRadius: 10,
        }}>
          Chagua shule na darasa ili kuanza kuunganisha wanafunzi.
        </div>
      )}
    </div>
  );
}
