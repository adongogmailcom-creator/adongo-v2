'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import AuthNav from '@/components/AuthNav';
import { UserCheck, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Turnstile } from '@marsidev/react-turnstile';

export default function ClientLoginPage() {
  const router = useRouter();
  const turnstileRef = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!captchaToken) {
      setMessage({ type: 'error', text: 'Please complete the security captcha first.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });

    if (error) {
      setMessage({ type: 'error', text: error.message });
      setLoading(false);
      setCaptchaToken('');
      turnstileRef.current?.reset();
      return;
    }

    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('role, status')
      .eq('id', data.user.id)
      .single();

    if (profErr || !profile || profile.role !== 'client') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: 'This account is not registered as a Client / Advertiser.' });
      setLoading(false);
      setCaptchaToken('');
      turnstileRef.current?.reset();
      return;
    }

    if (profile.status === 'pending') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: 'Your Client account is pending City Franchise approval.' });
      setLoading(false);
      setCaptchaToken('');
      turnstileRef.current?.reset();
      return;
    }

    if (profile.status === 'blocked' || profile.status === 'rejected') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: `Account ${profile.status}. Please contact your City Franchise.` });
      setLoading(false);
      setCaptchaToken('');
      turnstileRef.current?.reset();
      return;
    }

    router.push('/client-dashboard');
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setMessage({ type: 'error', text: 'Please enter your Email first.' });
      return;
    }
    if (!captchaToken) {
      setMessage({ type: 'error', text: 'Please verify the captcha before resetting password.' });
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
      captchaToken,
    });
    setLoading(false);
    setCaptchaToken('');
    turnstileRef.current?.reset();

    setMessage(
      error
        ? { type: 'error', text: error.message }
        : { type: 'success', text: 'Password reset link sent to your email.' }
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <AuthNav title="Client Login" />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-slate-900 border border-emerald-500/40 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-2 mb-1">
            <UserCheck className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl font-extrabold text-emerald-400">Client Login</h1>
          </div>
          <p className="text-xs text-slate-400 mb-6">Login only for approved ADONGO Advertisers</p>

          {message.text && (
            <div
              className={`mb-4 p-3 rounded-lg text-xs font-medium ${
                message.type === 'error'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              }`}
            >
              {message.text}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Email ID</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:border-emerald-400 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 pr-10 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:border-emerald-400 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-center pt-1">
              <Turnstile
                ref={turnstileRef}
                siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                onSuccess={(token) => setCaptchaToken(token)}
                onExpire={() => setCaptchaToken('')}
                onError={() => setCaptchaToken('')}
                options={{ theme: 'dark' }}
              />
            </div>

            <button
              type="submit"
              disabled={loading || !captchaToken}
              className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Login as Client
            </button>
          </form>

          <div className="mt-4 text-right">
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}