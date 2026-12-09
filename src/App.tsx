import ClassesModule from './ClassesModule';
import FeesModule from './FeesModule';
import { useEffect, useState, type FormEvent } from 'react';
import { SchoolModule } from '../SchoolModule';
import StudentsModule from './StudentsModule';
import EnrollmentModule from './EnrollmentModule';
import TeachersModule from './TeachersModule';
import StreamsModule from './StreamsModule';
import SubjectsModule from './SubjectsModule';
import ExamsModule from './ExamsModule';
import ResultsModule from './ResultsModule';
import ReportsModule from './ReportsModule';
import SchoolSettingsModule from './SchoolSettingsModule';
import StaffUsersModule from './StaffUsersModule';
import ClassTeacherDashboard from './ClassTeacherDashboard';
import HeadTeacherDashboard from './HeadTeacherDashboard';
import DirectorDashboard from './DirectorDashboard';
import AcademicYearsModule from './AcademicYearsModule';
import AccountantStaffDirectory from './AccountantStaffDirectory';
import AccountantPayrollModule from './AccountantPayrollModule';
import StaffSalarySetupModule from './StaffSalarySetupModule';
import DashboardSchoolLetterhead from './DashboardSchoolLetterhead';
import AccountProfile from './AccountProfile';
import SuperAdminAccountsModule from './SuperAdminAccountsModule';
import AttendanceModule from './AttendanceModule';
import TimetableModule from './TimetableModule';

import {
  Activity,
  Eye,
  EyeOff,
  KeyRound,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  School,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X
} from 'lucide-react';

import { isSupabaseConfigured, supabase } from './supabase';

type Section =
  | 'dashboard'
  | 'schools'
  | 'students'
  | 'enrollment'
  | 'teachers'
  | 'classes'
  | 'streams'
  | 'subjects'
  | 'academic-years'
  | 'exams'
  | 'results'
  | 'reports'
  | 'fees'
  | 'staff-directory'
  | 'staff-payments'
  | 'salary-setup'
  | 'settings'
  | 'users'
  | 'account-management'
  | 'attendance'
  | 'timetable';

const formatTsh = (value: number) => new Intl.NumberFormat('sw-TZ', { style: 'currency', currency: 'TZS', maximumFractionDigits: 0 }).format(Number(value || 0));

const nav: { id: Section; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'schools', label: 'Shule', icon: School },
  { id: 'students', label: 'Wanafunzi', icon: GraduationCap },
  { id: 'attendance', label: 'Mahudhurio', icon: CalendarDays },
  { id: 'enrollment', label: 'Usajili wa Madarasa', icon: Users },
  { id: 'teachers', label: 'Walimu', icon: Users },
  { id: 'classes', label: 'Madarasa', icon: Building2 },
  { id: 'streams', label: 'Mikondo', icon: Users },
  { id: 'subjects', label: 'Masomo', icon: BookOpen },
  { id: 'timetable', label: 'Ratiba za Masomo', icon: CalendarDays },
  { id: 'academic-years', label: 'Miaka ya Masomo', icon: CalendarDays },
  { id: 'exams', label: 'Mitihani', icon: ClipboardList },
  { id: 'results', label: 'Matokeo', icon: ClipboardList },
  { id: 'reports', label: 'Ripoti', icon: Activity },
  { id: 'fees', label: 'Ada na Malipo', icon: Wallet },
  { id: 'staff-directory', label: 'Watumishi', icon: Users },
  { id: 'staff-payments', label: 'Salary Advance / Malipo ya Watumishi', icon: Wallet },
  { id: 'salary-setup', label: 'Usanidi wa Mishahara', icon: Wallet },
  { id: 'settings', label: 'Mipangilio', icon: Settings },
  { id: 'users', label: 'Watumiaji', icon: ShieldCheck },
  { id: 'account-management', label: 'Akaunti zote', icon: KeyRound }
];

function App() {
  const [section, setSection] = useState<Section>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);
  const [activeMenuAction, setActiveMenuAction] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const [dashboardCounts, setDashboardCounts] = useState({
    schools: 0,
    students: 0,
    teachers: 0,
    classes: 0
  });

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardSchoolId, setDashboardSchoolId] = useState('');
  const [dashboardError, setDashboardError] = useState('');
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [activeSchoolName, setActiveSchoolName] = useState('Shule yangu');
  const [schoolAccessLoading, setSchoolAccessLoading] = useState(false);
  const [staffRole, setStaffRole] = useState<string | null>(null);
  const [staffClassId, setStaffClassId] = useState<string | null>(null);
  const [staffDisplayName, setStaffDisplayName] = useState('');
  const [staffRoleLoading, setStaffRoleLoading] = useState(true);
  const [accountantSummary, setAccountantSummary] = useState({
    students: 0, staff: 0, monthlyBaseSalary: 0, payrollMonth: '',
    payrollNet: 0, paid: 0, unpaid: 0,
    salaryStaff: [] as { id: string; name: string; salary: number }[]
  });
  const [accountantSummaryLoading, setAccountantSummaryLoading] = useState(false);
  const [accountantSummaryError, setAccountantSummaryError] = useState('');


  async function loadDashboardStats(selectedSchoolId?: string) {
    if (!supabase) {
      setDashboardError('Supabase haijaunganishwa. Kagua mipangilio ya Vercel.');
      setDashboardLoading(false);
      return;
    }

    setDashboardLoading(true);
    setDashboardError('');

    try {
      const [
        schoolsCount,
        studentsCount,
        teachersCount,
        classesCount,
        recentSchools,
        recentStudents,
        recentTeachers
      ] = await Promise.all([
        (selectedSchoolId ? supabase.from('schools').select('id', { count: 'exact', head: true }).eq('id', selectedSchoolId) : supabase.from('schools').select('id', { count: 'exact', head: true })),
        (selectedSchoolId ? supabase.from('students').select('id', { count: 'exact', head: true }).eq('school_id', selectedSchoolId) : supabase.from('students').select('id', { count: 'exact', head: true })),
        (selectedSchoolId ? supabase.from('teachers').select('id', { count: 'exact', head: true }).eq('school_id', selectedSchoolId) : supabase.from('teachers').select('id', { count: 'exact', head: true })),
        (selectedSchoolId ? supabase.from('classes').select('id', { count: 'exact', head: true }).eq('school_id', selectedSchoolId) : supabase.from('classes').select('id', { count: 'exact', head: true })),

        (selectedSchoolId ? supabase.from('schools').select('id, school_name, created_at').eq('id', selectedSchoolId) : supabase.from('schools').select('id, school_name, created_at').order('created_at', { ascending: false }).limit(5)),

        (selectedSchoolId ? supabase.from('students').select('id, admission_no, first_name, middle_name, last_name, created_at').eq('school_id', selectedSchoolId).order('created_at', { ascending: false }).limit(5) : supabase.from('students').select('id, admission_no, first_name, middle_name, last_name, created_at').order('created_at', { ascending: false }).limit(5)),

        (selectedSchoolId ? supabase.from('teachers').select('id, employee_no, first_name, middle_name, last_name, created_at').eq('school_id', selectedSchoolId).order('created_at', { ascending: false }).limit(5) : supabase.from('teachers').select('id, employee_no, first_name, middle_name, last_name, created_at').order('created_at', { ascending: false }).limit(5))
      ]);

      const results = [
        schoolsCount,
        studentsCount,
        teachersCount,
        classesCount
      ];

      const labels = [
        'Shule',
        'Wanafunzi',
        'Walimu',
        'Madarasa'
      ];

      const failedIndex = results.findIndex(
        result => Boolean(result.error)
      );

      const activityError =
        recentSchools.error ||
        recentStudents.error ||
        recentTeachers.error;

      if (failedIndex !== -1) {
        const failedResult = results[failedIndex];

        const message =
          failedResult.error?.message ||
          'Hitilafu haijafafanuliwa.';

        setDashboardError(
          `Imeshindikana kusoma idadi ya ${labels[failedIndex].toLowerCase()}: ${message}. Kagua ruhusa za SELECT/RLS za jedwali hilo.`
        );

        return;
      }

      setDashboardCounts({
        schools: schoolsCount.count ?? 0,
        students: studentsCount.count ?? 0,
        teachers: teachersCount.count ?? 0,
        classes: classesCount.count ?? 0
      });

      if (activityError) {
        console.error(
          'Dashboard activity query error:',
          activityError.message
        );

        setRecentActivities([]);
      } else {
        const activities = [
          ...(recentSchools.data || []).map((row: any) => ({
            id: `school-${row.id}`,
            category: 'Shule',
            title: row.school_name || 'Shule mpya',
            detail: 'Shule imesajiliwa',
            created_at: row.created_at
          })),

          ...(recentStudents.data || []).map((row: any) => ({
            id: `student-${row.id}`,
            category: 'Mwanafunzi',
            title: [
              row.first_name,
              row.middle_name,
              row.last_name
            ].filter(Boolean).join(' ') || 'Mwanafunzi mpya',
            detail: `Namba ya usajili: ${row.admission_no || 'Haijawekwa'}`,
            created_at: row.created_at
          })),

          ...(recentTeachers.data || []).map((row: any) => ({
            id: `teacher-${row.id}`,
            category: 'Mwalimu',
            title: [
              row.first_name,
              row.middle_name,
              row.last_name
            ].filter(Boolean).join(' ') || 'Mwalimu mpya',
            detail: `Namba ya ajira: ${row.employee_no || 'Haijawekwa'}`,
            created_at: row.created_at
          }))
        ];

        setRecentActivities(
          activities
            .filter(item => item.created_at)
            .sort(
              (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime()
            )
            .slice(0, 8)
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Hitilafu ya muunganisho.';

      setDashboardError(
        `Imeshindikana kupakia takwimu: ${message}`
      );
    } finally {
      setDashboardLoading(false);
    }
  }

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    // Staff members use their own scoped dashboard; never load platform-wide cards for them.
    if (session && !staffRoleLoading && !staffRole) void loadDashboardStats();
  }, [session, staffRoleLoading, staffRole]);

  useEffect(() => {
    let cancelled = false;
    async function loadMySchool() {
      if (!session?.user?.id || !supabase) return;
      setSchoolAccessLoading(true);

      // The platform owner account represents the whole database,
      // not an individual school membership.
      if ((session.user.email || '').toLowerCase() === 'goodlucknoel19@gmail.com') {
        if (!cancelled) {
          setActiveSchoolName('Shule Management Database');
          setSchoolAccessLoading(false);
        }
        return;
      }

      const { data, error } = await supabase.rpc('get_my_school_for_staff');
      if (!cancelled) {
        if (error) {
          console.error('Could not load assigned school:', error.message);
          setActiveSchoolName('Hitilafu ya kusoma shule');
        } else {
          const assignedSchool = Array.isArray(data) ? data[0] : data;
          setActiveSchoolName(assignedSchool?.school_name || 'Shule haijaunganishwa');
        }
        setSchoolAccessLoading(false);
      }
    }
    void loadMySchool();
    return () => { cancelled = true; };
  }, [session]);

  async function signIn(e: FormEvent) {
    e.preventDefault();

    if (!supabase) {
      setNotice(
        'Database bado haijaunganishwa. Weka VITE_SUPABASE_URL na VITE_SUPABASE_ANON_KEY kwenye Vercel.'
      );
      return;
    }

    setAuthLoading(true);
    setNotice('');

    const identifier = email.trim();
    let signInError: string | null = null;

    // Email login goes directly to Supabase Auth. This avoids an unnecessary
    // Edge Function hop for Super Admin and School Admin email addresses.
    if (identifier.includes('@')) {
      const { error } = await supabase.auth.signInWithPassword({
        email: identifier.toLowerCase(),
        password
      });
      signInError = error?.message || null;
    } else {
      // Usernames are resolved securely by the server-side login function.
      const { data: loginData, error: invokeError } = await supabase.functions.invoke('school-admin-login', {
        body: { identifier, password }
      });

      if (invokeError) {
        signInError = invokeError.message;
      } else if (loginData?.access_token && loginData?.refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token: loginData.access_token,
          refresh_token: loginData.refresh_token
        });
        signInError = error?.message || null;
      } else {
        signInError = loginData?.error || 'Jibu la kuingia halijakamilika. Jaribu tena.';
      }
    }

    setAuthLoading(false);
    if (signInError) setNotice(signInError);
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setSession(null);
    setSection('dashboard');
  }

  const stats = [
    {
      label: 'Wanafunzi',
      value: dashboardLoading
        ? '...'
        : dashboardError
          ? '—'
          : dashboardCounts.students.toLocaleString(),
      icon: GraduationCap,
      sub: 'Jumla ya wanafunzi'
    },
    {
      label: 'Walimu',
      value: dashboardLoading
        ? '...'
        : dashboardError
          ? '—'
          : dashboardCounts.teachers.toLocaleString(),
      icon: Users,
      sub: 'Walimu waliosajiliwa'
    },
    {
      label: 'Madarasa',
      value: dashboardLoading
        ? '...'
        : dashboardError
          ? '—'
          : dashboardCounts.classes.toLocaleString(),
      icon: Building2,
      sub: 'Madarasa yaliyosajiliwa'
    }
  ];

  useEffect(() => {
    let cancelled = false;
    async function loadStaffRole() {
      if (!session?.user?.id || !supabase) {
        setStaffRole(null);
        setStaffClassId(null);
        setStaffDisplayName('');
        setStaffRoleLoading(false);
        return;
      }
      if ((session.user.email || '').toLowerCase() === 'goodlucknoel19@gmail.com') {
        setStaffRole(null);
        setStaffClassId(null);
        setStaffDisplayName('');
        setStaffRoleLoading(false);
        return;
      }
      setStaffRoleLoading(true);
      const { data, error } = await supabase.rpc('get_my_staff_role');
      if (cancelled) return;
      if (error) {
        console.error('Could not load staff role:', error.message);
        setStaffRole(null);
        setStaffClassId(null);
        setStaffDisplayName('');
        setStaffRoleLoading(false);
        return;
      }
      const staff = Array.isArray(data) ? data[0] : data;
      if (staff?.is_active) {
        setStaffRole(staff.role);
        setStaffClassId(staff.class_id || null);
        setStaffDisplayName(staff.display_name || '');
      } else {
        // School administrators are stored separately from staff accounts.
        const { data: adminProfile, error: adminProfileError } = await supabase
          .from('school_admin_profiles')
          .select('username')
          .eq('user_id', session.user.id)
          .maybeSingle();
        if (cancelled) return;
        if (!adminProfileError && adminProfile) {
          setStaffRole('school_admin');
          setStaffClassId(null);
          setStaffDisplayName(adminProfile.username || '');
        } else {
          // Some school administrators are linked through school_members
          // rather than school_admin_profiles. Resolve only their active
          // school_admin membership; never grant platform-wide access.
          const { data: membership, error: membershipError } = await supabase
            .from('school_members')
            .select('role')
            .eq('user_id', session.user.id)
            .eq('role', 'school_admin')
            .eq('is_active', true)
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
          if (cancelled) return;
          if (!membershipError && membership) {
            setStaffRole('school_admin');
            setStaffClassId(null);
            setStaffDisplayName(
              session.user.user_metadata?.display_name ||
              session.user.user_metadata?.full_name ||
              session.user.email?.split('@')[0] ||
              'Msimamizi wa shule'
            );
          } else {
            setStaffRole(null);
            setStaffClassId(null);
            setStaffDisplayName('');
          }
        }
      }
      setStaffRoleLoading(false);
    }
    void loadStaffRole();
    return () => { cancelled = true; };
  }, [session]);


  useEffect(() => {
    let cancelled = false;
    async function loadAccountantSummary() {
      if (!session?.user?.id || staffRole !== 'accountant' || !supabase) return;
      setAccountantSummaryLoading(true);
      setAccountantSummaryError('');
      try {
        const schoolResult = await supabase.rpc('get_my_school_for_staff');
        if (schoolResult.error) throw schoolResult.error;
        const school = Array.isArray(schoolResult.data) ? schoolResult.data[0] : schoolResult.data;
        if (!school?.id) throw new Error('Akaunti haijaunganishwa na shule.');
        const [studentsResult, staffResult, salariesResult, runResult] = await Promise.all([
          supabase.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school.id),
          supabase.from('school_staff_directory').select('id', { count: 'exact', head: true }).eq('school_id', school.id),
          supabase.from('staff_salary_profiles').select('staff_member_id,base_salary,school_staff_directory(full_name)').eq('school_id', school.id).eq('is_active', true),
          supabase.from('monthly_payroll_runs').select('id,payroll_month,total_net').eq('school_id', school.id).order('payroll_month', { ascending: false }).limit(1).maybeSingle()
        ]);
        if (studentsResult.error) throw studentsResult.error;
        if (staffResult.error) throw staffResult.error;
        if (salariesResult.error) throw salariesResult.error;
        if (runResult.error) throw runResult.error;
        const salaryRows = (salariesResult.data || []).map((row: any) => ({
          id: row.staff_member_id,
          name: Array.isArray(row.school_staff_directory) ? row.school_staff_directory[0]?.full_name : row.school_staff_directory?.full_name,
          salary: Number(row.base_salary || 0)
        }));
        let paid = 0, unpaid = 0;
        if (runResult.data?.id) {
          const itemsResult = await supabase.from('monthly_payroll_items').select('net_pay,payment_status').eq('school_id', school.id).eq('payroll_run_id', runResult.data.id);
          if (itemsResult.error) throw itemsResult.error;
          for (const item of itemsResult.data || []) {
            if (item.payment_status === 'paid') paid += Number(item.net_pay || 0);
            else unpaid += Number(item.net_pay || 0);
          }
        }
        if (!cancelled) setAccountantSummary({
          students: studentsResult.count || 0,
          staff: staffResult.count || 0,
          monthlyBaseSalary: salaryRows.reduce((sum, row) => sum + row.salary, 0),
          payrollMonth: runResult.data?.payroll_month || '',
          payrollNet: Number(runResult.data?.total_net || 0),
          paid, unpaid, salaryStaff: salaryRows
        });
      } catch (error) {
        if (!cancelled) setAccountantSummaryError(error instanceof Error ? error.message : 'Imeshindikana kupakia muhtasari wa mhasibu.');
      } finally {
        if (!cancelled) setAccountantSummaryLoading(false);
      }
    }
    void loadAccountantSummary();
    return () => { cancelled = true; };
  }, [session, staffRole]);

  const isSuperAdmin = (session?.user?.email || '').toLowerCase() === 'goodlucknoel19@gmail.com';
  const userMetadata = session?.user?.user_metadata || {};
  const accountDisplayName = (
    staffDisplayName ||
    userMetadata.display_name ||
    userMetadata.full_name ||
    userMetadata.name ||
    (isSuperAdmin ? 'Msimamizi Mkuu' : 'Mtumiaji wa mfumo')
  ).trim();
  const accountRole = isSuperAdmin
    ? 'Msimamizi Mkuu'
    : ({
        school_admin: 'Director',
        accountant: 'Mhasibu',
        class_teacher: 'Mwalimu wa darasa',
        teacher: 'Mwalimu',
        head_teacher: 'Mwalimu Mkuu',
        academic: 'Academic (Mratibu wa Taaluma)'
      } as Record<string, string>)[staffRole || userMetadata.role || ''] || 'Mtumiaji wa mfumo';
  const isRegularTeacher = staffRole === 'teacher';
  const isClassTeacher = staffRole === 'class_teacher';
  const isAcademic = staffRole === 'academic';
  const isAccountant = staffRole === 'accountant';
  const academicSections = ['dashboard', 'students', 'enrollment', 'teachers', 'classes', 'streams', 'subjects', 'academic-years', 'exams', 'results', 'reports', 'timetable'];
  const headTeacherSections = [...academicSections, 'attendance', 'fees'];
  const accountantSections = ['dashboard', 'students', 'academic-years', 'fees', 'staff-directory', 'staff-payments', 'salary-setup'];
  const isHeadTeacher = staffRole === 'head_teacher';
  const visibleNav = isSuperAdmin
    ? nav
    : isAccountant
      ? nav.filter(item => accountantSections.includes(item.id))
    : isHeadTeacher
      ? nav.filter(item => headTeacherSections.includes(item.id))
    : staffRole === 'school_admin'
      ? nav.filter(item => item.id !== 'schools')
    : isAcademic
      ? nav.filter(item => academicSections.includes(item.id))
      : isClassTeacher
        ? nav.filter(item => ['dashboard', 'students', 'exams', 'results', 'timetable'].includes(item.id))
        : isRegularTeacher
          ? nav.filter(item => ['dashboard', 'students', 'subjects', 'exams', 'results', 'timetable'].includes(item.id))
          : nav.filter(item => !['schools', 'staff-directory', 'attendance'].includes(item.id));
  const current = nav.find(n => n.id === section)!;

  // School registration is a platform-owner function, never a school-admin function.
  useEffect(() => {
    if (!session) return;
    if (isAcademic && !academicSections.includes(section)) {
      setSection('dashboard');
    } else if (isClassTeacher && !['dashboard', 'students', 'exams', 'results', 'timetable'].includes(section)) {
      setSection('dashboard');
    } else if (isAccountant && !accountantSections.includes(section)) {
      setSection('dashboard');
    } else if (isRegularTeacher && !['dashboard', 'students', 'subjects', 'exams', 'results', 'timetable'].includes(section)) {
      setSection('dashboard');
    } else if (!isSuperAdmin && section === 'schools') {
      setSection('dashboard');
    }
  }, [session, section, isSuperAdmin, isRegularTeacher, isClassTeacher, isAcademic, isAccountant, isHeadTeacher]);

  if (!session) {
    return (
      <div className="login-shell">
        <div className="login-card">
          <div className="brand-mark">
            <School size={30} />
          </div>

          <p className="eyebrow">SHULE MANAGEMENT SUITE</p>
          <h1>Karibu kwenye mfumo</h1>

          <p className="muted">
            Ingia kusimamia shughuli za shule yako.
          </p>

          <form onSubmit={signIn}>
            <label>Namba ya simu, username au barua pepe</label>

            <input
              type="text"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="07XXXXXXXX, username au jina@shule.co.tz"
autoComplete="username"
              required
            />

            <label>Nenosiri</label>

            <div style={{ position: 'relative', width: '100%' }}>
              <input
                type={showLoginPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Ingiza nenosiri"
                autoComplete="current-password"
                required
                style={{ width: '100%', boxSizing: 'border-box', paddingRight: 52 }}
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword(value => !value)}
                aria-label={showLoginPassword ? 'Ficha nenosiri' : 'Onyesha nenosiri'}
                title={showLoginPassword ? 'Ficha nenosiri' : 'Onyesha nenosiri'}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 0, background: 'transparent', color: '#64748b', padding: 8, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              >
                {showLoginPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            <button className="primary full" disabled={authLoading}>
              {authLoading ? 'Inaingia...' : 'Ingia kwenye mfumo'}
            </button>
          </form>

          {notice && <div className="notice">{notice}</div>}

          <div className="login-foot">
            {isSupabaseConfigured
              ? 'Imeandaliwa kwa usalama kupitia Supabase'
              : 'Muunganisho wa database unasubiri usanidi'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${mobileOpen ? 'open' : ''}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100dvh',
          maxHeight: '100dvh',
          overflow: 'hidden'
        }}
      >
        <div className="brand" style={{ flexShrink: 0 }}>
          <div className="brand-mark small">
            <School size={23} />
          </div>

          <div>
            <b>Shule Suite</b>
            <span>School Management</span>
          </div>

          <button
            className="icon-btn close-mobile"
            onClick={() => setMobileOpen(false)}
          >
            <X />
          </button>
        </div>

        <div className="school-switch" style={{ flexShrink: 0 }}>
          <div className="school-avatar">{activeSchoolName.charAt(0).toUpperCase()}</div>

          <div style={{ minWidth: 0 }}>
            <b>{schoolAccessLoading ? 'Inapakia shule...' : activeSchoolName}</b>
            <span>Usimamizi wa shule</span>
          </div>
        </div>

        <p className="nav-caption" style={{ flexShrink: 0 }}>
          MENU KUU
        </p>

        <nav
          style={{
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            overscrollBehaviorY: 'contain',
            WebkitOverflowScrolling: 'touch',
            paddingBottom: '16px'
          }}
        >
          {visibleNav.filter(n => n.id === 'dashboard').map(n => (
            <button
              key={n.id}
              className={`nav-item ${section === n.id ? 'active' : ''}`}
              onClick={() => {
                setSection(n.id);
                setActiveMenuAction('');
                setMobileOpen(false);
              }}
            >
              <n.icon size={18} />
              <span>{n.label}</span>
            </button>
          ))}
          {visibleNav.filter(n => n.id !== 'dashboard').map(n => {
            const children: Record<string, string[]> = {
              schools: ['Orodha ya shule', 'Sajili shule'],
              students: ['Sajili mwanafunzi', 'Import wanafunzi', 'Orodha ya wanafunzi'],
              enrollment: ['Sajili wanafunzi darasani', 'Hamisha darasa / mkondo', 'Orodha ya usajili'],
              teachers: ['Sajili mwalimu', 'Import walimu', 'Orodha ya walimu', 'Ugawaji wa walimu wa madarasa'],
              classes: ['Ongeza darasa', 'Orodha ya madarasa'],
              streams: ['Ongeza mkondo', 'Orodha ya mikondo'],
              subjects: ['Ongeza somo', 'Orodha ya masomo'],
              timetable: ['Ratiba ya wiki', 'Panga vipindi'],
              'academic-years': ['Ongeza mwaka wa masomo', 'Orodha ya miaka ya masomo'],
              exams: ['Tengeneza mtihani', 'Orodha ya mitihani'],
              results: ['Ingiza alama', 'Orodha ya matokeo'],
              reports: ['Ripoti za wanafunzi', 'Ripoti za madarasa', 'Ripoti za matokeo'],
              fees: isHeadTeacher ? ['Ripoti za ada'] : ['Mipangilio ya ada', 'Akaunti za wanafunzi', 'Risiti na malipo', 'Ripoti za ada'],
              'staff-directory': ['Sajili mtumishi', 'Orodha ya watumishi'],
              'staff-payments': ['Salary Advance', 'Tengeneza payroll', 'Historia ya malipo'],
              'salary-setup': ['Weka mishahara', 'Orodha ya mishahara'],
              settings: ['Mipangilio ya shule', 'Letterhead ya shule'],
              users: ['Tengeneza akaunti', 'Orodha ya watumiaji']
            };
            const items = children[n.id] || [n.label];
            const isOpen = expandedMenu === n.id;
            const isActive = section === n.id;
            return (
              <div key={n.id} style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  aria-expanded={isOpen}
                  onClick={() => setExpandedMenu(isOpen ? null : n.id)}
                  style={{ width: '100%', justifyContent: 'space-between' }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <n.icon size={18} />
                    <span>{n.label}</span>
                  </span>
                  <ChevronDown size={16} style={{ flexShrink: 0, transition: 'transform .18s ease', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
                </button>
                {isOpen && (
                  <div style={{ margin: '4px 0 8px 28px', paddingLeft: 12, borderLeft: '2px solid #dbe7f1', display: 'grid', gap: 3 }}>
                    {items.map((item, index) => {
                      const actionKey = n.id + ':' + index;
                      return (
                        <button
                          type="button"
                          key={actionKey}
                          onClick={() => {
                            setSection(n.id);
                            setActiveMenuAction(actionKey);
                            setMobileOpen(false);
                          }}
                          style={{
                            border: 0,
                            borderRadius: 8,
                            background: activeMenuAction === actionKey ? '#eaf2f9' : 'transparent',
                            color: activeMenuAction === actionKey ? '#173b5e' : '#64748b',
                            textAlign: 'left',
                            padding: '10px 12px',
                            minHeight: 40,
                            fontSize: 14,
                            fontWeight: activeMenuAction === actionKey ? 700 : 500,
                            cursor: 'pointer',
                            width: '100%'
                          }}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div
          className="sidebar-bottom"
          style={{
            flexShrink: 0,
            background: '#fff'
          }}
        >
          <div className="help">
            <CircleHelp size={18} />
            <span>Kituo cha msaada</span>
          </div>

          <div className="user-row">
            <div className="user-avatar">
              {accountDisplayName[0]?.toUpperCase() || 'A'}
            </div>

            <div className="user-info">
              <b>{accountDisplayName}</b>
              <span>{accountRole}</span>
            </div>

            <button
              className="icon-btn"
              onClick={signOut}
              title="Toka"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu />
          </button>

          <div className="crumb">
            Mfumo wa Usimamizi <span>/</span> <b>{current.label}</b>
          </div>

          <div className="top-actions">
            <span className="status">
              <i /> Mfumo wa shule
            </span>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title="My Profile"
              aria-label="Fungua My Profile"
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9,
                minHeight: 44, padding: '5px 13px 5px 6px', border: '1px solid #dbe7f1',
                borderRadius: 24, background: '#fff', color: '#173b5e', cursor: 'pointer',
                fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(15,23,42,.06)'
              }}
            >
              <span style={{ width: 36, height: 36, flex: '0 0 36px', borderRadius: '50%', overflow: 'hidden', display: 'grid', placeItems: 'center', background: '#eaf1f7', color: '#173b5e' }}>
                {session.user.user_metadata?.avatar_url
                  ? <img src={session.user.user_metadata.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : (accountDisplayName[0]?.toUpperCase() || 'A')}
              </span>
              <span>My Profile</span>
            </button>
          </div>
        </header>

        <div className="content">
          {section !== 'dashboard' && <div className="welcome">
            <div>
              <p className="eyebrow">MUHTASARI WA SHULE</p>

              <h1>
                {section === 'dashboard' ? 'Dashboard' : current.label}
              </h1>

              <p className="muted">
                {isClassTeacher
                  ? `Karibu ${staffDisplayName || 'Mwalimu'}. Huu ni muhtasari wa darasa ulilopangiwa.`
                  : 'Karibu tena. Huu ni muhtasari wa usimamizi wa shule yako.'}
              </p>
            </div>

            <button className="secondary">
              <CalendarDays size={17} />
              Mwaka wa masomo
              <ChevronDown size={15} />
            </button>
          </div>}

          {section === 'dashboard' ? (
            <DashboardSchoolLetterhead isSuperAdmin={isSuperAdmin} onSchoolChange={(id)=>{setDashboardSchoolId(id);if(id)void loadDashboardStats(id);else{setDashboardCounts({schools:0,students:0,teachers:0,classes:0});setDashboardLoading(false);setDashboardError('');setRecentActivities([]);}}}>
              <div className="welcome" style={{ marginBottom: 18 }}>
                <div><h1>Dashboard</h1></div>
                <button className="secondary">
                  <CalendarDays size={17} />
                  Mwaka wa masomo
                  <ChevronDown size={15} />
                </button>
              </div>
            {staffRole === 'school_admin' ? (
              <DirectorDashboard onNavigate={setSection} />
            ) : isClassTeacher ? (
              <ClassTeacherDashboard classId={staffClassId} />
            ) : isHeadTeacher ? (
              <HeadTeacherDashboard onNavigate={setSection} />
            ) : isAccountant ? (
              <section className="accountant-dashboard">
                {accountantSummaryError && <div className="notice" role="alert">{accountantSummaryError}</div>}
                <div className="accountant-summary-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
                  <button className="accountant-summary-card" style={{ padding: 12, minHeight: 96 }} onClick={()=>setSection('students')}>
                    <span className="duty-icon"><GraduationCap size={22}/></span>
                    <span className="summary-label">Wanafunzi</span>
                    <strong>{accountantSummaryLoading?'…':accountantSummary.students.toLocaleString()}</strong>
                    <span className="duty-link">Ona wanafunzi <ChevronDown size={15}/></span>
                  </button>
                  <button className="accountant-summary-card" style={{ padding: 12, minHeight: 96 }} onClick={()=>setSection('staff-directory')}>
                    <span className="duty-icon"><Users size={22}/></span>
                    <span className="summary-label">Watumishi</span>
                    <strong>{accountantSummaryLoading?'…':accountantSummary.staff.toLocaleString()}</strong>
                    <span className="duty-link">Ona watumishi <ChevronDown size={15}/></span>
                  </button>
                  <div className="accountant-summary-card" style={{ padding: 12, minHeight: 96 }}>
                    <span className="duty-icon"><Wallet size={22}/></span>
                    <span className="summary-label">Mishahara ya msingi kwa mwezi</span>
                    <strong>{accountantSummaryLoading?'…':formatTsh(accountantSummary.monthlyBaseSalary)}</strong>
                  </div>
                  <button className="accountant-summary-card" style={{ padding: 12, minHeight: 96 }} onClick={()=>setSection('staff-payments')}>
                    <span className="duty-icon"><ClipboardList size={22}/></span>
                    <span className="summary-label">Payroll ya mwezi</span>
                    <strong>{accountantSummaryLoading?'…':formatTsh(accountantSummary.payrollNet)}</strong>
                    <span className="duty-link">Fungua payroll <ChevronDown size={15}/></span>
                  </button>
                </div>
                <section className="accountant-payroll-overview">
                  <div className="payroll-overview-heading">
                    <div><h3>Hali ya malipo ya mwezi</h3><p className="muted">Kwa payroll ya mwisho iliyotengenezwa</p></div>
                    <button className="secondary" onClick={()=>setSection('staff-payments')}>Angalia payroll</button>
                  </div>
                  <div className="payroll-overview-values">
                    <div><span>Yamelipwa</span><strong>{accountantSummaryLoading?'…':formatTsh(accountantSummary.paid)}</strong></div>
                    <div><span>Bado kulipwa</span><strong>{accountantSummaryLoading?'…':formatTsh(accountantSummary.unpaid)}</strong></div>
                  </div>
                </section>
                <section className="accountant-salary-list">
                  <div className="payroll-overview-heading"><div><h3>Mishahara ya watumishi</h3><p className="muted">Mshahara wa msingi kwa mwezi kwa kila mtumishi</p></div><button className="secondary" onClick={()=>setSection('staff-payments')}>Malipo ya watumishi</button></div>
                  {accountantSummaryLoading ? <p className="muted">Inapakia mishahara...</p> : accountantSummary.salaryStaff.length ? <div className="accountant-salary-rows">{accountantSummary.salaryStaff.map(person=><div className="accountant-salary-row" key={person.id}><span>{person.name || 'Mtumishi'}</span><strong>{formatTsh(person.salary)}</strong></div>)}</div> : <p className="muted">Hakuna mishahara iliyosanidiwa bado.</p>}
                </section>
              </section>
            ) : isSuperAdmin && !dashboardSchoolId ? (
              <p className="muted" style={{ padding: 12 }}>Chagua shule hapo juu ili kuona takwimu za shule hiyo.</p>
            ) : <>
              {dashboardError && (
                <div className="notice" role="alert" style={{ marginBottom: 16 }}>
                  {dashboardError}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => void loadDashboardStats()}
                  >
                    Jaribu tena
                  </button>
                </div>
              )}

              <div className="stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
                {stats.map(s => (
                  <div className="stat-card" key={s.label} style={{ padding: 12, minHeight: 96 }}>
                    <div className="stat-top">
                      <span>{s.label}</span>

                      <div className="stat-icon">
                        <s.icon size={19} />
                      </div>
                    </div>

                    <strong>{s.value}</strong>
                  </div>
                ))}
              </div>

              <div className="grid-two">
                
              </div>
            </>
            }
            </DashboardSchoolLetterhead>
          ) : section === 'schools' && isSuperAdmin ? (
            <SchoolModule />
          ) : section === 'account-management' && (isSuperAdmin || staffRole === 'school_admin') ? (
            <SuperAdminAccountsModule currentUserId={session.user.id} isSuperAdmin={isSuperAdmin} />
          ) : section === 'timetable' ? (
            <TimetableModule isSuperAdmin={isSuperAdmin} staffRole={staffRole} activeMenuAction={activeMenuAction} />
          ) : section === 'attendance' && (isSuperAdmin || staffRole === 'school_admin' || isHeadTeacher) ? (
            <AttendanceModule isSuperAdmin={isSuperAdmin} />
          ) : section === 'students' ? (
            <StudentsModule key={`${section}-${activeMenuAction}`} isStaffTeacher={isRegularTeacher || isClassTeacher || isAccountant} view={activeMenuAction === 'students:0' ? 'register' : activeMenuAction === 'students:1' ? 'import' : activeMenuAction === 'students:2' ? 'list' : 'all'} />
          ) : section === 'enrollment' ? (
            <EnrollmentModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'enrollment:0' ? 'register' : activeMenuAction === 'enrollment:1' ? 'transfer' : activeMenuAction === 'enrollment:2' ? 'list' : 'all'} />
          ) : section === 'teachers' && activeMenuAction === 'teachers:3' ? (
            <StaffUsersModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} view="class-assignment" />
          ) : section === 'teachers' ? (
            <TeachersModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} view={activeMenuAction === 'teachers:0' ? 'register' : activeMenuAction === 'teachers:1' ? 'import' : activeMenuAction === 'teachers:2' ? 'list' : 'all'} />
          ) : section === 'classes' ? (
            <ClassesModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'classes:0' ? 'add' : activeMenuAction === 'classes:1' ? 'list' : 'all'} />
          ) : section === 'streams' ? (
            <StreamsModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'streams:0' ? 'add' : activeMenuAction === 'streams:1' ? 'list' : 'all'} />
          ) : section === 'subjects' ? (
            <SubjectsModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'subjects:0' ? 'add' : activeMenuAction === 'subjects:1' ? 'list' : 'all'} />
          ) : section === 'academic-years' ? (
            <AcademicYearsModule key={`${section}-${activeMenuAction}`} isReadOnly={isAccountant} view={activeMenuAction === 'academic-years:0' ? 'add' : activeMenuAction === 'academic-years:1' ? 'list' : 'all'} />
          ) : section === 'exams' ? (
            <ExamsModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'exams:0' ? 'add' : activeMenuAction === 'exams:1' ? 'list' : 'all'} />
          ) : section === 'results' ? (
            <ResultsModule key={`${section}-${activeMenuAction}`} view={activeMenuAction === 'results:0' ? 'input' : activeMenuAction === 'results:1' ? 'list' : 'all'} />
          ) : section === 'reports' ? (
            <ReportsModule key={`${section}-${activeMenuAction}`} onEditResults={() => { setSection('results'); setActiveMenuAction('results:0'); }} view={activeMenuAction === 'reports:0' ? 'students' : activeMenuAction === 'reports:1' ? 'classes' : activeMenuAction === 'reports:2' ? 'results' : 'all'} />
          ) : section === 'fees' ? (
            <FeesModule key={`${section}-${activeMenuAction}`} isAccountant={isAccountant} initialTab={isHeadTeacher ? 'reports' : activeMenuAction === 'fees:0' ? 'setup' : activeMenuAction === 'fees:2' ? 'payments' : activeMenuAction === 'fees:3' ? 'reports' : 'accounts'} />
          ) : section === 'staff-directory' && (isAccountant || isSuperAdmin) ? (
            <AccountantStaffDirectory isSuperAdmin={isSuperAdmin} />
          ) : section === 'staff-payments' && (isAccountant || isSuperAdmin || staffRole === 'school_admin') ? (
            <AccountantPayrollModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} view={activeMenuAction === 'staff-payments:0' ? 'advance' : activeMenuAction === 'staff-payments:1' ? 'generate' : activeMenuAction === 'staff-payments:2' ? 'history' : 'all'} />
          ) : section === 'salary-setup' ? (
            <StaffSalarySetupModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} isAccountant={isAccountant} view={activeMenuAction === 'salary-setup:0' ? 'form' : activeMenuAction === 'salary-setup:1' ? 'list' : 'all'} />
          ) : section === 'settings' ? (
            <SchoolSettingsModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} view={activeMenuAction === 'settings:0' ? 'settings' : activeMenuAction === 'settings:1' ? 'letterhead' : 'all'} />
          ) : section === 'users' && (isSuperAdmin || staffRole === 'school_admin') ? (
            <StaffUsersModule key={`${section}-${activeMenuAction}`} isSuperAdmin={isSuperAdmin} view={activeMenuAction === 'users:0' ? 'create' : activeMenuAction === 'users:1' ? 'list' : 'all'} />
          ) : (
            <section className="panel module-panel">
              <div className="module-icon">
                <current.icon size={25} />
              </div>

              <h2>{current.label}</h2>

              <p>
                Sehemu hii imeandaliwa. Itaunganishwa na jedwali
                husika la Supabase baada ya kuthibitisha ruhusa
                za database na mtiririko wa kazi.
              </p>

              <div className="module-meta">
                <span className="pill">Inasubiri kuunganishwa</span>

                <span>
                  Hakuna data itakayobadilishwa bila uthibitisho.
                </span>
              </div>
            </section>
          )}

          <footer>
            © 2026 Shule Management Suite
            <span>Imejengwa kwa ajili ya usimamizi wa shule</span>
          </footer>
        </div>
      </main>
      {profileOpen && <AccountProfile session={session} displayName={accountDisplayName} role={accountRole} isSuperAdmin={isSuperAdmin} onClose={() => setProfileOpen(false)} />}
    </div>
  );
}

export default App;
