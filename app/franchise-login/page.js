'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import AuthNav from '@/components/AuthNav';
import { Building2, Eye, EyeOff, Loader2 } from 'lucide-react';

export default function FranchiseLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMessage({ type: 'error', text: error.message });
      setLoading(false);
      return;
    }

    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('role, status')
      .eq('id', data.user.id)
      .single();

    if (profErr || !profile || profile.role !== 'franchise') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: 'This account is not registered as a Franchise Partner.' });
      setLoading(false);
      return;
    }

    if (profile.status === 'pending') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: 'Your Franchise account is pending Admin approval.' });
      setLoading(false);
      return;
    }

    if (profile.status === 'blocked' || profile.status === 'rejected') {
      await supabase.auth.signOut();
      setMessage({ type: 'error', text: `Account ${profile.status}. Please contact Admin (info@adongo.store).` });
      setLoading(false);
      return;
    }

    router.push('/franchise-dashboard');
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setMessage({ type: 'error', text: 'Please enter your Email first.' });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/franchise-login`,
    });
    setLoading(false);
    setMessage(
      error
        ? { type: 'error', text: error.message }
        : { type: 'success', text: 'Password reset link sent to your email.' }
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <AuthNav title="Franchise Login" />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-slate-900 border border-sky-500/40 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-6 h-6 text-sky-400" />
            <h1 className="text-2xl font-extrabold text-sky-400">Franchise Login</h1>
          </div>
          <p className="text-xs text-slate-400 mb-6">Login only for approved ADONGO Franchise Partners</p>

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
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:border-sky-400 outline-none"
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
                  className="w-full px-3 py-2.5 pr-10 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:border-sky-400 outline-none"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Login as Franchise
            </button>
          </form>

          <div className="mt-4 text-right">
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-xs text-sky-400 hover:underline cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}