import { useEffect, useState } from 'react';
import { BookOpen, CalendarCheck, ClipboardList, GraduationCap, Users, Wallet, UserRound } from 'lucide-react';
import { supabase } from './supabase';

type Summary = { school: string; students: number; teachers: number; classes: number; staff: number; present: number; absent: number; late: number; excused: number };
const empty: Summary = { school: 'Shule yangu', students: 0, teachers: 0, classes: 0, staff: 0, present: 0, absent: 0, late: 0, excused: 0 };
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18, minWidth: 0 };
const fmt = (n: number) => n.toLocaleString('sw-TZ');
export default function DirectorDashboard({ displayName, onNavigate }: { displayName: string; onNavigate: (section: string) => void }) {
 const [data,setData]=useState(empty); const [loading,setLoading]=useState(true); const [error,setError]=useState('');
 useEffect(()=>{ let active=true; async function load(){ setLoading(true); setError(''); try {
  const {data: schoolRows,error: schoolError}=await supabase!.rpc('get_my_school_for_staff');
  if(schoolError) throw schoolError; const school=Array.isArray(schoolRows)?schoolRows[0]:schoolRows;
  if(!school?.id) throw new Error('Akaunti hii haijaunganishwa na shule. Wasiliana na Super Admin.');
  const today=new Date().toLocaleDateString('en-CA');
  const [students,teachers,classes,staff,attendance]=await Promise.all([
   supabase!.from('students').select('id',{count:'exact',head:true}).eq('school_id',school.id),
   supabase!.from('teachers').select('id',{count:'exact',head:true}).eq('school_id',school.id),
   supabase!.from('classes').select('id',{count:'exact',head:true}).eq('school_id',school.id),
   supabase!.from('school_staff_directory').select('id',{count:'exact',head:true}).eq('school_id',school.id),
   supabase!.from('attendance_records').select('status').eq('school_id',school.id).eq('attendance_date',today)
  ]);
  for(const q of [students,teachers,classes,staff,attendance]) if(q.error) throw q.error;
  const daily=(attendance.data||[]).reduce((a:any,r:any)=>{if(r.status in a)a[r.status]++;return a;},{present:0,absent:0,late:0,excused:0});
  if(active)setData({school:school.school_name||'Shule yangu',students:students.count||0,teachers:teachers.count||0,classes:classes.count||0,staff:staff.count||0,...daily});
 }catch(e){if(active)setError(e instanceof Error?e.message:'Imeshindikana kupakia takwimu za shule.');}finally{if(active)setLoading(false);}}
 void load(); return()=>{active=false};},[]);
 const tiles=[
  {label:'Wanafunzi',value:data.students,icon:GraduationCap,action:'students',hint:'Wanafunzi wa shule hii'},
  {label:'Walimu',value:data.teachers,icon:Users,action:'teachers',hint:'Walimu wa shule hii'},
  {label:'Madarasa',value:data.classes,icon:BookOpen,action:'classes',hint:'Madarasa ya shule hii'},
  {label:'Watumishi',value:data.staff,icon:UserRound,action:'staff-directory',hint:'Watumishi wa shule hii'},
 ];
 return <div style={{display:'grid',gap:18}}>
  <section style={{...card,background:'#f3f8fc'}}><p style={{margin:0,color:'#64748b',fontSize:12,fontWeight:800,letterSpacing:1}}>DASHBOARD YA DIRECTOR</p><h2 style={{margin:'8px 0',color:'#173b5e'}}>Karibu {displayName||'Director'}</h2><p style={{margin:0,color:'#64748b'}}>{data.school} · Muhtasari wa usimamizi wa shule yako</p></section>
  {error&&<div role="alert" style={{background:'#fff1f0',color:'#b42318',padding:14,borderRadius:10}}>{error}</div>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>
   {tiles.map(x=><button key={x.label} onClick={()=>onNavigate(x.action)} style={{...card,padding:14,textAlign:'left',cursor:'pointer',color:'#173b5e',minHeight:128,display:'flex',flexDirection:'column',justifyContent:'space-between'}}><div style={{display:'flex',justifyContent:'space-between',color:'#64748b'}}><span>{x.label}</span><x.icon size={21}/></div><strong style={{display:'block',fontSize:30,marginTop:12}}>{loading?'…':fmt(x.value)}</strong><small style={{color:'#64748b'}}>{x.hint}</small></button>)}
  </div>
  <section style={card}><div style={{display:'flex',alignItems:'center',gap:9,marginBottom:14}}><CalendarCheck color="#173b5e"/><h3 style={{margin:0,color:'#173b5e'}}>Mahudhurio ya leo</h3></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:12}}>{[['Waliopo',data.present],['Wasiokuwepo',data.absent],['Waliochelewa',data.late],['Wenye ruhusa',data.excused]].map(([label,value])=><div key={label} style={{background:'#f8fafc',borderRadius:10,padding:12}}><small style={{color:'#64748b'}}>{label}</small><strong style={{display:'block',fontSize:23,color:'#173b5e'}}>{loading?'…':fmt(Number(value))}</strong></div>)}</div>
   <button onClick={()=>onNavigate('attendance')} style={{marginTop:14,border:0,borderRadius:9,background:'#173b5e',color:'#fff',padding:'11px 16px',fontWeight:700}}>Fungua mahudhurio</button>
  </section>
  <section style={{...card,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><div><h3 style={{margin:'0 0 5px',color:'#173b5e'}}>Usimamizi wa fedha</h3><p style={{margin:0,color:'#64748b'}}>Angalia ada, malipo na taarifa za kifedha za shule yako.</p></div><button onClick={()=>onNavigate('fees')} style={{border:0,borderRadius:9,background:'#eaf2f8',color:'#173b5e',padding:'11px 16px',fontWeight:700}}><Wallet size={16} style={{verticalAlign:'middle',marginRight:6}}/>Fungua taarifa za ada</button></section>
 </div>;
}
