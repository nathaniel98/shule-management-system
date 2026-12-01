import { useState, type CSSProperties, type FormEvent } from 'react';
import { Camera, KeyRound, UserRound, X } from 'lucide-react';
import { supabase } from './supabase';

type Props = {
  session: any;
  displayName: string;
  role: string;
  isSuperAdmin: boolean;
  onClose: () => void;
};

const field: CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '12px 14px',
  border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 15,
};

export default function AccountProfile({ session, displayName, role, isSuperAdmin, onClose }: Props) {
  const [avatarUrl, setAvatarUrl] = useState<string>(session?.user?.user_metadata?.avatar_url || '');
  const [uploading, setUploading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function uploadPhoto(file?: File) {
    if (!file || !supabase || !session?.user?.id) return;
    if (!file.type.startsWith('image/')) { setError('Chagua picha yenye muundo wa JPG, PNG au WEBP.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Picha isizidi MB 5.'); return; }
    setUploading(true); setError(''); setMessage('');
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `${session.user.id}/profile-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('profile-photos').upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('profile-photos').getPublicUrl(path);
      const url = data.publicUrl;
      const { error: updateError } = await supabase.auth.updateUser({ data: { avatar_url: url } });
      if (updateError) throw updateError;
      setAvatarUrl(url); setMessage('Picha ya wasifu imehifadhiwa.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Imeshindikana kuhifadhi picha.');
    } finally { setUploading(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setError(''); setMessage('');
    if (newPassword.length < 8) { setError('Nenosiri jipya liwe na angalau herufi 8.'); return; }
    if (newPassword !== confirmPassword) { setError('Nenosiri jipya na uthibitisho havifanani.'); return; }
    setSavingPassword(true);
    try {
      const email = session.user.email;
      if (!currentPassword.trim()) {
        throw new Error('Ingiza nenosiri lako la sasa ili kuthibitisha mabadiliko.');
      }
      if (!email) {
        throw new Error('Akaunti hii haina njia ya kuthibitisha nenosiri la sasa. Wasiliana na msimamizi.');
      }
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (verifyError) throw new Error('Nenosiri la sasa si sahihi.');
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setMessage('Nenosiri limebadilishwa kikamilifu.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Imeshindikana kubadilisha nenosiri.');
    } finally { setSavingPassword(false); }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Wasifu wa akaunti" style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(15,23,42,.58)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14, overflowY: 'auto' }}>
      <section style={{ width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', background: '#fff', borderRadius: 18, padding: 20, boxShadow: '0 20px 60px rgba(0,0,0,.24)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 style={{ margin: 0, color: '#173b5e' }}>Wasifu wa akaunti</h2>
          <button type="button" onClick={onClose} aria-label="Funga" style={{ border: 0, background: '#eef2f6', borderRadius: 9, padding: 9 }}><X size={19} /></button>
        </div>
        {error && <div role="alert" style={{ marginTop: 14, padding: 11, borderRadius: 9, background: '#fff1f0', color: '#b42318', overflowWrap: 'anywhere' }}>{error}</div>}
        {message && <div role="status" style={{ marginTop: 14, padding: 11, borderRadius: 9, background: '#ecfdf3', color: '#16845b' }}>{message}</div>}
        <div style={{ display: 'grid', justifyItems: 'center', gap: 9, padding: '22px 0' }}>
          <div style={{ width: 104, height: 104, borderRadius: '50%', overflow: 'hidden', background: '#eaf1f7', display: 'grid', placeItems: 'center', color: '#173b5e', border: '3px solid #dbe7f1' }}>
            {avatarUrl ? <img src={avatarUrl} alt="Picha ya wasifu" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <UserRound size={42} />}
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#eaf1f7', color: '#173b5e', padding: '10px 14px', borderRadius: 9, fontWeight: 700, cursor: uploading ? 'wait' : 'pointer' }}>
            <Camera size={17} /> {uploading ? 'Inapakia picha...' : 'Badili picha'}
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={e => { void uploadPhoto(e.target.files?.[0]); e.currentTarget.value = ''; }} style={{ display: 'none' }} />
          </label>
          <small style={{ color: '#64748b' }}>JPG, PNG au WEBP · Isizidi MB 5</small>
        </div>
        <div style={{ background: '#f8fafc', borderRadius: 12, padding: 14, display: 'grid', gap: 5 }}>
          <strong>{displayName || 'Mtumiaji'}</strong>
          <span style={{ color: '#64748b', fontSize: 13 }}>{session.user.email || 'Akaunti ya namba ya simu'}</span>
          <span style={{ color: '#64748b', fontSize: 13 }}>{role}{isSuperAdmin ? ' · Super Admin' : ''}</span>
        </div>
        <form onSubmit={changePassword} style={{ display: 'grid', gap: 11, marginTop: 20 }}>
          <h3 style={{ margin: '0 0 2px', display: 'flex', alignItems: 'center', gap: 8, color: '#173b5e' }}><KeyRound size={18} /> Badilisha nenosiri</h3>
          <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 600 }}>Nenosiri la sasa *
            <input style={field} type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Ingiza nenosiri la sasa" />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 600 }}>Nenosiri jipya
            <input style={field} type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Angalau herufi 8" />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 600 }}>Rudia nenosiri jipya
            <input style={field} type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Thibitisha nenosiri jipya" />
          </label>
          <button type="submit" disabled={savingPassword} style={{ border: 0, borderRadius: 10, padding: 13, background: '#173b5e', color: '#fff', fontWeight: 700 }}>{savingPassword ? 'Inabadilisha...' : 'Hifadhi nenosiri jipya'}</button>
        </form>
      </section>
    </div>
  );
}
