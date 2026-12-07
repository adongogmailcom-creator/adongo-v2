'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  QrCode,
  Lock,
  ShieldAlert,
  BatteryCharging,
  Battery,
  MapPin,
  Wifi,
  Settings,
  X,
  RefreshCw,
  Play,
  Pause,
  CheckCircle2,
  Home,
} from 'lucide-react';

// Haversine formula: distance in meters between two GPS points
function getDistanceMeters(lat1, lon1, lat2, lon2) {
  if (
    lat1 === null ||
    lon1 === null ||
    lat2 === null ||
    lon2 === null ||
    lat1 === undefined ||
    lon1 === undefined ||
    lat2 === undefined ||
    lon2 === undefined
  ) {
    return Infinity;
  }
  const R = 6371000;
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function KioskPlayerPage() {
  // 1. Pairing & Device State
  const [deviceCodeInput, setDeviceCodeInput] = useState('');
  const [activeDevice, setActiveDevice] = useState(null);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [pairingError, setPairingError] = useState('');
  const [loading, setLoading] = useState(false);

  // 2. Playlist & Playback State
  const [playlist, setPlaylist] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [geoTriggeredTag, setGeoTriggeredTag] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);

  // 3. Hardware / Charging / GPS State
  const [isCharging, setIsCharging] = useState(true);
  const [batteryLevel, setBatteryLevel] = useState(95);
  const [gps, setGps] = useState({ lat: 23.1765, lng: 75.7885 });
  const [lastSync, setLastSync] = useState('');

  // 4. 3-Finger Swipe / 4-Digit Kiosk PIN Modal State
  const [showPinModal, setShowPinModal] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const videoRef = useRef(null);
  const touchStartYRef = useRef(0);

  // Load device list for easy pairing on setup screen
  useEffect(() => {
    const fetchDevices = async () => {
      const { data } = await supabase
        .from('devices')
        .select('*')
        .order('created_at', { ascending: false });
      if (data) setAvailableDevices(data);
    };
    fetchDevices();
  }, []);

  // Load device & active playlist (Admin Supreme Priority + Franchise Local)
  const loadDeviceAndPlaylist = useCallback(async (devCode) => {
    if (!devCode) return;
    setLoading(true);
    setPairingError('');

    const { data: activeDev, error: devErr } = await supabase
      .from('devices')
      .select('*')
      .eq('device_code', devCode.trim().toUpperCase())
      .single();

    if (devErr || !activeDev) {
      setPairingError('Device ID not found. Please pair from Franchise Dashboard first.');
      setLoading(false);
      return;
    }

    setActiveDevice(activeDev);
    localStorage.setItem('adongo_kiosk_device_code', activeDev.device_code);

    const [campRes, vidRes, gmRes] = await Promise.all([
      supabase.from('campaigns').select('*').eq('is_published', true),
      supabase.from('videos').select('*').eq('status', 'approved'),
      supabase.from('group_members').select('*').eq('device_id', activeDev.id),
    ]);

    const campaigns = campRes.data || [];
    const videos = vidRes.data || [];
    const deviceGroupIds = (gmRes.data || []).map((g) => g.group_id);

    const now = new Date();
    const videoById = {};
    videos.forEach((v) => {
      const notExpired = !v.expires_at || new Date(v.expires_at) >= now;
      if (notExpired) {
        videoById[v.id] = v;
      }
    });

    const matchedVideos = [];
    const seenIds = new Set();

    campaigns.forEach((c) => {
      const vid = videoById[c.video_id];
      if (!vid) return;

      let applies = false;

      if (c.created_by_role === 'admin') {
        if (c.target_scope === 'all_india') {
          applies = true;
        }
        if (
          c.target_scope === 'city_wide' &&
          c.city &&
          activeDev.city &&
          c.city.toLowerCase() === activeDev.city.toLowerCase()
        ) {
          applies = true;
        }
      } else if (
        c.created_by_role === 'franchise' &&
        c.franchise_id === activeDev.franchise_id
      ) {
        const targets = Array.isArray(c.target_ids) ? c.target_ids : [];
        if (c.target_scope === 'all_devices') {
          applies = true;
        } else if (
          c.target_scope === 'selected_devices' &&
          targets.includes(activeDev.id)
        ) {
          applies = true;
        } else if (
          c.target_scope === 'all_groups' &&
          deviceGroupIds.length > 0
        ) {
          applies = true;
        } else if (
          c.target_scope === 'selected_group' &&
          targets.some((gid) => deviceGroupIds.includes(gid))
        ) {
          applies = true;
        }
      }

      if (applies && !seenIds.has(vid.id)) {
        seenIds.add(vid.id);
        matchedVideos.push({
          ...vid,
          campaign_source: c.created_by_role,
        });
      }
    });

    setPlaylist(matchedVideos);
    setCurrentIndex(0);
    setLastSync(new Date().toLocaleTimeString());
    setLoading(false);
  }, []);

  // Auto-restore paired device from localStorage
  useEffect(() => {
    const savedCode = localStorage.getItem('adongo_kiosk_device_code');
    if (savedCode) {
      loadDeviceAndPlaylist(savedCode);
    }
  }, [loadDeviceAndPlaylist]);

  // Monitor real Battery / Charging status (Ignition Trigger)
  useEffect(() => {
    let batteryObj = null;
    const updateBattery = () => {
      if (!batteryObj) return;
      setIsCharging(batteryObj.charging);
      setBatteryLevel(Math.round(batteryObj.level * 100));
    };

    if (typeof navigator !== 'undefined' && navigator.getBattery) {
      navigator
        .getBattery()
        .then((bat) => {
          batteryObj = bat;
          updateBattery();
          bat.addEventListener('chargingchange', updateBattery);
          bat.addEventListener('levelchange', updateBattery);
        })
        .catch(() => {});
    }

    return () => {
      if (batteryObj) {
        batteryObj.removeEventListener('chargingchange', updateBattery);
        batteryObj.removeEventListener('levelchange', updateBattery);
      }
    };
  }, []);

  // Live GPS Tracking
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Sync video playback with Charging (Ignition) + Blocked status
  useEffect(() => {
    const vidEl = videoRef.current;
    if (!vidEl) return;

    if (!isCharging || activeDevice?.status === 'blocked') {
      vidEl.pause();
      setIsPlaying(false);
    } else {
      vidEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [isCharging, activeDevice, currentIndex, playlist]);

  // Heartbeat update to Supabase every 30 seconds
  useEffect(() => {
    if (!activeDevice) return;
    const interval = setInterval(async () => {
      await supabase
        .from('devices')
        .update({
          battery_level: batteryLevel,
          lat: gps.lat,
          lng: gps.lng,
          last_ping: new Date().toISOString(),
        })
        .eq('id', activeDevice.id);
    }, 30000);
    return () => clearInterval(interval);
  }, [activeDevice, batteryLevel, gps]);

  // Keyboard shortcut (Ctrl + Shift + L) for laptop testing of PIN modal
  useEffect(() => {
    const handleKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        setShowPinModal(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Log Proof-of-Play & Pick Next Video (with End-of-Video Geo-Fence Trigger)
  const handleVideoEnded = async () => {
    const finishedVideo = playlist[currentIndex];
    if (activeDevice && finishedVideo) {
      await supabase.from('ad_play_logs').insert({
        device_id: activeDevice.id,
        video_id: finishedVideo.id,
        city: activeDevice.city,
        lat: gps.lat,
        lng: gps.lng,
        played_at: new Date().toISOString(),
      });
    }

    if (playlist.length === 0) return;

    // Check if any video in playlist falls inside active Geo-Fence radius
    const geoMatchIdx = playlist.findIndex((v, idx) => {
      if (idx === currentIndex) return false;
      const dist = getDistanceMeters(gps.lat, gps.lng, v.geo_lat, v.geo_lng);
      return dist <= Number(v.geo_radius_meters || 500);
    });

    if (geoMatchIdx !== -1) {
      setGeoTriggeredTag(`Geo-Fence Triggered: ${playlist[geoMatchIdx].shop_name}`);
      setCurrentIndex(geoMatchIdx);
    } else {
      setGeoTriggeredTag('');
      setCurrentIndex((prev) => (prev + 1) % playlist.length);
    }
  };

  // 3-Finger Swipe Gesture Handlers
  const handleTouchStart = (e) => {
    if (e.touches.length >= 3) {
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length >= 3) {
      const deltaY = Math.abs(e.touches[0].clientY - touchStartYRef.current);
      if (deltaY > 40) {
        setShowPinModal(true);
      }
    }
  };

  // Verify 4-Digit Kiosk PIN
  const handlePinSubmit = (e) => {
    e.preventDefault();
    const expectedPin = activeDevice?.kiosk_pin || '1234';
    if (enteredPin.trim() === expectedPin) {
      setPinError('');
      setEnteredPin('');
      setShowPinModal(false);
      setShowSettingsPanel(true);
    } else {
      setPinError('Incorrect 4-Digit Kiosk PIN!');
    }
  };

  // Unpair Device
  const handleUnpair = () => {
    localStorage.removeItem('adongo_kiosk_device_code');
    setActiveDevice(null);
    setPlaylist([]);
    setShowSettingsPanel(false);
  };

  // SCREEN 1: PAIRING SCREEN (When tablet is not yet paired)
  if (!activeDevice) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-400">
              <QrCode className="w-6 h-6" />
              <h1 className="text-lg font-extrabold">ADONGO Kiosk Player Setup</h1>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
            >
              <Home className="w-3.5 h-3.5" /> Home
            </Link>
          </div>

          <p className="text-xs text-slate-400">
            Enter your Paired Device ID (e.g., <span className="font-mono text-sky-400">ADG-DEV-1234</span>) generated from Franchise Dashboard, or pick a device below.
          </p>

          {pairingError && (
            <div className="p-3 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs">
              {pairingError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadDeviceAndPlaylist(deviceCodeInput);
            }}
            className="space-y-3"
          >
            <input
              type="text"
              required
              placeholder="Enter Device ID (ADG-DEV-XXXX)"
              value={deviceCodeInput}
              onChange={(e) => setDeviceCodeInput(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono uppercase outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Connecting...' : 'Launch Kiosk Player'}
            </button>
          </form>

          {availableDevices.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <p className="text-xs text-slate-400 font-semibold">Quick Pair Registered Device:</p>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {availableDevices.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => loadDeviceAndPlaylist(d.device_code)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="font-mono font-bold text-sky-400">{d.device_code}</span>
                    <span className="text-slate-400">
                      {d.city} • {d.vehicle_no}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentVideo = playlist[currentIndex];

  // SCREEN 2: FULLSCREEN VEHICLE KIOSK MODE
  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      className="fixed inset-0 bg-black text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Blocked Device Lockout */}
      {activeDevice.status === 'blocked' ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-rose-950/40">
          <ShieldAlert className="w-16 h-16 text-rose-400" />
          <h2 className="text-2xl font-extrabold text-rose-300">DEVICE LOCKED / BLOCKED</h2>
          <p className="text-sm text-slate-300 max-w-md">
            This ADONGO tablet ({activeDevice.device_code}) has been temporarily blocked by Management. Please contact your City Franchise or ADONGO Support.
          </p>
        </div>
      ) : !isCharging ? (
        /* Ignition / Charging Disconnected Standby Screen */
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-black">
          <Battery className="w-16 h-16 text-amber-400" />
          <h2 className="text-xl font-bold text-amber-300">Ignition / Charging OFF — Standby Mode</h2>
          <p className="text-xs text-slate-400">
            Playback will automatically resume as soon as vehicle charging starts.
          </p>
        </div>
      ) : playlist.length === 0 ? (
        /* No Active Campaigns */
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <CheckCircle2 className="w-14 h-14 text-emerald-400" />
          <h2 className="text-xl font-extrabold">ADONGO Digital Advertisement</h2>
          <p className="text-xs text-slate-400">
            Device <span className="font-mono text-sky-400">{activeDevice.device_code}</span> ({activeDevice.city}) is ONLINE. Waiting for published campaigns...
          </p>
        </div>
      ) : (
        /* Active Fullscreen Video Player */
        <div className="relative flex-1 flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            key={currentVideo.id}
            src={currentVideo.video_url}
            autoPlay
            playsInline
            muted={false}
            onEnded={handleVideoEnded}
            className="w-full h-full object-contain"
          />

          {/* Top-Left Minimal Badge */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none">
            <span className="px-2.5 py-1 rounded-full bg-black/60 border border-white/10 text-[10px] font-mono text-emerald-300">
              {currentVideo.video_code} ({currentIndex + 1}/{playlist.length})
            </span>
            {currentVideo.campaign_source === 'admin' && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/80 text-slate-950 text-[10px] font-extrabold uppercase">
                ADONGO National
              </span>
            )}
            {geoTriggeredTag && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/90 text-slate-950 text-[10px] font-extrabold">
                {geoTriggeredTag}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Subtle Bottom Status Strip + Discreet Lock Trigger */}
      <div className="bg-slate-950/90 border-t border-slate-800 px-3 py-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="font-mono font-bold text-sky-400">{activeDevice.device_code}</span>
          <span className="inline-flex items-center gap-1">
            {isCharging ? (
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Battery className="w-3.5 h-3.5 text-amber-400" />
            )}
            {batteryLevel}%
          </span>
          <span className="hidden sm:inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            {gps.lat}, {gps.lng}
          </span>
          <span className="hidden md:inline-flex items-center gap-1">
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            Sync: {lastSync}
          </span>
        </div>

        {/* 3-Finger Swipe on Tablet OR Click Lock Icon (PIN Required) */}
        <button
          type="button"
          onClick={() => setShowPinModal(true)}
          title="3-Finger Swipe or Enter 4-Digit Kiosk PIN"
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>PIN</span>
        </button>
      </div>

      {/* 4-DIGIT KIOSK PIN MODAL */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handlePinSubmit}
            className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-xs w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-amber-400 text-sm flex items-center gap-1.5">
                <Lock className="w-4 h-4" /> Enter 4-Digit Kiosk PIN
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowPinModal(false);
                  setEnteredPin('');
                  setPinError('');
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pinError && <p className="text-xs text-rose-400 font-semibold">{pinError}</p>}

            <input
              type="password"
              maxLength={4}
              required
              autoFocus
              value={enteredPin}
              onChange={(e) => setEnteredPin(e.target.value)}
              placeholder="••••"
              className="w-full text-center text-2xl tracking-[0.5em] font-bold py-2.5 rounded-xl bg-slate-950 border border-slate-700 outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Unlock Kiosk Settings
            </button>
          </form>
        </div>
      )}

      {/* PIN-PROTECTED KIOSK SETTINGS & SIMULATION PANEL */}
      {showSettingsPanel && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 text-xs sm:text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sky-400 flex items-center gap-2">
                <Settings className="w-4 h-4" /> Kiosk Admin Panel ({activeDevice.device_code})
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsPanel(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCharging((c) => !c)}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-400 flex items-center justify-center gap-1.5 font-semibold cursor-pointer"
              >
                {isCharging ? (
                  <>
                    <Pause className="w-4 h-4 text-amber-400" /> Simulate Ignition OFF
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-emerald-400" /> Simulate Ignition ON
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  loadDeviceAndPlaylist(activeDevice.device_code);
                  setShowSettingsPanel(false);
                }}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-sky-400 flex items-center justify-center gap-1.5 font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-sky-400" /> Sync Playlist Now
              </button>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleUnpair}
                className="px-4 py-2 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold text-xs cursor-pointer"
              >
                Unpair Device
              </button>
              <Link
                href="/"
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
              >
                Exit to Home
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}