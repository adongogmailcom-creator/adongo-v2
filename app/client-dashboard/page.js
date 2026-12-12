'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import DashboardNav from '@/components/DashboardNav';
import {
  Video,
  Activity,
  MapPin,
  ArrowUpCircle,
  Loader2,
  Crosshair,
  Clock,
  CheckCircle2,
  Play,
  Trash2,
  ChevronDown,
  ChevronUp,
  Calendar,
  Navigation,
  ArrowLeft,
  Radio,
  RefreshCw,
} from 'lucide-react';

// Helper: Get YYYY-MM-DD in local timezone
function toLocalDateStr(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function ClientDashboardPage() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [client, setClient] = useState(null);
  const [activeTab, setActiveTab] = useState('add_video'); // add_video | monitoring
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [refreshingMap, setRefreshingMap] = useState(false);
  const [showVideoList, setShowVideoList] = useState(false);

  // Client-only Data (Strictly NO driver name, mobile, or vehicle_no)
  const [myVideos, setMyVideos] = useState([]);
  const [myPlayLogs, setMyPlayLogs] = useState([]);
  const [cityFleetPins, setCityFleetPins] = useState([]);

  // Monitoring & Drill-Down Report States
  const [todayStr, setTodayStr] = useState('');
  const [monitoringSubView, setMonitoringSubView] = useState('ads'); // 'ads' | 'live_map'
  const [reportVideo, setReportVideo] = useState(null);
  const [datePreset, setDatePreset] = useState('today'); // 'today' | '7days' | 'month' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedHour, setSelectedHour] = useState('all'); // 'all' | '0'..'23'
  const [focusedMapCoords, setFocusedMapCoords] = useState(null);
  const [selectedLivePin, setSelectedLivePin] = useState(null);

  useEffect(() => {
    const today = toLocalDateStr(new Date());
    setTodayStr(today);
    setStartDate(today);
    setEndDate(today);
  }, []);

  // Upgrade Package Modal State
  const [upgradeVideo, setUpgradeVideo] = useState(null);
  const [upgradeDays, setUpgradeDays] = useState(14);

  // Add Video Form (Geo-Fence Radius is Optional)
  const [videoForm, setVideoForm] = useState({
    video_url: '',
    duration_sec: 15,
    package_days: 7,
    geo_lat: 23.1765,
    geo_lng: 75.7885,
    geo_radius_meters: '',
  });
  const [videoFile, setVideoFile] = useState(null);

  const loadClientData = useCallback(async (prof) => {
    if (!prof) return;

    // Fetch only client's videos & anonymized city GPS coordinates (NO vehicle_no, owner_name, owner_contact)
    const [vRes, dRes] = await Promise.all([
      supabase
        .from('videos')
        .select('*')
        .eq('client_id', prof.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('devices')
        .select('id, city, status, lat, lng, last_ping')
        .ilike('city', prof.city)
        .eq('status', 'active'),
    ]);

    const clientVideos = vRes.data || [];
    setMyVideos(clientVideos);

    const anonymizedAutos = (dRes.data || []).map((d, idx) => ({
      id: d.id,
      label: `Auto Screen #${idx + 1}`,
      city: d.city,
      status: d.status,
      lat: d.lat || 23.1765,
      lng: d.lng || 75.7885,
    }));
    setCityFleetPins(anonymizedAutos);

    setSelectedLivePin((prev) => {
      if (!prev) return null;
      return anonymizedAutos.find((x) => x.id === prev.id) || prev;
    });

    if (clientVideos.length > 0) {
      const videoIds = clientVideos.map((v) => v.id);
      const { data: logData } = await supabase
        .from('ad_play_logs')
        .select('id, video_id, device_id, city, lat, lng, played_at')
        .in('video_id', videoIds)
        .order('played_at', { ascending: false })
        .limit(5000);

      setMyPlayLogs(logData || []);
    } else {
      setMyPlayLogs([]);
    }
  }, []);

  // Manual Refresh Handler for Live Map Coordinates
  const handleRefreshMap = async () => {
    if (!client || refreshingMap) return;
    setRefreshingMap(true);
    setFocusedMapCoords(null);
    await loadClientData(client);
    setRefreshingMap(false);
    setMsg({ type: 'success', text: 'Live GPS location refreshed!' });
  };

  useEffect(() => {
    const checkClient = async () => {
      const { data } = await supabase.auth.getUser();
      if (!data?.user) {
        router.push('/client-login');
        return;
      }

      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();

      if (!prof || prof.role !== 'client' || prof.status !== 'approved') {
        await supabase.auth.signOut();
        router.push('/client-login');
        return;
      }

      setClient(prof);
      setAuthChecking(false);
      loadClientData(prof);
    };

    checkClient();
  }, [router, loadClientData]);

  // Helper: Get Browser GPS for Geo-Fence Pin
  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setMsg({ type: 'error', text: 'GPS is not supported in this browser.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setVideoForm((prev) => ({
          ...prev,
          geo_lat: Number(pos.coords.latitude.toFixed(6)),
          geo_lng: Number(pos.coords.longitude.toFixed(6)),
        }));
        setMsg({ type: 'success', text: 'Current GPS coordinates pinned for Geo-Fence.' });
      },
      () => {
        setMsg({ type: 'error', text: 'Unable to fetch GPS. Please enter Lat/Lng manually.' });
      }
    );
  };

  // Menu 1: Upload Video
  const handleAddVideo = async (e) => {
    e.preventDefault();
    if (!videoFile) {
      setMsg({ type: 'error', text: 'कृपया पहले एक MP4 वीडियो फाइल चुनें।' });
      return;
    }

    setSubmitting(true);
    setMsg({ type: '', text: '' });

    const fileExt = videoFile.name.split('.').pop();
    const fileName = `client_${client.id}_${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('ad-videos')
      .upload(fileName, videoFile);

    if (uploadError) {
      setSubmitting(false);
      setMsg({ type: 'error', text: `Upload failed: ${uploadError.message}` });
      return;
    }

    const { data: urlData } = supabase.storage
      .from('ad-videos')
      .getPublicUrl(fileName);

    const videoCode = `ADG-VID-${Math.floor(1000 + Math.random() * 9000)}`;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + Number(videoForm.package_days));

    const radiusValue = videoForm.geo_radius_meters ? Number(videoForm.geo_radius_meters) : null;

    const { error } = await supabase.from('videos').insert({
      video_code: videoCode,
      uploader_role: 'client',
      client_id: client.id,
      city: client.city,
      shop_owner_name: client.full_name,
      shop_name: client.business_name || client.full_name,
      shop_category: client.shop_category || 'General',
      email: client.email,
      mobile: client.mobile,
      video_url: urlData.publicUrl,
      duration_sec: Number(videoForm.duration_sec) || 15,
      package_days: Number(videoForm.package_days),
      geo_lat: videoForm.geo_lat !== '' ? Number(videoForm.geo_lat) : null,
      geo_lng: videoForm.geo_lng !== '' ? Number(videoForm.geo_lng) : null,
      geo_radius_meters: radiusValue,
      status: 'pending',
      expires_at: expiresAt.toISOString(),
    });

    setSubmitting(false);

    if (error) {
      setMsg({ type: 'error', text: error.message });
    } else {
      setMsg({
        type: 'success',
        text: `Video uploaded & submitted! Sent to ${client.city} Franchise for Approval.`,
      });
      setVideoForm((prev) => ({ ...prev, video_url: '', geo_radius_meters: '' }));
      setVideoFile(null);
      e.target.reset();
      loadClientData(client);
    }
  };

  // Menu 1: Delete Own Video
  const handleDeleteVideo = async (video) => {
    if (!confirm(`क्या आप वाकई अपना वीडियो (${video.shop_name || 'Ad'}) डिलीट करना चाहते हैं?`)) return;

    const { data, error } = await supabase
      .from('videos')
      .delete()
      .eq('id', video.id)
      .eq('client_id', client.id)
      .select();

    if (error) {
      setMsg({ type: 'error', text: `Delete failed: ${error.message}` });
      return;
    }

    if (!data || data.length === 0) {
      setMsg({ type: 'error', text: 'Permission denied! डेटाबेस ने वीडियो डिलीट ब्लॉक कर दिया (RLS DELETE Policy चेक करें)।' });
      return;
    }

    if (video.video_url && video.video_url.includes('/ad-videos/')) {
      const storagePath = video.video_url.split('/ad-videos/')[1];
      if (storagePath) {
        await supabase.storage.from('ad-videos').remove([decodeURIComponent(storagePath)]);
      }
    }

    setMsg({ type: 'success', text: 'Video deleted successfully.' });
    loadClientData(client);
  };

  // Menu 1: Request Package Upgrade
  const handleUpgradeSubmit = async (e) => {
    e.preventDefault();
    if (!upgradeVideo) return;

    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + Number(upgradeDays));

    const { error } = await supabase
      .from('videos')
      .update({
        package_days: Number(upgradeDays),
        expires_at: newExpiry.toISOString(),
        status: 'pending',
      })
      .eq('id', upgradeVideo.id)
      .eq('client_id', client.id);

    if (error) {
      setMsg({ type: 'error', text: error.message });
    } else {
      setMsg({
        type: 'success',
        text: `Package Upgrade Request (${upgradeDays} Days) sent to ${client.city} Franchise Approval!`,
      });
      setUpgradeVideo(null);
      loadClientData(client);
    }
  };

  // --- MONITORING AGGREGATIONS (Clean Ad List without raw Video ID or Driver Info) ---
  const adMonitoringRows = useMemo(() => {
    return myVideos.map((v, idx) => {
      const vLogs = myPlayLogs.filter((l) => l.video_id === v.id);
      const todayPlays = vLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;
      const latestLog = vLogs[0] || null;
      return {
        video: v,
        adTitle: `${v.shop_name || client?.business_name || 'My Advertisement'} #${idx + 1}`,
        packageDays: v.package_days,
        status: v.status,
        todayPlays,
        totalPlays: vLogs.length,
        lastPlayedAt: latestLog?.played_at || null,
        latestLat: latestLog?.lat || v.geo_lat || 23.1765,
        latestLng: latestLog?.lng || v.geo_lng || 75.7885,
      };
    });
  }, [myVideos, myPlayLogs, todayStr, client]);

  // Date preset handler
  const applyDatePreset = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    const end = toLocalDateStr(now);
    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === '7days') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      setStartDate(toLocalDateStr(d));
      setEndDate(end);
      setSelectedHour('all');
    } else if (preset === 'month') {
      const d = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toLocalDateStr(d));
      setEndDate(end);
      setSelectedHour('all');
    }
  };

  const isSingleDaySelected = Boolean(startDate && endDate && startDate === endDate);

  // Filtered Logs for Drill-Down Ad Report
  const filteredReportLogs = useMemo(() => {
    if (!reportVideo) return [];
    return myPlayLogs.filter((l) => {
      if (l.video_id !== reportVideo.video.id) return false;
      const dStr = toLocalDateStr(l.played_at);
      if (startDate && dStr < startDate) return false;
      if (endDate && dStr > endDate) return false;
      if (isSingleDaySelected && selectedHour !== 'all') {
        const hr = new Date(l.played_at).getHours();
        if (hr !== Number(selectedHour)) return false;
      }
      return true;
    });
  }, [reportVideo, myPlayLogs, startDate, endDate, isSingleDaySelected, selectedHour]);

  // Date-wise breakdown (No driver or vehicle details)
  const dateWiseSummary = useMemo(() => {
    const map = {};
    filteredReportLogs.forEach((l) => {
      const dStr = toLocalDateStr(l.played_at);
      if (!map[dStr]) {
        map[dStr] = {
          date: dStr,
          count: 0,
          sampleLat: l.lat,
          sampleLng: l.lng,
          screensUsed: new Set(),
        };
      }
      map[dStr].count += 1;
      if (l.device_id) map[dStr].screensUsed.add(l.device_id);
      if (l.lat && l.lng) {
        map[dStr].sampleLat = l.lat;
        map[dStr].sampleLng = l.lng;
      }
    });
    return Object.values(map).sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [filteredReportLogs]);

  // Active Map Coordinates for Drill-Down Report
  const activeReportPin = useMemo(() => {
    if (focusedMapCoords) return focusedMapCoords;
    const withGps = filteredReportLogs.find((l) => l.lat && l.lng);
    if (withGps) {
      return {
        lat: withGps.lat,
        lng: withGps.lng,
        label: `Ad Played (${new Date(withGps.played_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      };
    }
    return {
      lat: reportVideo?.latestLat || 23.1765,
      lng: reportVideo?.latestLng || 75.7885,
      label: reportVideo?.adTitle || client?.city || 'City Center',
    };
  }, [focusedMapCoords, filteredReportLogs, reportVideo, client]);

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  const packageOptions = Array.from({ length: 52 }, (_, i) => (i + 1) * 7);
  const previewLat = videoForm.geo_lat || 23.1765;
  const previewLng = videoForm.geo_lng || 75.7885;
  const todayTotalPlays = myPlayLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <DashboardNav
        title={`Client Dashboard — ${client.business_name || client.full_name}`}
        roleBadge={`City: ${client.city}`}
      />

      <div className="max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {/* Strictly 2 Menus Only */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('add_video')}
            className={`flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-bold border transition cursor-pointer ${
              activeTab === 'add_video'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <Video className="w-4 h-4" />
            1. Add Video &amp; Package
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monitoring')}
            className={`flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-bold border transition cursor-pointer ${
              activeTab === 'monitoring'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <Activity className="w-4 h-4" />
            2. Monitoring (My Ad Plays)
          </button>
        </div>

        {msg.text && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold ${
              msg.type === 'error'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* MENU 1: ADD VIDEO + OPENSTREETMAP GEO-FENCE + CLICKABLE VIDEOS LIST */}
        {activeTab === 'add_video' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <form onSubmit={handleAddVideo} className="space-y-4 text-sm">
                <h2 className="text-lg font-bold text-emerald-400">Upload New Advertisement Video</h2>
                <p className="text-xs text-slate-400">
                  Upload your MP4 advertisement and choose package duration for {client.city}.
                </p>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Select Advertisement Video (MP4) *
                  </label>
                  <input
                    required
                    type="file"
                    accept="video/mp4,video/*"
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-300 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-500 file:text-slate-950 hover:file:bg-emerald-600 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Package Duration (7-Day Multiples) *</label>
                    <select
                      value={videoForm.package_days}
                      onChange={(e) => setVideoForm({ ...videoForm, package_days: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700"
                    >
                      {packageOptions.map((d) => (
                        <option key={d} value={d}>
                          {d} Days ({d / 7} Week{d > 7 ? 's' : ''})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Video Duration (Seconds)</label>
                    <input
                      type="number"
                      min="5"
                      max="120"
                      value={videoForm.duration_sec}
                      onChange={(e) => setVideoForm({ ...videoForm, duration_sec: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" /> OpenStreetMap Geo-Fence Trigger (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={handleUseCurrentGps}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" /> Pin My Location
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Latitude</label>
                      <input
                        type="number"
                        step="any"
                        value={videoForm.geo_lat}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_lat: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Longitude</label>
                      <input
                        type="number"
                        step="any"
                        value={videoForm.geo_lng}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_lng: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Radius (Optional)</label>
                      <select
                        value={videoForm.geo_radius_meters}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_radius_meters: e.target.value })}
                        className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs"
                      >
                        <option value="">No Geo-Fence (Optional)</option>
                        {[200, 300, 500, 700, 1000].map((r) => (
                          <option key={r} value={r}>
                            {r === 1000 ? '1 km' : `${r} m`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? 'Uploading Video...' : 'Upload Advertisement Video'}
                </button>
              </form>

              {/* OpenStreetMap Geo-Fence Preview */}
              <div className="flex flex-col space-y-2">
                <p className="text-xs font-semibold text-slate-300">
                  Selected Geo-Fence Pin Preview ({previewLat}, {previewLng} —{' '}
                  {videoForm.geo_radius_meters ? `Radius: ${videoForm.geo_radius_meters}m` : 'No Geo-Fence'})
                </p>
                <div className="flex-1 min-h-[280px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <iframe
                    title="Geo-Fence OpenStreetMap Preview"
                    width="100%"
                    height="100%"
                    className="min-h-[280px]"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                      Number(previewLng) - 0.01
                    }%2C${Number(previewLat) - 0.01}%2C${
                      Number(previewLng) + 0.01
                    }%2C${Number(previewLat) + 0.01}&layer=mapnik&marker=${
                      previewLat
                    }%2C${previewLng}`}
                  />
                </div>
              </div>
            </div>

            {/* CLICKABLE CLIENT UPLOADED VIDEOS LIST */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowVideoList((prev) => !prev)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-800/50 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Video className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      My Uploaded Videos List ({myVideos.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Click to view package duration, status, upgrade &amp; delete option
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                  {showVideoList ? (
                    <>Hide List <ChevronUp className="w-4 h-4" /></>
                  ) : (
                    <>Open List <ChevronDown className="w-4 h-4" /></>
                  )}
                </span>
              </button>

              {showVideoList && (
                <div className="p-5 pt-0 border-t border-slate-800 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm mt-4">
                    <thead className="text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-3">Advertisement</th>
                        <th className="py-2 pr-3">Package &amp; Expiry</th>
                        <th className="py-2 pr-3">Geo-Fence</th>
                        <th className="py-2 pr-3">Status &amp; Plays</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {myVideos.map((v, idx) => {
                        const playCount = myPlayLogs.filter((l) => l.video_id === v.id).length;
                        return (
                          <tr key={v.id}>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-white">
                                {v.shop_name || client.business_name || 'Advertisement'} #{idx + 1}
                              </p>
                              <p className="text-xs text-slate-400">{v.city || client.city}</p>
                            </td>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold">{v.package_days} Days</p>
                              <p className="text-xs text-slate-400">
                                Exp: {v.expires_at ? new Date(v.expires_at).toLocaleDateString() : '-'}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 text-xs">
                              {v.geo_radius_meters ? `${v.geo_radius_meters}m` : 'None'}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`px-2 py-0.5 rounded-full uppercase font-bold text-[10px] ${
                                  v.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {v.status}
                              </span>
                              <p className="text-[11px] text-slate-400 mt-1">Plays: {playCount}</p>
                            </td>
                            <td className="py-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUpgradeVideo(v);
                                    setUpgradeDays((v.package_days || 7) + 7);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold cursor-pointer"
                                >
                                  <ArrowUpCircle className="w-3.5 h-3.5" /> Upgrade
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVideo(v)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {myVideos.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No videos uploaded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MENU 2: MONITORING (PROOF-OF-PLAY REPORT + 1-DAY TIME BAR + ANONYMIZED LIVE FLEET MAP WITH REFRESH) */}
        {activeTab === 'monitoring' && (
          <div className="space-y-6">
            {/* Top 3 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">Today&apos;s Ad Plays</p>
                <p className="text-3xl font-extrabold text-amber-400 mt-1 flex items-center gap-2">
                  <Play className="w-6 h-6" /> {todayTotalPlays}
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">Total Ad Plays (All Time)</p>
                <p className="text-3xl font-extrabold text-emerald-400 mt-1 flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6" /> {myPlayLogs.length}
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">Last Played At</p>
                <p className="text-sm font-bold text-white mt-2 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-400" />
                  {myPlayLogs[0]?.played_at
                    ? new Date(myPlayLogs[0].played_at).toLocaleString()
                    : 'Waiting for first play'}
                </p>
              </div>
            </div>

            {/* Sub-Navigation: My Ads Report vs Live City Fleet View */}
            {!reportVideo && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMonitoringSubView('ads')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      monitoringSubView === 'ads'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Video className="w-4 h-4" /> My Advertisements ({adMonitoringRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitoringSubView('live_map')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      monitoringSubView === 'live_map'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Radio className="w-4 h-4" /> Live Fleet View ({cityFleetPins.length} Active Screens)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => loadClientData(client)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-300 cursor-pointer"
                >
                  Refresh Logs
                </button>
              </div>
            )}

            {/* VIEW A: CLIENT'S ADVERTISEMENTS SUMMARY */}
            {!reportVideo && monitoringSubView === 'ads' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
                <div className="mb-4">
                  <h3 className="font-bold text-base text-white">My Ad Playback Summary</h3>
                  <p className="text-xs text-slate-400">
                    किसी भी विज्ञापन पर क्लिक करके तारीख-वार रिपोर्ट, वन-डे टाइम स्लाइडर और लोकेशन मैप देखें
                  </p>
                </div>

                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-3">Advertisement</th>
                      <th className="py-2.5 pr-3">Package</th>
                      <th className="py-2.5 pr-3">Today&apos;s Plays</th>
                      <th className="py-2.5 pr-3">Total Plays</th>
                      <th className="py-2.5 pr-3">Last Active</th>
                      <th className="py-2.5">Report &amp; Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {adMonitoringRows.map((row) => (
                      <tr
                        key={row.video.id}
                        onClick={() => {
                          setReportVideo(row);
                          setDatePreset('today');
                          setStartDate(todayStr);
                          setEndDate(todayStr);
                          setSelectedHour('all');
                          setFocusedMapCoords(null);
                        }}
                        className="hover:bg-slate-800/60 transition cursor-pointer"
                      >
                        <td className="py-3 pr-3">
                          <p className="font-bold text-emerald-400 hover:underline">{row.adTitle}</p>
                          <p className="text-[11px] text-slate-400 uppercase">{row.status}</p>
                        </td>
                        <td className="py-3 pr-3 text-slate-300">{row.packageDays} Days</td>
                        <td className="py-3 pr-3">
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 font-extrabold">
                            {row.todayPlays} Plays
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-bold text-white">{row.totalPlays}</td>
                        <td className="py-3 pr-3 text-xs text-slate-400">
                          {row.lastPlayedAt ? new Date(row.lastPlayedAt).toLocaleDateString() : 'Not played yet'}
                        </td>
                        <td className="py-3">
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                            <MapPin className="w-3.5 h-3.5" /> View Report
                          </span>
                        </td>
                      </tr>
                    ))}
                    {adMonitoringRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No advertisements found yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* VIEW B: DRILL-DOWN AD PERFORMANCE REPORT + SMART 1-DAY TIME BAR + SIDE-BY-SIDE MAP */}
            {reportVideo && (
              <div className="space-y-5">
                <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setReportVideo(null)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                      <h3 className="text-lg font-bold text-emerald-400">
                        Ad Performance Report — {reportVideo.adTitle}
                      </h3>
                      <p className="text-xs text-slate-400">City: {client.city}</p>
                    </div>
                  </div>

                  <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-right">
                    <span className="block text-[11px] text-emerald-300">Selected Range Plays</span>
                    <span className="text-xl font-extrabold text-white">{filteredReportLogs.length}</span>
                  </div>
                </div>

                {/* Custom Date Filter Bar */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400 flex items-center gap-1 mr-1">
                        <Calendar className="w-4 h-4 text-emerald-400" /> Date Filter:
                      </span>
                      {[
                        { id: 'today', label: 'Today' },
                        { id: '7days', label: 'Last 7 Days' },
                        { id: 'month', label: 'This Month' },
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyDatePreset(p.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            datePreset === p.id
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="text-slate-400">From:</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setStartDate(e.target.value);
                          if (e.target.value !== endDate) setSelectedHour('all');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                      />
                      <label className="text-slate-400">To:</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setEndDate(e.target.value);
                          if (startDate !== e.target.value) setSelectedHour('all');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                      />
                    </div>
                  </div>

                  {/* SMART ONE-DAY TIME BAR */}
                  {isSingleDaySelected ? (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-400 flex items-center gap-1.5">
                          <Clock className="w-4 h-4" /> Single-Day Hourly Time Bar ({startDate})
                        </span>
                        <span className="text-slate-400">
                          घंटे के हिसाब से लोकेशन देखने के लिए समय चुनें
                        </span>
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedHour('all');
                            setFocusedMapCoords(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer ${
                            selectedHour === 'all'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          All Day ({myPlayLogs.filter((l) => l.video_id === reportVideo.video.id && toLocalDateStr(l.played_at) === startDate).length})
                        </button>
                        {Array.from({ length: 24 }, (_, hr) => {
                          const hrCount = myPlayLogs.filter(
                            (l) =>
                              l.video_id === reportVideo.video.id &&
                              toLocalDateStr(l.played_at) === startDate &&
                              new Date(l.played_at).getHours() === hr
                          ).length;
                          const label =
                            hr === 0
                              ? '12 AM'
                              : hr < 12
                              ? `${hr} AM`
                              : hr === 12
                              ? '12 PM'
                              : `${hr - 12} PM`;
                          return (
                            <button
                              key={hr}
                              type="button"
                              onClick={() => {
                                setSelectedHour(String(hr));
                                setFocusedMapCoords(null);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                                selectedHour === String(hr)
                                  ? 'bg-emerald-500 text-slate-950 font-bold'
                                  : hrCount > 0
                                  ? 'bg-slate-800 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-950 text-slate-500 border border-slate-800/60'
                              }`}
                            >
                              {label} {hrCount > 0 ? `(${hrCount})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-800 text-xs text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      Multi-day range selected — Hourly Time Bar automatically disabled for fast performance.
                    </div>
                  )}
                </div>

                {/* Split Layout: Left = Date-Wise Count Table | Right = Location Pin Map with Refresh */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
                    <h4 className="font-bold text-sm text-white mb-3">
                      Date-Wise Playback Breakdown
                    </h4>
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2">Date</th>
                          <th className="py-2">Total Plays</th>
                          <th className="py-2">Active Screens</th>
                          <th className="py-2">Location</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {dateWiseSummary.map((dRow) => (
                          <tr
                            key={dRow.date}
                            onClick={() => {
                              if (dRow.sampleLat && dRow.sampleLng) {
                                setFocusedMapCoords({
                                  lat: dRow.sampleLat,
                                  lng: dRow.sampleLng,
                                  label: `Date: ${dRow.date} (${dRow.count} plays)`,
                                });
                              }
                            }}
                            className="hover:bg-slate-800/50 cursor-pointer"
                          >
                            <td className="py-2.5 font-semibold text-white">{dRow.date}</td>
                            <td className="py-2.5">
                              <span className="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                {dRow.count} Plays
                              </span>
                            </td>
                            <td className="py-2.5 text-slate-300">{dRow.screensUsed.size} Screen(s)</td>
                            <td className="py-2.5">
                              {dRow.sampleLat && dRow.sampleLng ? (
                                <span className="text-emerald-400 hover:underline inline-flex items-center gap-1 text-xs font-bold">
                                  <MapPin className="w-3.5 h-3.5" /> Pin on Map
                                </span>
                              ) : (
                                <span className="text-slate-500 text-xs">No GPS</span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {dateWiseSummary.length === 0 && (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-400">
                              No plays recorded for this selected date/time range.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                        <Navigation className="w-4 h-4" /> {activeReportPin.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-400">
                          {Number(activeReportPin.lat).toFixed(5)}, {Number(activeReportPin.lng).toFixed(5)}
                        </span>
                        <button
                          type="button"
                          onClick={handleRefreshMap}
                          disabled={refreshingMap}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshingMap ? 'animate-spin' : ''}`} />
                          {refreshingMap ? 'Refreshing...' : 'Refresh Location'}
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 min-h-[320px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                      <iframe
                        key={`${activeReportPin.lat}-${activeReportPin.lng}`}
                        title="Client Ad Playback Map"
                        width="100%"
                        height="100%"
                        className="min-h-[320px]"
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                          Number(activeReportPin.lng) - 0.012
                        }%2C${Number(activeReportPin.lat) - 0.012}%2C${
                          Number(activeReportPin.lng) + 0.012
                        }%2C${Number(activeReportPin.lat) + 0.012}&layer=mapnik&marker=${
                          activeReportPin.lat
                        }%2C${activeReportPin.lng}`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW C: ANONYMIZED LIVE FLEET VIEW WITH REFRESH BUTTON */}
            {!reportVideo && monitoringSubView === 'live_map' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h3 className="font-bold text-sm text-sky-400 flex items-center gap-2">
                    <Radio className="w-4 h-4" /> Active Screens in {client.city} ({cityFleetPins.length})
                  </h3>
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                    {cityFleetPins.map((pin) => {
                      const isSelected = selectedLivePin?.id === pin.id;
                      return (
                        <button
                          key={pin.id}
                          type="button"
                          onClick={() => setSelectedLivePin(pin)}
                          className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                            isSelected
                              ? 'bg-sky-500/15 border-sky-400'
                              : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-white">{pin.label}</span>
                            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                              Live
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-sky-400 mt-1">
                            GPS: {Number(pin.lat).toFixed(4)}, {Number(pin.lng).toFixed(4)}
                          </p>
                        </button>
                      );
                    })}
                    {cityFleetPins.length === 0 && (
                      <p className="text-xs text-slate-400 py-6 text-center">
                        No active screens online in {client.city} right now.
                      </p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-sky-400 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" />
                      {selectedLivePin
                        ? `Live Pin: ${selectedLivePin.label} (${client.city})`
                        : `Live Fleet Map — ${client.city}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400">
                        {Number(selectedLivePin?.lat || cityFleetPins[0]?.lat || 23.1765).toFixed(5)},{' '}
                        {Number(selectedLivePin?.lng || cityFleetPins[0]?.lng || 75.7885).toFixed(5)}
                      </span>
                      <button
                        type="button"
                        onClick={handleRefreshMap}
                        disabled={refreshingMap}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingMap ? 'animate-spin' : ''}`} />
                        {refreshingMap ? 'Refreshing...' : 'Refresh Location'}
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 min-h-[380px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                    <iframe
                      key={`${selectedLivePin?.id || cityFleetPins[0]?.id}-${selectedLivePin?.lat || cityFleetPins[0]?.lat}-${selectedLivePin?.lng || cityFleetPins[0]?.lng}`}
                      title="Live City Fleet Map"
                      width="100%"
                      height="100%"
                      className="min-h-[380px]"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                        Number(selectedLivePin?.lng || cityFleetPins[0]?.lng || 75.7885) - 0.015
                      }%2C${Number(selectedLivePin?.lat || cityFleetPins[0]?.lat || 23.1765) - 0.015}%2C${
                        Number(selectedLivePin?.lng || cityFleetPins[0]?.lng || 75.7885) + 0.015
                      }%2C${Number(selectedLivePin?.lat || cityFleetPins[0]?.lat || 23.1765) + 0.015}&layer=mapnik&marker=${
                        selectedLivePin?.lat || cityFleetPins[0]?.lat || 23.1765
                      }%2C${selectedLivePin?.lng || cityFleetPins[0]?.lng || 75.7885}`}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PACKAGE UPGRADE MODAL */}
      {upgradeVideo && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpgradeSubmit}
            className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-sm w-full p-6 space-y-4"
          >
            <h3 className="font-bold text-amber-400">
              Request Package Upgrade ({upgradeVideo.shop_name || 'Ad'})
            </h3>
            <p className="text-xs text-slate-400">
              Your upgrade request will be sent to your {client.city} Franchise Partner for approval.
            </p>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Select New Duration (7-Day Multiples)</label>
              <select
                value={upgradeDays}
                onChange={(e) => setUpgradeDays(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              >
                {packageOptions.map((d) => (
                  <option key={d} value={d}>
                    {d} Days
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpgradeVideo(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Submit Upgrade Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}