'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
// ध्यान दें: नीचे वाली लाइन में अपने lib फोल्डर की फाइल का सही नाम रखें (जैसे supabase या supabaseClient)
import { supabase } from '@/lib/supabase';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (password.length < 6) {
      setError('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }

    if (password !== confirmPassword) {
      setError('दोनों पासवर्ड मेल नहीं खा रहे हैं।');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({
      password: password,
    });
    setLoading(false);

    if (error) {
      setError(error.message);
    } else {
      setMessage('पासवर्ड सफलतापूर्वक बदल गया है! अब आप लॉगिन कर सकते हैं।');
      setTimeout(() => {
        router.push('/');
      }, 2000);
    }
  };

  return (
    <div style={{ maxWidth: '400px', margin: '80px auto', padding: '24px', border: '1px solid #ddd', borderRadius: '8px' }}>
      <h2 style={{ marginBottom: '16px', fontSize: '22px', fontWeight: 'bold' }}>नया पासवर्ड सेट करें</h2>
      
      <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <input
          type="password"
          placeholder="नया पासवर्ड लिखें"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{ padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
        />
        <input
          type="password"
          placeholder="नया पासवर्ड दोबारा लिखें"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          style={{ padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{ padding: '10px', backgroundColor: '#000', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
        >
          {loading ? 'सेव हो रहा है...' : 'पासवर्ड अपडेट करें'}
        </button>
      </form>

      {error && <p style={{ color: 'red', marginTop: '12px' }}>{error}</p>}
      {message && <p style={{ color: 'green', marginTop: '12px' }}>{message}</p>}
    </div>
  );
}