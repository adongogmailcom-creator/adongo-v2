'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import AuthNav from '@/components/AuthNav';
import { Turnstile } from '@marsidev/react-turnstile';
import {
  Building2,
  UserCheck,
  Eye,
  EyeOff,
  FileText,
  X,
  CheckCircle2,
  Loader2,
  KeyRound,
  ArrowLeft,
  Home,
  RefreshCw,
} from 'lucide-react';

export default function SignUpPage() {
  const turnstileRef = useRef(null);
  const [role, setRole] = useState('franchise'); // 'franchise' | 'client'
  const [step, setStep] = useState('form'); // 'form' | 'otp' | 'done'
  const [showPass, setShowPass] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [otp, setOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [resending, setResending] = useState(false);

  // Common + Role-specific fields (campaign_days default '7' removed)
  const [formData, setFormData] = useState({
    full_name: '',
    business_name: '',
    shop_category: '',
    mobile: '',
    email: '',
    city: '',
    requested_devices: 5,
    requested_km: 10,
    campaign_days: '',
    password: '',
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRole = params.get('role');
    if (urlRole === 'client' || urlRole === 'franchise') {
      setRole(urlRole);
    }
  }, []);

  // Resend OTP Countdown Timer
  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setTimeout(() => {
      setResendTimer((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendTimer]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'mobile') {
      const digitsOnly = value.replace(/\D/g, '').slice(0, 10);
      setFormData((prev) => ({ ...prev, mobile: digitsOnly }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleRoleSwitch = (newRole) => {
    setRole(newRole);
    setTermsAccepted(false);
    setMessage({ type: '', text: '' });
  };

  // OTP स्क्रीन से वापस फॉर्म पर लौटने के लिए
  const handleBackToForm = () => {
    setStep('form');
    setOtp('');
    setCaptchaToken('');
    setMessage({ type: '', text: '' });
  };

  // Step 1: Send 6-Digit Email OTP via Supabase Auth
  const handleSendOtp = async (e) => {
    e.preventDefault();

    const cleanMobile = formData.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      setMessage({ type: 'error', text: 'Please enter a valid 10-digit Mobile Number (WhatsApp).' });
      return;
    }

    if (role === 'client' && !formData.campaign_days) {
      setMessage({ type: 'error', text: 'Please select Campaign Duration (Days).' });
      return;
    }

    if (!termsAccepted) {
      setMessage({ type: 'error', text: 'Please read and accept the Terms & Conditions first.' });
      return;
    }

    if (!captchaToken) {
      setMessage({ type: 'error', text: 'Please complete the security captcha verification first.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    const { error } = await supabase.auth.signUp({
      email: formData.email.trim(),
      password: formData.password,
      options: {
        captchaToken,
        data: {
          role,
          full_name: formData.full_name.trim(),
          mobile: cleanMobile,
        },
      },
    });

    setLoading(false);

    if (error) {
      setMessage({ type: 'error', text: error.message });
      setCaptchaToken('');
      turnstileRef.current?.reset();
      return;
    }

    setStep('otp');
    setResendTimer(60);
    setMessage({
      type: 'success',
      text: `6-digit OTP has been sent to ${formData.email}. Please check your Inbox / Spam folder.`,
    });
  };

  // Resend 6-Digit Email OTP (Franchise & Client दोनों के लिए)
  const handleResendOtp = async () => {
    if (resendTimer > 0 || resending) return;

    setResending(true);
    setMessage({ type: '', text: '' });

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: formData.email.trim(),
    });

    setResending(false);

    if (error) {
      setMessage({ type: 'error', text: `OTP resend failed: ${error.message}` });
      return;
    }

    setResendTimer(60);
    setMessage({
      type: 'success',
      text: `New 6-digit OTP has been resent to ${formData.email}. Please check your Inbox / Spam folder.`,
    });
  };

  // Step 2: Verify 6-Digit OTP and Save Profile with status='pending'
  const handleVerifyOtp = async (e) => {
    e.preventDefault();

    const cleanMobile = formData.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      setMessage({ type: 'error', text: 'Valid 10-digit Mobile Number is mandatory.' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    const { data, error } = await supabase.auth.verifyOtp({
      email: formData.email.trim(),
      token: otp.trim(),
      type: 'signup',
    });

    if (error) {
      setMessage({ type: 'error', text: error.message });
      setLoading(false);
      return;
    }

    const userId = data?.user?.id;
    if (!userId) {
      setMessage({ type: 'error', text: 'Verification succeeded, but User ID not found.' });
      setLoading(false);
      return;
    }

    const profilePayload = {
      id: userId,
      role,
      full_name: formData.full_name.trim(),
      business_name: role === 'client' ? formData.business_name.trim() : null,
      shop_category: role === 'client' ? formData.shop_category.trim() : null,
      mobile: cleanMobile,
      email: formData.email.trim(),
      city: formData.city.trim(),
      requested_devices: Number(formData.requested_devices) || 1,
      approved_devices: 0,
      requested_km: role === 'franchise' ? Number(formData.requested_km) || 0 : 0,
      approved_km: 0,
      campaign_days: role === 'client' ? Number(formData.campaign_days) || null : null,
      terms_accepted: true,
      status: 'pending',
    };

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(profilePayload, { onConflict: 'id' });

    if (profileError) {
      setMessage({ type: 'error', text: `Profile save failed: ${profileError.message}` });
      setLoading(false);
      return;
    }

    // Sign out immediately because account is pending approval
    await supabase.auth.signOut();
    setLoading(false);
    setStep('done');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <AuthNav
        title="New Registration / Sign Up"
        onBack={step === 'otp' ? handleBackToForm : undefined}
      />

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          {/* Role Switcher */}
          {step === 'form' && (
            <div className="grid grid-cols-2 gap-3 mb-6">
              <button
                type="button"
                onClick={() => handleRoleSwitch('franchise')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm border transition cursor-pointer ${
                  role === 'franchise'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Franchise Sign Up
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('client')}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm border transition cursor-pointer ${
                  role === 'client'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                Client Sign Up
              </button>
            </div>
          )}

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

          {/* STEP 1: REGISTRATION FORM */}
          {step === 'form' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <h1 className="text-xl font-extrabold">
                {role === 'franchise' ? 'Franchise Partner Registration' : 'Client / Advertiser Registration'}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {role === 'franchise' ? 'Full Name *' : 'Owner / Contact Name *'}
                  </label>
                  <input
                    type="text"
                    name="full_name"
                    required
                    value={formData.full_name}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Mobile Number (10 Digits WhatsApp) *</label>
                  <input
                    type="tel"
                    name="mobile"
                    required
                    maxLength={10}
                    pattern="[0-9]{10}"
                    title="Please enter a valid 10-digit mobile number"
                    placeholder="10-digit number"
                    value={formData.mobile}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                {role === 'client' && (
                  <>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Shop / Business Name *</label>
                      <input
                        type="text"
                        name="business_name"
                        required
                        value={formData.business_name}
                        onChange={handleChange}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Shop Category *</label>
                      <input
                        type="text"
                        name="shop_category"
                        required
                        placeholder="e.g. Jewellery, Coaching, Clinic"
                        value={formData.shop_category}
                        onChange={handleChange}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Email ID (for 6-Digit OTP) *</label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">City *</label>
                  <input
                    type="text"
                    name="city"
                    required
                    placeholder="e.g. Ujjain"
                    value={formData.city}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Requested Devices *</label>
                  <input
                    type="number"
                    min="1"
                    name="requested_devices"
                    required
                    value={formData.requested_devices}
                    onChange={handleChange}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                  />
                </div>

                {role === 'franchise' ? (
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Requested Area (KM) *</label>
                    <input
                      type="number"
                      min="1"
                      name="requested_km"
                      required
                      value={formData.requested_km}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Campaign Duration (Days) *</label>
                    <select
                      name="campaign_days"
                      required
                      value={formData.campaign_days}
                      onChange={handleChange}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
                    >
                      <option value="">Select Duration (Days)</option>
                      {[7, 14, 21, 28, 35, 42, 56, 84, 182, 364].map((d) => (
                        <option key={d} value={d}>
                          {d} Days
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Password *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    required
                    minLength={6}
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 pr-10 rounded-lg bg-slate-950 border border-slate-700 text-sm outline-none focus:border-emerald-400"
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

              {/* Mandatory Bilingual Terms Checkbox */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-2.5">
                <input
                  id="terms"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-emerald-500 cursor-pointer"
                />
                <label htmlFor="terms" className="text-xs text-slate-300 leading-relaxed">
                  I agree to{' '}
                  <button
                    type="button"
                    onClick={() => setShowTermsModal(true)}
                    className="text-emerald-400 font-bold underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    ADONGO {role === 'franchise' ? 'Franchise' : 'Client'} Terms &amp; Conditions (English + हिन्दी)
                  </button>
                </label>
              </div>

              {/* Cloudflare Turnstile Captcha */}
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
                disabled={!termsAccepted || !captchaToken || loading}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Send 6-Digit Email OTP
              </button>
            </form>
          )}

          {/* STEP 2: 6-DIGIT OTP VERIFICATION */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4 text-center">
              {/* Back to Form और Home बटन */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <button
                  type="button"
                  onClick={handleBackToForm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Form
                </button>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 transition"
                >
                  <Home className="w-3.5 h-3.5" />
                  Home
                </Link>
              </div>

              <KeyRound className="w-12 h-12 text-emerald-400 mx-auto" />
              <h2 className="text-xl font-extrabold">
                Verify 6-Digit Email OTP ({role === 'franchise' ? 'Franchise' : 'Client'})
              </h2>
              <p className="text-xs text-slate-400">
                Enter the 6-digit OTP sent to <strong className="text-white">{formData.email}</strong>
              </p>

              <input
                type="text"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="w-full text-center tracking-[0.5em] text-2xl font-bold px-4 py-3 rounded-xl bg-slate-950 border border-emerald-500/50 outline-none"
              />

              <button
                type="submit"
                disabled={loading || otp.length < 6}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Verify OTP &amp; Submit Registration
              </button>

              {/* Resend OTP बटन */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0 || resending}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                  {resending
                    ? 'Sending OTP...'
                    : resendTimer > 0
                    ? `Resend OTP in ${resendTimer}s`
                    : "Didn't receive OTP? Resend OTP"}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: SUCCESS / PENDING APPROVAL */}
          {step === 'done' && (
            <div className="text-center py-6 space-y-4">
              <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
              <h2 className="text-2xl font-extrabold text-emerald-400">Registration Submitted!</h2>
              <p className="text-sm text-slate-300">
                {role === 'franchise'
                  ? 'Your Franchise request has been sent to ADONGO Super Admin for Approval. You can log in once approved.'
                  : `Your Client request has been sent to the ${formData.city} Franchise Partner for Approval. You can log in once approved.`}
              </p>
              <Link
                href="/"
                className="inline-block px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm"
              >
                Back to Home
              </Link>
            </div>
          )}
        </div>
      </main>

      {/* BILINGUAL TERMS & CONDITIONS MODAL (ENGLISH FIRST, THEN HINDI) */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <h3 className="font-bold text-base text-emerald-400">
                ADONGO {role === 'franchise' ? 'Franchise Partner' : 'Client / Advertiser'} — Terms &amp; Conditions
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {role === 'franchise' ? (
                <>
                  <div>
                    <h4 className="font-bold text-white mb-2 uppercase">English</h4>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li><strong>Super Admin Supreme Broadcasting Rights (All-India &amp; City-Wise):</strong> ADONGO Digital Advertisement (Super Admin) retains absolute, unrestricted, and overriding authority to broadcast national or direct advertisements across All India or any specific City on all active tablet devices. The Franchise Partner shall not block, pause, remove, or object to Super Admin campaigns under any circumstances.</li>
                      <li><strong>Timely Fee Payment &amp; License Renewal:</strong> The Franchise Partner agrees to pay all onboarding, device allocation, and periodic renewal fees strictly within the stipulated due dates set by ADONGO.</li>
                      <li><strong>Immediate Account &amp; Device Block on Non-Payment:</strong> In the event of delayed or non-payment of renewal or operational dues, ADONGO Super Admin reserves the full right to immediately Block the Franchise account and freeze all connected tablet devices without prior notice.</li>
                      <li><strong>Permanent Deletion &amp; Fresh Re-Registration Fee:</strong> If outstanding dues remain unpaid beyond the grace period after blocking, the Franchise license, territory rights, and all associated data will be permanently Deleted from the system. To rejoin the network, the applicant must apply for a New Registration and pay the full registration fee separately.</li>
                      <li><strong>Kiosk Hardware &amp; Data Integrity:</strong> The Franchise Partner must ensure that all registered vehicle tablets operate exclusively on the official ADONGO Kiosk Player App with zero tampering of GPS, battery, or playback logs.</li>
                    </ol>
                  </div>
                  <hr className="border-slate-800" />
                  <div>
                    <h4 className="font-bold text-amber-400 mb-2">हिन्दी (HINDI)</h4>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li><strong>Super Admin का सर्वोच्च अधिकार (All-India &amp; City-Wise Ads):</strong> ADONGO Digital Advertisement (Super Admin) के पास पूरे भारत (All India) या किसी भी चुनी हुई सिटी (City-Wise) के सभी सक्रिय टैबलेट डिवाइसों पर अपने नेशनल या डायरेक्ट विज्ञापन चलाने का पूर्ण और निर्बाध अधिकार रहेगा। फ्रेंचाइजी इस पर किसी प्रकार की रोक, आपत्ति या बाधा नहीं लगा सकेगी।</li>
                      <li><strong>समय पर पेमेंट और रिन्यूअल:</strong> फ्रेंचाइजी को कंपनी द्वारा तय शुल्क और मासिक/पैकेज रिन्यूअल का भुगतान निर्धारित समय सीमा के भीतर करना अनिवार्य होगा।</li>
                      <li><strong>पेमेंट न करने पर तुरंत ब्लॉक:</strong> समय पर पेमेंट या रिन्यूअल न होने की स्थिति में Super Admin को बिना किसी पूर्व सूचना के फ्रेंचाइजी का अकाउंट और उसके सभी कनेक्टेड डिवाइसों को तुरंत Block (ठप) करने का पूर्ण अधिकार होगा।</li>
                      <li><strong>अधिक देरी पर स्थायी डिलीट और नया रजिस्ट्रेशन शुल्क:</strong> यदि ब्लॉक होने के बाद भी निर्धारित दिनों के भीतर बकाया भुगतान नहीं किया जाता है, तो फ्रेंचाइजी का लाइसेंस और पूरा डेटा सिस्टम से स्थायी रूप से Delete कर दिया जाएगा। दोबारा जुड़ने के लिए फ्रेंचाइजी को शुरू से नया रजिस्ट्रेशन (New Registration) कराना होगा और उसका पूरा नया शुल्क अलग से देना होगा।</li>
                      <li><strong>डिवाइस सुरक्षा और Kiosk नियम:</strong> फ्रेंचाइजी यह सुनिश्चित करेगी कि सभी वाहनों में लगे टैबलेट केवल ADONGO Kiosk App पर ही चलें और डिवाइस या लोकेशन डेटा से कोई छेड़छाड़ न हो।</li>
                    </ol>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <h4 className="font-bold text-white mb-2 uppercase">English</h4>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li><strong>Advertisement Content Standards &amp; Sole Legal Liability:</strong> All videos uploaded by the Client must be decent, truthful, and fully compliant with Indian laws and advertising standards. No obscene, adult, offensive, defamatory, misleading, or illegal content is permitted. In the event of any legal objection, government notice, police complaint, or third-party dispute arising from an advertisement, the Client alone shall bear 100% legal and financial responsibility—ADONGO Digital Advertisement and its Franchise Partners shall bear zero liability.</li>
                      <li><strong>Immediate Block or Deletion on Non-Payment:</strong> If the Client fails to pay the agreed campaign package fee on time, ADONGO or the Franchise Partner holds the immediate right to Block / Unpublish or permanently Delete the advertisement video from the system without prior notice.</li>
                      <li><strong>Package Duration &amp; Strict No-Refund Policy:</strong> Advertisements automatically unpublish upon completion of the selected package duration (in multiples of 7 days). No refunds shall be issued once a campaign is activated or if a video is blocked/deleted due to policy or legal violations.</li>
                      <li><strong>Right to Reject or Remove:</strong> ADONGO management reserves the sole and final right to reject, unpublish, or remove any video that violates platform policies at any time.</li>
                    </ol>
                  </div>
                  <hr className="border-slate-800" />
                  <div>
                    <h4 className="font-bold text-amber-400 mb-2">हिन्दी (HINDI)</h4>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li><strong>विज्ञापन सामग्री और पूर्ण कानूनी जिम्मेदारी:</strong> क्लाइंट द्वारा अपलोड किया जाने वाला वीडियो पूरी तरह शालीन, सत्य और भारतीय कानून के अनुरूप होना चाहिए। वीडियो में किसी भी प्रकार की अश्लील (Obscene/Adult), भड़काऊ, भ्रामक या गैर-कानूनी सामग्री नहीं होनी चाहिए। यदि किसी विज्ञापन से कोई कानूनी आपत्ति, शिकायत या विवाद उत्पन्न होता है, तो उसका पूर्ण रूप से जिम्मेदार केवल और केवल स्वयं क्लाइंट ही रहेगा — ADONGO या फ्रेंचाइजी की कोई जिम्मेदारी नहीं होगी।</li>
                      <li><strong>पेमेंट न करने पर ब्लॉक या डिलीट:</strong> क्लाइंट द्वारा तय पैकेज शुल्क का भुगतान समय पर न करने की स्थिति में ADONGO या फ्रेंचाइजी को बिना किसी पूर्व सूचना के उसके विज्ञापन वीडियो को तुरंत Block / Unpublish करने या सिस्टम से स्थायी रूप से Delete करने का पूर्ण अधिकार रहेगा।</li>
                      <li><strong>पैकेज समाप्ति और नो-रिफंड नीति:</strong> पैकेज की अवधि (7-दिन के गुणांक) समाप्त होते ही विज्ञापन स्वतः बंद हो जाएगा। एक बार पैकेज चालू होने या नियम उल्लंघन के कारण वीडियो ब्लॉक/डिलीट होने पर कोई शुल्क वापस (Refund) नहीं किया जाएगा।</li>
                      <li><strong>विज्ञापन स्वीकृति का अधिकार:</strong> किसी भी आपत्तिजनक या नियम विरुद्ध वीडियो को अस्वीकार (Reject) करने या तुरंत हटाने का अंतिम अधिकार ADONGO प्रबंधन के पास सुरक्षित रहेगा।</li>
                    </ol>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setTermsAccepted(true);
                  setShowTermsModal(false);
                }}
                className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs cursor-pointer"
              >
                I Read &amp; Agree
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}