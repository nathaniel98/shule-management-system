import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck, ClipboardList, GraduationCap, Users, Wallet } from 'lucide-react';
import { supabase } from './supabase';

type Counts = { students: number; teachers: number; classes: number; present: number; absent: number; late: number; excused: number };
const initial: Counts = { students: 0, teachers: 0, classes: 0, present: 0, absent: 0, late: 0, excused: 0 };
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18, minWidth: 0 };
export default function HeadTeacherDashboard({ displayName, onNavigate }: { displayName: string; onNavigate: (section: string) => void }) {
  const [counts, setCounts] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError('');
      try {
        const today = new Date().toLocaleDateString('en-CA');
        const [enrollments, teachers, classes, attendance] = await Promise.all([
          supabase!.from('student_enrollments').select('student_id').eq('status', 'Active'),
          supabase!.from('teachers').select('id', { count: 'exact', head: true }),
          supabase!.from('classes').select('id', { count: 'exact', head: true }),
          supabase!.from('attendance_records').select('status').eq('attendance_date', today),
        ]);
        for (const result of [enrollments, teachers, classes, attendance]) if (result.error) throw result.error;
        const uniqueStudents = new Set((enrollments.data || []).map((row: any) => row.student_id)).size;
        const daily = (attendance.data || []).reduce((acc: Counts, row: any) => { if (row.status in acc) acc[row.status as keyof Counts] += 1; return acc; }, { ...initial });
        if (active) setCounts({ students: uniqueStudents, teachers: teachers.count || 0, classes: classes.count || 0, present: daily.present, absent: daily.absent, late: daily.late, excused: daily.excused });
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Imeshindikana kupakia takwimu za shule.'); }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, []);
  const tiles = [
    { label: 'Wanafunzi hai', value: counts.students, icon: GraduationCap, action: 'students', hint: 'Wanafunzi waliosajiliwa' },
    { label: 'Walimu', value: counts.teachers, icon: Users, action: 'teachers', hint: 'Orodha ya walimu' },
    { label: 'Madarasa', value: counts.classes, icon: BookOpen, action: 'classes', hint: 'Madarasa ya shule' },
    { label: 'Mahudhurio leo', value: counts.present + counts.absent + counts.late + counts.excused, icon: CalendarCheck, action: 'attendance', hint: 'Jumla ya kumbukumbu za leo' },
  ];
  return <div style={{ display: 'grid', gap: 18 }}>
    <section style={{ ...card, background: '#f3f8fc' }}>
      <p style={{ margin: 0, color: '#64748b', fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>DASHBOARD YA MWALIMU MKUU</p>
      <h2 style={{ margin: '8px 0', color: '#173b5e' }}>Karibu {displayName || 'Mwalimu Mkuu'}</h2>
      <p style={{ margin: 0, color: '#64748b' }}>Muhtasari wa taaluma, wanafunzi, walimu na shughuli za kila siku za shule.</p>
    </section>
    {error && <div role="alert" style={{ background: '#fff1f0', color: '#b42318', padding: 14, borderRadius: 10 }}>{error}<button type="button" onClick={() => window.location.reload()} style={{ marginLeft: 10 }}>Jaribu tena</button></div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(165px,1fr))', gap: 14 }}>
      {tiles.map(item => <button key={item.label} onClick={() => onNavigate(item.action)} style={{ ...card, textAlign: 'left', cursor: 'pointer', color: '#173b5e' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}><span>{item.label}</span><item.icon size={21}/></div>
        <strong style={{ display: 'block', fontSize: 30, marginTop: 12 }}>{loading ? '…' : item.value.toLocaleString()}</strong>
        <small style={{ color: '#64748b' }}>{item.hint}</small>
      </button>)}
    </div>
    <section style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 14 }}><ClipboardList color="#173b5e"/><h3 style={{ margin: 0, color: '#173b5e' }}>Muhtasari wa mahudhurio ya leo</h3></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 12 }}>
        {[['Waliopo',counts.present],['Wasiokuwepo',counts.absent],['Waliochelewa',counts.late],['Wenye ruhusa',counts.excused]].map(([label,value]) => <div key={label} style={{ background: '#f8fafc', borderRadius: 10, padding: 12 }}><small style={{ color: '#64748b' }}>{label}</small><strong style={{ display: 'block', fontSize: 23, color: '#173b5e' }}>{loading ? '…' : value}</strong></div>)}
      </div>
      <button type="button" onClick={() => onNavigate('attendance')} style={{ marginTop: 14, border: 0, borderRadius: 9, background: '#173b5e', color: '#fff', padding: '11px 16px', fontWeight: 700 }}>Fungua mahudhurio</button>
    </section>
    <section style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div><h3 style={{ margin: '0 0 5px', color: '#173b5e' }}>Ripoti za ada</h3><p style={{ margin: 0, color: '#64748b' }}>Angalia muhtasari wa ada bila kurekodi au kubadilisha malipo.</p></div>
      <button type="button" onClick={() => onNavigate('fees')} style={{ border: 0, borderRadius: 9, background: '#eaf2f8', color: '#173b5e', padding: '11px 16px', fontWeight: 700 }}><Wallet size={16} style={{ verticalAlign: 'middle', marginRight: 6 }}/>Angalia ripoti</button>
    </section>
  </div>;
}
