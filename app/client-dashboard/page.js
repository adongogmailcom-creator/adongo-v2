'use client';

import { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';

export default function ClientDashboardPage() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [client, setClient] = useState(null);
  const [activeTab, setActiveTab] = useState('add_video'); // add_video | monitoring
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [showVideoList, setShowVideoList] = useState(false);

  // Client-only Data
  const [myVideos, setMyVideos] = useState([]);
  const [myPlayLogs, setMyPlayLogs] = useState([]);
  const [selectedLog, setSelectedLog] = useState(null);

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

    const { data: vData } = await supabase
      .from('videos')
      .select('*')
      .eq('client_id', prof.id)
      .order('created_at', { ascending: false });

    const clientVideos = vData || [];
    setMyVideos(clientVideos);

    if (clientVideos.length > 0) {
      const videoIds = clientVideos.map((v) => v.id);
      const { data: logData } = await supabase
        .from('ad_play_logs')
        .select('*')
        .in('video_id', videoIds)
        .order('played_at', { ascending: false })
        .limit(200);

      const logs = logData || [];
      setMyPlayLogs(logs);
      if (logs.length > 0) {
        setSelectedLog((prev) => prev || logs[0]);
      }
    } else {
      setMyPlayLogs([]);
    }
  }, []);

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

  // Menu 1: Upload Video (Supabase Storage -> Auto-generates ADG-VID-XXXX -> Franchise Approval)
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
        text: `Video uploaded & submitted! Auto Video ID: ${videoCode} (Sent to ${client.city} Franchise for Approval).`,
      });
      setVideoForm((prev) => ({ ...prev, video_url: '', geo_radius_meters: '' }));
      setVideoFile(null);
      e.target.reset();
      loadClientData(client);
    }
  };

  // Menu 1: Delete Own Video
  const handleDeleteVideo = async (video) => {
    if (!confirm(`क्या आप वाकई अपना वीडियो ${video.video_code} डिलीट करना चाहते हैं?`)) return;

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

    setMsg({ type: 'success', text: `Video ${video.video_code} deleted successfully.` });
    loadClientData(client);
  };

  // Menu 1: Request Package Upgrade -> Goes to Franchise Approvals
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
        text: `Package Upgrade Request (${upgradeDays} Days) for ${upgradeVideo.video_code} sent to ${client.city} Franchise Approval!`,
      });
      setUpgradeVideo(null);
      loadClientData(client);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  // Generate 7-day multiples from 7 up to 364
  const packageOptions = Array.from({ length: 52 }, (_, i) => (i + 1) * 7);

  // Map lookup for video code by ID
  const videoCodeById = Object.fromEntries(myVideos.map((v) => [v.id, v.video_code]));

  // Active map coordinates for Monitoring
  const mapLat = selectedLog?.lat ?? myVideos[0]?.geo_lat ?? 23.1765;
  const mapLng = selectedLog?.lng ?? myVideos[0]?.geo_lng ?? 75.7885;

  // Safe coordinates for Add Video map preview
  const previewLat = videoForm.geo_lat || 23.1765;
  const previewLng = videoForm.geo_lng || 75.7885;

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
                  Auto-generates a unique Video ID visible to your {client.city} Franchise &amp; ADONGO Admin.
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
                  {submitting ? 'Uploading Video...' : 'Upload Video & Generate Video ID'}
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

            {/* CLICKABLE CLIENT UPLOADED VIDEOS LIST WITH DELETE & UPGRADE */}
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
                      Click to view Video IDs, package duration, mobile number, upgrade &amp; delete option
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
                        <th className="py-2 pr-3">Video ID</th>
                        <th className="py-2 pr-3">Shop / Client</th>
                        <th className="py-2 pr-3">Package &amp; Expiry</th>
                        <th className="py-2 pr-3">Mobile</th>
                        <th className="py-2 pr-3">Geo-Fence</th>
                        <th className="py-2 pr-3">Status &amp; Plays</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {myVideos.map((v) => {
                        const playCount = myPlayLogs.filter((l) => l.video_id === v.id).length;
                        return (
                          <tr key={v.id}>
                            <td className="py-2.5 pr-3 font-mono font-bold text-emerald-400">
                              {v.video_code}
                            </td>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-white">{v.shop_name || client.business_name || '-'}</p>
                              <p className="text-xs text-slate-400">{v.shop_owner_name || client.full_name}</p>
                            </td>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold">{v.package_days} Days</p>
                              <p className="text-xs text-slate-400">
                                Exp: {v.expires_at ? new Date(v.expires_at).toLocaleDateString() : '-'}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-xs">{v.mobile || client.mobile || '-'}</td>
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
                          <td colSpan={7} className="py-6 text-center text-slate-400">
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

        {/* MENU 2: MONITORING (OWN VIDEO ID PLAYS & LOCATION MAP ONLY) */}
        {activeTab === 'monitoring' && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">My Total Ad Plays (Live)</p>
                <p className="text-3xl font-extrabold text-emerald-400 mt-1 flex items-center gap-2">
                  <Play className="w-6 h-6" /> {myPlayLogs.length}
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">Active / Approved Videos</p>
                <p className="text-3xl font-extrabold text-sky-400 mt-1 flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6" />{' '}
                  {myVideos.filter((v) => v.status === 'approved').length}
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400">Last Played At</p>
                <p className="text-sm font-bold text-white mt-2 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-400" />
                  {myPlayLogs[0]?.played_at
                    ? new Date(myPlayLogs[0].played_at).toLocaleString()
                    : 'Waiting for first play'}
                </p>
              </div>
            </div>

            {/* OpenStreetMap Showing Where Ad Played */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm flex items-center gap-2 text-emerald-400">
                  <MapPin className="w-4 h-4" />
                  Ad Play Location Map (Click any row below to inspect location)
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  GPS: {mapLat}, {mapLng}
                </span>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-800 h-72 bg-slate-950">
                <iframe
                  title="Client Ad Play Location Map"
                  width="100%"
                  height="100%"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                    Number(mapLng) - 0.01
                  }%2C${Number(mapLat) - 0.01}%2C${Number(mapLng) + 0.01}%2C${
                    Number(mapLat) + 0.01
                  }&layer=mapnik&marker=${mapLat}%2C${mapLng}`}
                />
              </div>
            </div>

            {/* Play Timestamps Table (Own Video IDs Only) */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-bold text-sm mb-3">My Proof-of-Play Timestamps</h3>
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Video ID</th>
                    <th className="py-2">Played Date &amp; Time</th>
                    <th className="py-2">City</th>
                    <th className="py-2">GPS Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {myPlayLogs.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className={`cursor-pointer hover:bg-slate-800/60 transition ${
                        selectedLog?.id === log.id ? 'bg-emerald-500/10' : ''
                      }`}
                    >
                      <td className="py-2.5 font-mono font-bold text-emerald-400">
                        {videoCodeById[log.video_id] || log.video_id}
                      </td>
                      <td className="py-2.5">
                        {log.played_at ? new Date(log.played_at).toLocaleString() : '-'}
                      </td>
                      <td className="py-2.5">{log.city || client.city}</td>
                      <td className="py-2.5 font-mono text-xs text-sky-300">
                        {log.lat}, {log.lng}
                      </td>
                    </tr>
                  ))}
                  {myPlayLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400 text-xs">
                        No ad play logs recorded yet for your Video IDs.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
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
              Request Package Upgrade ({upgradeVideo.video_code})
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