'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export default function DeviceControlPanel({ device, onUpdate }) {
  const [ownerName, setOwnerName] = useState(device?.owner_name || '');
  const [ownerPhone, setOwnerPhone] = useState(device?.owner_phone || device?.owner_contact || '');
  const [vehicleNumber, setVehicleNumber] = useState(device?.vehicle_number || device?.vehicle_no || '');
  const [volume, setVolume] = useState(device?.volume_level ?? 80);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setOwnerName(device?.owner_name || '');
    setOwnerPhone(device?.owner_phone || device?.owner_contact || '');
    setVehicleNumber(device?.vehicle_number || device?.vehicle_no || '');
    setVolume(device?.volume_level ?? 80);
    setStatusMsg('');
  }, [device]);

  if (!device) return null;

  // 1. ओनर की जानकारी सेव करना
  const handleSaveOwnerDetails = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg('');

    const cleanPhone = ownerPhone.trim();
    const cleanVehicle = vehicleNumber.trim().toUpperCase();

    const { error } = await supabase
      .from('devices')
      .update({
        owner_name: ownerName.trim(),
        owner_phone: cleanPhone,
        owner_contact: cleanPhone,
        vehicle_number: cleanVehicle,
        vehicle_no: cleanVehicle,
      })
      .eq('id', device.id);

    setLoading(false);
    if (error) {
      setStatusMsg(`Error: ${error.message}`);
    } else {
      setStatusMsg('ओनर की जानकारी सेव हो गई है!');
      if (onUpdate) onUpdate();
    }
  };

  // 2. वॉल्यूम अप / डाउन कंट्रोल (10% के स्टेप में)
  const handleVolumeChange = async (delta) => {
    const newVolume = Math.min(100, Math.max(0, volume + delta));
    setVolume(newVolume);
    setStatusMsg('वॉल्यूम अपडेट हो रहा है...');

    const { error } = await supabase
      .from('devices')
      .update({
        volume_level: newVolume,
        pending_command: 'SYNC_VOLUME',
        command_updated_at: new Date().toISOString(),
      })
      .eq('id', device.id);

    if (error) {
      setStatusMsg(`वॉल्यूम एरर: ${error.message}`);
    } else {
      setStatusMsg(`वॉल्यूम ${newVolume}% पर सेट किया गया`);
      if (onUpdate) onUpdate();
    }
  };

  // 3. रिमोट पावर कंट्रोल (Reboot / Shutdown)
  const handlePowerCommand = async (commandType) => {
    const actionLabel = commandType === 'SHUTDOWN' ? 'स्विच ऑफ (Power Off)' : 'रीस्टार्ट (Reboot)';
    const confirmed = window.confirm(
      `क्या आप वाकई इस टैबलेट (${vehicleNumber || device.device_code || device.id}) को ${actionLabel} करना चाहते हैं?`
    );

    if (!confirmed) return;

    setLoading(true);
    const { error } = await supabase
      .from('devices')
      .update({
        pending_command: commandType,
        command_updated_at: new Date().toISOString(),
      })
      .eq('id', device.id);

    setLoading(false);
    if (error) {
      setStatusMsg(`कमांड एरर: ${error.message}`);
    } else {
      setStatusMsg(`${actionLabel} कमांड भेज दी गई है।`);
      if (onUpdate) onUpdate();
    }
  };

  return (
    <div className="space-y-6 p-5 bg-slate-900 rounded-2xl border border-amber-500/40 text-white">
      {statusMsg && (
        <div className="p-3 text-xs font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/40 rounded-xl">
          {statusMsg}
        </div>
      )}

      {/* सेक्शन 1: ऑटो/ई-रिक्शा ओनर की जानकारी */}
      <form onSubmit={handleSaveOwnerDetails} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-amber-400">
              डिवाइस कंट्रोल व ओनर डिटेल ({device.device_code || vehicleNumber || 'Device'})
            </h3>
            <p className="text-xs text-slate-400">
              ऑटो मालिक का नाम, मोबाइल नंबर, वॉल्यूम और रिमोट पावर यहाँ से कंट्रोल करें
            </p>
          </div>
          {ownerPhone && (
            <div className="flex items-center gap-3">
              <a
                href={`tel:${ownerPhone}`}
                className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold hover:bg-sky-500/30"
              >
                📞 कॉल करें ({ownerPhone})
              </a>
              <a
                href={`https://wa.me/91${ownerPhone.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold hover:bg-emerald-500/30"
              >
                💬 WhatsApp
              </a>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">ओनर का नाम</label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="उदा. राजेश शर्मा"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">मोबाइल नंबर</label>
            <input
              type="tel"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              placeholder="उदा. 98260XXXXX"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">गाड़ी नंबर</label>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="उदा. MP13AN8930"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white uppercase"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-bold rounded-xl disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'सेव हो रहा है...' : 'डिटेल्स सेव करें'}
        </button>
      </form>

      {/* सेक्शन 2: वॉल्यूम और पावर कंट्रोल */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-800">
        {/* वॉल्यूम कंट्रोल */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-300">टैबलेट वॉल्यूम कंट्रोल</h4>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleVolumeChange(-10)}
              disabled={volume <= 0}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-bold rounded-xl disabled:opacity-40 cursor-pointer"
            >
              🔉 Volume -
            </button>

            <span className="text-lg font-extrabold text-amber-400 min-w-[56px] text-center">
              {volume}%
            </span>

            <button
              type="button"
              onClick={() => handleVolumeChange(10)}
              disabled={volume >= 100}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-bold rounded-xl disabled:opacity-40 cursor-pointer"
            >
              🔊 Volume +
            </button>
          </div>
        </div>

        {/* पावर अथॉरिटी (Reboot / Switch Off) */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-300">रिमोट पावर अथॉरिटी</h4>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handlePowerCommand('REBOOT')}
              disabled={loading}
              className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
            >
              🔄 Reboot टैबलेट
            </button>

            <button
              type="button"
              onClick={() => handlePowerCommand('SHUTDOWN')}
              disabled={loading}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
            >
              ⏻ Switch Off (बंद करें)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}