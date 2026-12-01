import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

type School = { id:string; school_name:string; email?:string|null; phone?:string|null; address?:string|null };
type Branding = { logo_path:string|null; letterhead_path:string|null };

export default function DashboardSchoolLetterhead({ isSuperAdmin=false, children, onSchoolChange }:{isSuperAdmin?:boolean; children:ReactNode; onSchoolChange?:(schoolId:string)=>void}) {
  const [schools,setSchools]=useState<School[]>([]);
  const [schoolId,setSchoolId]=useState('');
  const [school,setSchool]=useState<School|null>(null);
  const [branding,setBranding]=useState<Branding|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const publicUrl=(path:string|null|undefined)=>path&&supabase?supabase.storage.from('school-branding').getPublicUrl(path).data.publicUrl:'';

  useEffect(()=>{
    let cancelled=false;
    async function loadSchool(){
      if(!supabase){setLoading(false);setError('Supabase haijaunganishwa.');return;}
      setLoading(true);setError('');
      try {
        if(isSuperAdmin){
          const {data,error}=await supabase.from('schools').select('id,school_name,email,phone,address').order('school_name');
          if(error)throw error;
          const rows=(data||[]) as School[];
          if(!cancelled){setSchools(rows);setSchoolId('');setSchool(null);setBranding(null);setLoading(false);onSchoolChange?.('');}
        } else {
          const {data,error}=await supabase.rpc('get_my_school_for_branding');
          if(error)throw error;
          const own=(Array.isArray(data)?data[0]:data) as School|null;
          if(!own?.id)throw new Error('Akaunti hii haijaunganishwa na shule.');
          if(!cancelled){setSchool(own);setSchoolId(own.id);}
        }
      } catch(e){if(!cancelled)setError(e instanceof Error?e.message:'Imeshindikana kusoma taarifa za shule.');}
      finally{if(!cancelled)setLoading(false);}
    }
    void loadSchool();
    return()=>{cancelled=true;};
  },[isSuperAdmin]);

  useEffect(()=>{
    let cancelled=false;
    async function loadBranding(){
      if(!supabase||!schoolId){if(isSuperAdmin){setSchool(null);setBranding(null);setLoading(false);}return;}
      setLoading(true);
      try {
        const [schoolResult,brandingResult]=await Promise.all([
          isSuperAdmin
            ? supabase.from('schools').select('id,school_name,email,phone,address').eq('id',schoolId).maybeSingle()
            : Promise.resolve({data:school,error:null} as any),
          supabase.from('school_branding').select('logo_path,letterhead_path').eq('school_id',schoolId).maybeSingle()
        ]);
        if(schoolResult.error)throw schoolResult.error;
        if(brandingResult.error)throw brandingResult.error;
        if(!cancelled){setSchool((schoolResult.data as School|null)||null);setBranding((brandingResult.data as Branding|null)||null);setError('');}
      } catch(e){if(!cancelled)setError(e instanceof Error?e.message:'Imeshindikana kupakia Letterhead.');}
      finally{if(!cancelled)setLoading(false);}
    }
    void loadBranding();
    return()=>{cancelled=true;};
  },[schoolId,isSuperAdmin]);

  if(loading&&!school&&!isSuperAdmin)return <section className="panel" style={{marginBottom:18,padding:18}}>Inapakia Letterhead ya shule...</section>;
  if(error)return <section className="panel" role="status" style={{marginBottom:18,padding:16,color:'#64748b'}}>Letterhead: {error}</section>;
  if(!school&&!isSuperAdmin)return null;

  const hasSelectedSchool=!isSuperAdmin||Boolean(schoolId&&school);
  const letterheadUrl=hasSelectedSchool?publicUrl(branding?.letterhead_path):'';
  const logoUrl=publicUrl(branding?.logo_path);
  return <section aria-label="Letterhead na muhtasari wa shule" style={{position:'relative',overflow:'hidden',backgroundColor:'#fff',border:'1px solid #e2e8f0',borderRadius:16,padding:letterheadUrl?'clamp(150px, 23vw, 190px) clamp(12px,2.5vw,20px) 28px':'clamp(12px,2.5vw,20px)',marginBottom:20,boxShadow:'0 1px 3px rgba(15,23,42,.04)'}}>
    {letterheadUrl&&<img src={letterheadUrl} alt="Letterhead ya shule" style={{position:'absolute',top:0,left:0,width:'100%',height:'clamp(150px, 23vw, 190px)',objectFit:'cover',objectPosition:'top center',zIndex:0}} />}
    {isSuperAdmin&&<label style={{display:'grid',gap:6,marginBottom:12,color:'#475569',fontWeight:650}}>Chagua shule kuona Letterhead yake
      <select value={schoolId} onChange={e=>{const next=e.target.value;setSchoolId(next);setSchool(null);setBranding(null);setError('');onSchoolChange?.(next);}} style={{width:'100%',padding:11,border:'1px solid #cbd5e1',borderRadius:9,background:'#fff'}}>
        <option value="">Chagua shule</option>{schools.map(item=><option key={item.id} value={item.id}>{item.school_name}</option>)}
      </select>
    </label>}
    {isSuperAdmin&&!schoolId?null:loading?<p className="muted">Inapakia Letterhead...</p>:!letterheadUrl?
      <div style={{display:'flex',alignItems:'center',gap:14,minWidth:0}}>
        {logoUrl&&<img src={logoUrl} alt="Nembo ya shule" style={{width:68,height:68,objectFit:'contain',flexShrink:0}}/>}
        <div style={{minWidth:0}}>
          <h2 style={{margin:'0 0 6px',color:'#173b5e',fontSize:'clamp(18px,3vw,25px)'}}>{school?.school_name||''}</h2>
          <p style={{margin:0,color:'#64748b',fontSize:13}}>{[school?.address,school?.phone,school?.email].filter(Boolean).join(' • ')||''}</p>
        </div>
      </div>:null}
    {(!isSuperAdmin||Boolean(schoolId))&&<div style={{position:'relative',zIndex:1}}>{children}</div>}
  </section>;
}
