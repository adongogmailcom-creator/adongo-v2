'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import DashboardNav from '@/components/DashboardNav';
import DeviceControlPanel from '@/components/DeviceControlPanel';
import {
  Video,
  Megaphone,
  CheckSquare,
  Building2,
  Users,
  Activity,
  Globe,
  AlertTriangle,
  MessageCircle,
  Ban,
  Trash2,
  Check,
  X,
  Loader2,
  PlayCircle,
  PauseCircle,
  MapPin,
  Crosshair,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Copy,
  Calendar,
  Clock,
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

export default function AdminDashboardPage() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState('approvals'); // add_video | campaigns | approvals | franchises | clients | monitoring
  const [approvalSubTab, setApprovalSubTab] = useState('new_franchise'); // new_franchise | device_expansion | area_expansion
  const [cityFilter, setCityFilter] = useState('ALL_INDIA');
  const [clientSourceFilter, setClientSourceFilter] = useState('ALL'); // ALL | OWN_ADMIN | <franchise_id>
  const [loading, setLoading] = useState(false);
  const [refreshingMap, setRefreshingMap] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // Data states
  const [profiles, setProfiles] = useState([]);
  const [expansionRequests, setExpansionRequests] = useState([]);
  const [devices, setDevices] = useState([]);
  const [videos, setVideos] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [playLogs, setPlayLogs] = useState([]);

  // Edit values for Approvals before approving
  const [editMap, setEditMap] = useState({});

  // Selected Client Modal (View Login ID & Password)
  const [selectedClient, setSelectedClient] = useState(null);

  // Add Video Form (Geo-Fence Radius is Optional)
  const [videoForm, setVideoForm] = useState({
    shop_owner_name: '',
    shop_name: '',
    shop_category: 'National / Direct',
    city: 'All India',
    email: '',
    mobile: '',
    video_url: '',
    duration_sec: 15,
    package_days: 7,
    geo_lat: 23.1765,
    geo_lng: 75.7885,
    geo_radius_meters: '',
  });
  const [videoFile, setVideoFile] = useState(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [showVideoList, setShowVideoList] = useState(false);

  // Campaign Publish Form
  const [campForm, setCampForm] = useState({
    video_id: '',
    target_scope: 'all_india', // all_india | city_wide
    city: '',
  });

  // 6. MONITORING & PROOF-OF-PLAY STATES
  const [todayStr, setTodayStr] = useState('');
  const [monitoringSubView, setMonitoringSubView] = useState('clients'); // 'clients' | 'live_map'
  const [monitoringSourceFilter, setMonitoringSourceFilter] = useState('ALL'); // ALL | OWN_ADMIN | <franchise_id>
  const [reportClientVideo, setReportClientVideo] = useState(null);
  const [datePreset, setDatePreset] = useState('today'); // 'today' | '7days' | 'month' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedHour, setSelectedHour] = useState('all'); // 'all' | '0'..'23'
  const [focusedMapCoords, setFocusedMapCoords] = useState(null);
  const [selectedLiveDevice, setSelectedLiveDevice] = useState(null);

  useEffect(() => {
    const today = toLocalDateStr(new Date());
    setTodayStr(today);
    setStartDate(today);
    setEndDate(today);
  }, []);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    const [pRes, eRes, dRes, vRes, cRes, lRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('expansion_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('devices').select('*'),
      supabase.from('videos').select('*').order('created_at', { ascending: false }),
      supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('ad_play_logs').select('*').order('played_at', { ascending: false }).limit(5000),
    ]);

    if (pRes.data) setProfiles(pRes.data);
    if (eRes.data) setExpansionRequests(eRes.data);
    if (dRes.data) {
      setDevices(dRes.data);
      setSelectedLiveDevice((prev) => {
        if (!prev) return null;
        const updated = dRes.data.find((x) => x.id === prev.id);
        return updated ? { ...updated, lat: updated.lat || prev.lat, lng: updated.lng || prev.lng } : prev;
      });
    }
    if (vRes.data) setVideos(vRes.data);
    if (cRes.data) setCampaigns(cRes.data);
    if (lRes.data) setPlayLogs(lRes.data);
    setLoading(false);
  }, []);

  // Manual Refresh Handler for Live Map Coordinates
  const handleRefreshMap = async () => {
    if (refreshingMap) return;
    setRefreshingMap(true);
    setFocusedMapCoords(null);
    await loadAllData();
    setRefreshingMap(false);
    setMsg({ type: 'success', text: 'Live GPS location refreshed!' });
  };

  useEffect(() => {
    const checkAdmin = async () => {
      const { data } = await supabase.auth.getUser();
      if (!data?.user) {
        router.push('/admin-login');
        return;
      }
      const { data: prof } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();

      if (!prof || prof.role !== 'admin') {
        await supabase.auth.signOut();
        router.push('/admin-login');
        return;
      }
      setAuthChecking(false);
      loadAllData();
    };
    checkAdmin();
  }, [router, loadAllData]);

  // Unique Cities for Global Filter
  const uniqueCities = Array.from(
    new Set(profiles.map((p) => p.city).filter(Boolean))
  ).sort();

  const matchesCity = (city) =>
    cityFilter === 'ALL_INDIA' ||
    (city && city.toLowerCase() === cityFilter.toLowerCase());

  // Identify clients added via Admin Add Video or owned by Admin
  const adminVideoClientIds = new Set(
    videos
      .filter((v) => v.uploader_role === 'admin' && v.client_id)
      .map((v) => v.client_id)
  );
  const adminVideoClientEmails = new Set(
    videos
      .filter((v) => v.uploader_role === 'admin' && v.email)
      .map((v) => v.email.trim().toLowerCase())
  );

  const isOwnAdminClient = (client) => {
    const emailMatch =
      client.email && adminVideoClientEmails.has(client.email.trim().toLowerCase());
    return (
      adminVideoClientIds.has(client.id) ||
      emailMatch ||
      (!client.franchise_id && client.created_by_role === 'admin') ||
      !client.franchise_id
    );
  };

  // Franchises list + count of clients & devices per franchise
  const franchiseProfiles = profiles.filter(
    (p) => p.role === 'franchise' && p.status !== 'pending'
  );
  const rawClients = profiles.filter((p) => p.role === 'client');
  const ownClientsCount = rawClients.filter((c) => isOwnAdminClient(c)).length;

  const franchiseWithCounts = franchiseProfiles.map((f) => {
    const clientCount = rawClients.filter(
      (c) =>
        c.franchise_id === f.id ||
        (!c.franchise_id && f.city && c.city && c.city.toLowerCase() === f.city.toLowerCase() && !isOwnAdminClient(c))
    ).length;
    const deviceCount = devices.filter((d) => d.franchise_id === f.id).length;
    return { ...f, clientCount, deviceCount };
  });

  // Helper: Get latest video package info for a client
  const getClientPackageInfo = (client) => {
    const clientVideos = videos.filter(
      (v) =>
        v.client_id === client.id ||
        (client.email &&
          v.email &&
          v.email.trim().toLowerCase() === client.email.trim().toLowerCase())
    );
    if (clientVideos.length === 0) {
      return { packageText: 'No Package', subText: 'Video not added' };
    }
    const latest = clientVideos[0];
    const days = latest.package_days ? `${latest.package_days} Days` : 'Package set';
    let remainingText = '';
    if (latest.expires_at) {
      const diffMs = new Date(latest.expires_at) - new Date();
      const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      remainingText =
        daysLeft > 0
          ? `${daysLeft} days left (Exp: ${new Date(latest.expires_at).toLocaleDateString()})`
          : `Expired (${new Date(latest.expires_at).toLocaleDateString()})`;
    }
    return { packageText: days, subText: remainingText };
  };

  // Filtered Lists
  const pendingFranchises = profiles.filter(
    (p) => p.role === 'franchise' && p.status === 'pending' && matchesCity(p.city)
  );
  const allFranchises = franchiseWithCounts.filter((f) => matchesCity(f.city));

  const allClients = rawClients.filter((c) => {
    if (!matchesCity(c.city)) return false;
    if (clientSourceFilter === 'ALL') return true;
    if (clientSourceFilter === 'OWN_ADMIN') return isOwnAdminClient(c);
    return c.franchise_id === clientSourceFilter;
  });

  const filteredDevices = devices.filter((d) => matchesCity(d.city));
  const filteredVideos = videos.filter((v) =>
    cityFilter === 'ALL_INDIA' ? true : matchesCity(v.city) || v.city === 'All India'
  );
  const filteredPlayLogs = playLogs.filter((l) => matchesCity(l.city));

  // 2-Day Package Expiry Alert
  const expiringSoonVideos = filteredVideos.filter((v) => {
    if (!v.expires_at) return false;
    const diffDays = (new Date(v.expires_at) - new Date()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 2;
  });

  // --- MONITORING AGGREGATIONS (Client-wise Summary without raw Video ID) ---
  const clientMonitoringRows = useMemo(() => {
    return filteredVideos
      .filter((v) => {
        if (monitoringSourceFilter === 'ALL') return true;
        if (monitoringSourceFilter === 'OWN_ADMIN') return v.uploader_role === 'admin';
        return v.franchise_id === monitoringSourceFilter;
      })
      .map((v) => {
        const vLogs = playLogs.filter((l) => l.video_id === v.id);
        const todayPlays = vLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;
        const latestLog = vLogs[0] || null;
        const ownerFranchise = franchiseProfiles.find((f) => f.id === v.franchise_id);
        const sourceLabel =
          v.uploader_role === 'admin'
            ? 'Direct / Super Admin'
            : ownerFranchise
            ? `${ownerFranchise.full_name} (${ownerFranchise.city})`
            : v.city || 'Franchise';

        return {
          video: v,
          shopName: v.shop_name || 'Unnamed Business',
          ownerName: v.shop_owner_name || '-',
          city: v.city || '-',
          sourceLabel,
          todayPlays,
          totalPlays: vLogs.length,
          lastPlayedAt: latestLog?.played_at || null,
          latestLat: latestLog?.lat || v.geo_lat || 23.1765,
          latestLng: latestLog?.lng || v.geo_lng || 75.7885,
        };
      });
  }, [filteredVideos, monitoringSourceFilter, playLogs, todayStr, franchiseProfiles]);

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

  // Filtered Logs for Selected Client Drill-Down Report
  const filteredReportLogs = useMemo(() => {
    if (!reportClientVideo) return [];
    return playLogs.filter((l) => {
      if (l.video_id !== reportClientVideo.video.id) return false;
      const dStr = toLocalDateStr(l.played_at);
      if (startDate && dStr < startDate) return false;
      if (endDate && dStr > endDate) return false;
      if (isSingleDaySelected && selectedHour !== 'all') {
        const hr = new Date(l.played_at).getHours();
        if (hr !== Number(selectedHour)) return false;
      }
      return true;
    });
  }, [reportClientVideo, playLogs, startDate, endDate, isSingleDaySelected, selectedHour]);

  // Date-wise breakdown for Selected Client Report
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
          devicesUsed: new Set(),
        };
      }
      map[dStr].count += 1;
      if (l.device_id) map[dStr].devicesUsed.add(l.device_id);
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
        label: `Latest Play (${new Date(withGps.played_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      };
    }
    return {
      lat: reportClientVideo?.latestLat || 23.1765,
      lng: reportClientVideo?.latestLng || 75.7885,
      label: reportClientVideo?.shopName || 'Location Pin',
    };
  }, [focusedMapCoords, filteredReportLogs, reportClientVideo]);

  // Active Device for Live Fleet Control Panel
  const activeControlDevice = useMemo(() => {
    const raw = selectedLiveDevice || filteredDevices[0] || null;
    if (!raw) return null;
    return {
      ...raw,
      owner_phone: raw.owner_phone || raw.owner_contact || '',
      vehicle_number: raw.vehicle_number || raw.vehicle_no || '',
    };
  }, [selectedLiveDevice, filteredDevices]);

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
        setMsg({ type: 'success', text: 'Current GPS coordinates pinned.' });
      },
      () => {
        setMsg({ type: 'error', text: 'Unable to fetch GPS. Please enter coordinates manually.' });
      }
    );
  };

  // Actions: Approve / Reject New Franchise
  const handleFranchiseApproval = async (prof, decision) => {
    const edited = editMap[prof.id] || {};
    const approvedDevices = Number(edited.devices ?? prof.requested_devices) || 1;
    const approvedKm = Number(edited.km ?? prof.requested_km) || 5;

    const { error } = await supabase
      .from('profiles')
      .update({
        status: decision,
        approved_devices: decision === 'approved' ? approvedDevices : 0,
        approved_km: decision === 'approved' ? approvedKm : 0,
      })
      .eq('id', prof.id);

    if (error) {
      setMsg({ type: 'error', text: error.message });
    } else {
      setMsg({ type: 'success', text: `Franchise ${prof.full_name} marked as ${decision}.` });
      loadAllData();
    }
  };

  // Actions: Device / Area Expansion Approval
  const handleExpansionApproval = async (req, decision) => {
    const newVal = Number(editMap[req.id]?.val ?? req.requested_value) || 0;
    const { error } = await supabase
      .from('expansion_requests')
      .update({ status: decision, requested_value: newVal })
      .eq('id', req.id);

    if (!error && decision === 'approved') {
      const targetFranchise = profiles.find((p) => p.id === req.franchise_id);
      if (targetFranchise) {
        const updateField =
          req.request_type === 'device'
            ? { approved_devices: (targetFranchise.approved_devices || 0) + newVal }
            : { approved_km: (Number(targetFranchise.approved_km) || 0) + newVal };
        await supabase.from('profiles').update(updateField).eq('id', req.franchise_id);
      }
    }
    setMsg({ type: 'success', text: `Expansion request ${decision}.` });
    loadAllData();
  };

  // Actions: Block / Unblock / Delete Profile
  const handleToggleBlock = async (prof) => {
    const nextStatus = prof.status === 'blocked' ? 'approved' : 'blocked';
    await supabase.from('profiles').update({ status: nextStatus }).eq('id', prof.id);
    if (prof.role === 'franchise') {
      await supabase
        .from('devices')
        .update({ status: nextStatus === 'blocked' ? 'blocked' : 'active' })
        .eq('franchise_id', prof.id);
    }
    setMsg({ type: 'success', text: `${prof.full_name} is now ${nextStatus}.` });
    loadAllData();
  };

  const handleDeleteProfile = async (id) => {
    if (!confirm('Are you sure you want to permanently DELETE this account?')) return;
    await supabase.from('profiles').delete().eq('id', id);
    if (selectedClient?.id === id) setSelectedClient(null);
    setMsg({ type: 'success', text: 'Account permanently deleted.' });
    loadAllData();
  };

  const handleCopyCredentials = (c) => {
    const loginUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/client-login`
        : 'https://adongo.store/client-login';
    const text = `ADONGO Client Login\nLogin Link: ${loginUrl}\nUser ID (Email): ${c.email}\nPassword: ${
      c.generated_password || '(Self-created by client)'
    }`;
    navigator.clipboard.writeText(text);
    setMsg({ type: 'success', text: 'Client Login ID & Password copied!' });
  };

  // Action: Admin Add Video + Auto-Create Client Account
  const handleAddVideo = async (e) => {
    e.preventDefault();
    const cleanMobile = videoForm.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      setMsg({ type: 'error', text: 'कृपया क्लाइंट का 10 अंकों का सही मोबाइल नंबर दर्ज करें।' });
      return;
    }

    if (!videoFile) {
      setMsg({ type: 'error', text: 'कृपया पहले एक MP4 वीडियो फाइल चुनें।' });
      return;
    }

    setUploadingVideo(true);
    setMsg({ type: '', text: '' });

    try {
      const clientRes = await fetch('/api/create-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: videoForm.email,
          full_name: videoForm.shop_owner_name,
          business_name: videoForm.shop_name,
          shop_category: videoForm.shop_category,
          city: videoForm.city,
          mobile: cleanMobile,
        }),
      });

      const clientData = await clientRes.json();
      if (!clientRes.ok) {
        throw new Error(clientData.error || 'Client account creation failed.');
      }

      const fileExt = videoFile.name.split('.').pop();
      const fileName = `admin_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('ad-videos')
        .upload(fileName, videoFile);

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const { data: urlData } = supabase.storage
        .from('ad-videos')
        .getPublicUrl(fileName);

      const randomCode = `ADG-VID-${Math.floor(1000 + Math.random() * 9000)}`;
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + Number(videoForm.package_days));
      const radiusValue = videoForm.geo_radius_meters ? Number(videoForm.geo_radius_meters) : null;

      const { error: insertError } = await supabase.from('videos').insert({
        video_code: randomCode,
        uploader_role: 'admin',
        client_id: clientData.profile.id,
        city: videoForm.city,
        shop_owner_name: videoForm.shop_owner_name,
        shop_name: videoForm.shop_name,
        shop_category: videoForm.shop_category,
        email: videoForm.email.trim().toLowerCase(),
        mobile: cleanMobile,
        video_url: urlData.publicUrl,
        duration_sec: Number(videoForm.duration_sec),
        package_days: Number(videoForm.package_days),
        geo_lat: videoForm.geo_lat !== '' ? Number(videoForm.geo_lat) : null,
        geo_lng: videoForm.geo_lng !== '' ? Number(videoForm.geo_lng) : null,
        geo_radius_meters: radiusValue,
        status: 'approved',
        expires_at: expiresAt.toISOString(),
      });

      if (insertError) throw new Error(insertError.message);

      const credInfo = clientData.alreadyExists
        ? `Existing Client Account Linked (${clientData.profile.email})`
        : `New Client Account Created! User ID: ${clientData.profile.email} | Password: ${clientData.password}`;

      setMsg({
        type: 'success',
        text: `Video Uploaded (${randomCode})! ${credInfo}`,
      });

      setVideoForm((prev) => ({
        ...prev,
        shop_owner_name: '',
        shop_name: '',
        email: '',
        mobile: '',
        video_url: '',
        geo_radius_meters: '',
      }));
      setVideoFile(null);
      e.target.reset();
      loadAllData();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setUploadingVideo(false);
    }
  };

  // Action: Admin Delete Video
  const handleDeleteVideo = async (video) => {
    if (!confirm(`क्या आप वाकई वीडियो ${video.video_code} (${video.shop_name || 'Video'}) को डिलीट करना चाहते हैं?`)) return;

    const { data, error } = await supabase
      .from('videos')
      .delete()
      .eq('id', video.id)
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

    setMsg({ type: 'success', text: `Video ${video.video_code} permanently deleted.` });
    loadAllData();
  };

  // Action: Admin Publish Campaign (All India or City-Wise)
  const handlePublishCampaign = async (e) => {
    e.preventDefault();
    if (!campForm.video_id) return;
    const { error } = await supabase.from('campaigns').insert({
      created_by_role: 'admin',
      target_scope: campForm.target_scope,
      city: campForm.target_scope === 'all_india' ? 'All India' : campForm.city,
      video_id: campForm.video_id,
      is_published: true,
    });
    if (error) setMsg({ type: 'error', text: error.message });
    else {
      setMsg({ type: 'success', text: 'Admin Campaign Published (Franchises cannot block it).' });
      loadAllData();
    }
  };

  const handleToggleCampaign = async (camp) => {
    await supabase
      .from('campaigns')
      .update({ is_published: !camp.is_published })
      .eq('id', camp.id);
    loadAllData();
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
      </div>
    );
  }

  const previewLat = videoForm.geo_lat || 23.1765;
  const previewLng = videoForm.geo_lng || 75.7885;
  const todayTotalPlays = filteredPlayLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <DashboardNav title="ADONGO Admin Dashboard" roleBadge="Super Admin" />

      <div className="max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {/* Global All India / City-Wise Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
            <Globe className="w-5 h-5" />
            <span>Global Scope Filter:</span>
          </div>
          <select
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setReportClientVideo(null);
            }}
            className="px-4 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-sm font-semibold text-white outline-none"
          >
            <option value="ALL_INDIA">All India (All Cities)</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>
                City: {c}
              </option>
            ))}
          </select>
        </div>

        {/* 2-Day Package Expiry Popup Alert */}
        {expiringSoonVideos.length > 0 && (
          <div className="bg-amber-500/15 border border-amber-500/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm font-semibold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                2-Day Package Expiry Alert: {expiringSoonVideos.length} video package(s) expiring within 2 days!
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {expiringSoonVideos.map((v) => (
                <a
                  key={v.id}
                  href={`https://wa.me/91${v.mobile}?text=Hello%20${encodeURIComponent(
                    v.shop_name || 'Client'
                  )},%20your%20ADONGO%20ad%20(${v.video_code})%20expires%20within%202%20days.%20Please%20renew%20on%20time.`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Reminder ({v.video_code})
                </a>
              ))}
            </div>
          </div>
        )}

        {/* 6 Admin Menus */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { id: 'add_video', label: '1. Add Video', icon: Video },
            { id: 'campaigns', label: '2. Campaigns', icon: Megaphone },
            { id: 'approvals', label: '3. Approvals', icon: CheckSquare },
            { id: 'franchises', label: '4. Franchise List', icon: Building2 },
            { id: 'clients', label: '5. Client List', icon: Users },
            { id: 'monitoring', label: '6. Monitoring', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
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

        {/* TAB 1: ADD VIDEO */}
        {activeTab === 'add_video' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleAddVideo} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-amber-400">Add National / City Video</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Client Email से ऑटोमेटिक लॉगिन अकाउंट और पासवर्ड बन जाएगा (Client List में दिखेगा)।
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <input
                    required
                    placeholder="Client / Brand Owner Name"
                    value={videoForm.shop_owner_name}
                    onChange={(e) => setVideoForm({ ...videoForm, shop_owner_name: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    placeholder="Brand / Shop Name"
                    value={videoForm.shop_name}
                    onChange={(e) => setVideoForm({ ...videoForm, shop_name: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Client Email (Auto Login User ID)"
                    value={videoForm.email}
                    onChange={(e) => setVideoForm({ ...videoForm, email: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    type="tel"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    title="10 अंकों का मोबाइल नंबर डालें"
                    placeholder="Client Mobile (10 Digits) *"
                    value={videoForm.mobile}
                    onChange={(e) => setVideoForm({ ...videoForm, mobile: e.target.value.replace(/\D/g, '') })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    placeholder="City (or All India)"
                    value={videoForm.city}
                    onChange={(e) => setVideoForm({ ...videoForm, city: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <select
                    value={videoForm.package_days}
                    onChange={(e) => setVideoForm({ ...videoForm, package_days: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  >
                    {[7, 14, 21, 28, 56, 84, 182, 364].map((d) => (
                      <option key={d} value={d}>{d} Days Package</option>
                    ))}
                  </select>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">
                      Select Advertisement Video (MP4) *
                    </label>
                    <input
                      required
                      type="file"
                      accept="video/mp4,video/*"
                      onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-300 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-600 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" /> OpenStreetMap Geo-Fence Trigger (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={handleUseCurrentGps}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" /> Pin Location
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Latitude</label>
                      <input
                        type="number"
                        step="any"
                        placeholder="Latitude"
                        value={videoForm.geo_lat}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_lat: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Longitude</label>
                      <input
                        type="number"
                        step="any"
                        placeholder="Longitude"
                        value={videoForm.geo_lng}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_lng: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Radius (Optional)</label>
                      <select
                        value={videoForm.geo_radius_meters}
                        onChange={(e) => setVideoForm({ ...videoForm, geo_radius_meters: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs"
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
                  disabled={uploadingVideo}
                  className="w-full px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {uploadingVideo && <Loader2 className="w-4 h-4 animate-spin" />}
                  {uploadingVideo ? 'Creating Client & Uploading Video...' : 'Upload Video & Create Client Login'}
                </button>
              </form>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-400 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" /> Selected Geo-Fence Pin Preview
                  </span>
                  <span className="font-mono text-slate-400">
                    {previewLat}, {previewLng} ({videoForm.geo_radius_meters ? `${videoForm.geo_radius_meters}m` : 'No Geo-Fence'})
                  </span>
                </div>
                <div className="flex-1 min-h-[340px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <iframe
                    title="OpenStreetMap Geo-Fence Preview"
                    width="100%"
                    height="100%"
                    className="min-h-[340px]"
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

            {/* CLICKABLE UPLOADED VIDEOS LIST */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowVideoList((prev) => !prev)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-800/50 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Video className="w-5 h-5 text-amber-400" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      Uploaded Videos List — {cityFilter === 'ALL_INDIA' ? 'All India' : cityFilter} ({filteredVideos.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Click to view all client/brand videos, Video IDs, package duration, mobile &amp; delete option
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold">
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
                        <th className="py-2 pr-3">City</th>
                        <th className="py-2 pr-3">Client / Brand</th>
                        <th className="py-2 pr-3">Package &amp; Expiry</th>
                        <th className="py-2 pr-3">Mobile</th>
                        <th className="py-2 pr-3">Geo-Fence</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredVideos.map((v) => (
                        <tr key={v.id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-amber-400">{v.video_code}</td>
                          <td className="py-2.5 pr-3">{v.city || '-'}</td>
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-white">{v.shop_name || '-'}</p>
                            <p className="text-xs text-slate-400">{v.shop_owner_name || '-'}</p>
                          </td>
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold">{v.package_days} Days</p>
                            <p className="text-xs text-slate-400">
                              Exp: {v.expires_at ? new Date(v.expires_at).toLocaleDateString() : '-'}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3">
                            {v.mobile ? (
                              <a
                                href={`https://wa.me/91${v.mobile}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> {v.mobile}
                              </a>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs">
                            {v.geo_radius_meters ? `${v.geo_radius_meters}m` : 'None'}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`uppercase text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                v.status === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {v.status}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteVideo(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredVideos.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-slate-400">
                            No videos found for this filter.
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

        {/* TAB 2: CAMPAIGNS */}
        {activeTab === 'campaigns' && (
          <div className="space-y-6">
            <form onSubmit={handlePublishCampaign} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-amber-400">Publish Admin Campaign (Super Power)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <select
                  required
                  value={campForm.video_id}
                  onChange={(e) => setCampForm({ ...campForm, video_id: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  <option value="">Select Video ID</option>
                  {filteredVideos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.video_code} — {v.shop_name}
                    </option>
                  ))}
                </select>
                <select
                  value={campForm.target_scope}
                  onChange={(e) => setCampForm({ ...campForm, target_scope: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  <option value="all_india">All India (Every Active Device)</option>
                  <option value="city_wide">Particular City</option>
                </select>
                {campForm.target_scope === 'city_wide' && (
                  <input
                    required
                    placeholder="Enter Target City"
                    value={campForm.city}
                    onChange={(e) => setCampForm({ ...campForm, city: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                )}
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Publish Admin Campaign
              </button>
            </form>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-bold mb-3">Active Admin Campaigns</h3>
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Scope</th>
                    <th className="py-2">City</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {campaigns
                    .filter((c) => c.created_by_role === 'admin')
                    .map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 uppercase font-semibold">{c.target_scope}</td>
                        <td className="py-2.5">{c.city || 'All India'}</td>
                        <td className="py-2.5">
                          <span className={c.is_published ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                            {c.is_published ? 'Published' : 'Unpublished'}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <button
                            onClick={() => handleToggleCampaign(c)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer"
                          >
                            {c.is_published ? <PauseCircle className="w-4 h-4 text-rose-400" /> : <PlayCircle className="w-4 h-4 text-emerald-400" />}
                            {c.is_published ? 'Unpublish' : 'Publish'}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: APPROVALS (WITH CLEAR MOBILE NUMBER DISPLAY) */}
        {activeTab === 'approvals' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'new_franchise', label: `New Franchise Approval (${pendingFranchises.length})` },
                {
                  id: 'device_expansion',
                  label: `Device Expansion (${
                    expansionRequests.filter((r) => r.request_type === 'device' && r.status === 'pending').length
                  })`,
                },
                {
                  id: 'area_expansion',
                  label: `Area Expansion (${
                    expansionRequests.filter((r) => r.request_type === 'area' && r.status === 'pending').length
                  })`,
                },
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setApprovalSubTab(st.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    approvalSubTab === st.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {approvalSubTab === 'new_franchise' && (
              <div className="space-y-3">
                {pendingFranchises.length === 0 && (
                  <p className="text-sm text-slate-400">No pending Franchise sign-ups.</p>
                )}
                {pendingFranchises.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="text-xs sm:text-sm space-y-1.5">
                      <p className="font-bold text-white text-base">
                        {f.full_name} <span className="text-amber-400">({f.city})</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-slate-300">
                        <span>Email: <strong>{f.email}</strong></span>
                        <span>•</span>
                        {f.mobile ? (
                          <a
                            href={`https://wa.me/91${f.mobile}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> Mobile: {f.mobile}
                          </a>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                            Mobile: Not Provided
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="text-slate-400">Devices:</label>
                      <input
                        type="number"
                        defaultValue={f.requested_devices}
                        onChange={(e) =>
                          setEditMap((prev) => ({
                            ...prev,
                            [f.id]: { ...prev[f.id], devices: e.target.value },
                          }))
                        }
                        className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                      />
                      <label className="text-slate-400">KM:</label>
                      <input
                        type="number"
                        defaultValue={f.requested_km}
                        onChange={(e) =>
                          setEditMap((prev) => ({
                            ...prev,
                            [f.id]: { ...prev[f.id], km: e.target.value },
                          }))
                        }
                        className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                      />
                      <button
                        onClick={() => handleFranchiseApproval(f, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                      >
                        <Check className="w-4 h-4" /> Approve
                      </button>
                      <button
                        onClick={() => handleFranchiseApproval(f, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold cursor-pointer"
                      >
                        <X className="w-4 h-4" /> Not Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(approvalSubTab === 'device_expansion' || approvalSubTab === 'area_expansion') && (
              <div className="space-y-3">
                {expansionRequests
                  .filter(
                    (r) =>
                      r.status === 'pending' &&
                      r.request_type === (approvalSubTab === 'device_expansion' ? 'device' : 'area') &&
                      matchesCity(r.city)
                  )
                  .map((r) => {
                    const reqFranchise = profiles.find((p) => p.id === r.franchise_id);
                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm"
                      >
                        <div>
                          <p className="font-bold">
                            City: {r.city} {reqFranchise ? `— ${reqFranchise.full_name}` : ''}
                          </p>
                          <p className="text-slate-400">
                            Requested Extra {r.request_type.toUpperCase()}: {r.requested_value}
                            {reqFranchise?.mobile ? ` • Mobile: ${reqFranchise.mobile}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            defaultValue={r.requested_value}
                            onChange={(e) =>
                              setEditMap((prev) => ({ ...prev, [r.id]: { val: e.target.value } }))
                            }
                            className="w-20 px-2 py-1 rounded bg-slate-900 border border-slate-700"
                          />
                          <button
                            onClick={() => handleExpansionApproval(r, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleExpansionApproval(r, 'rejected')}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: FRANCHISE LIST (WITH TOTAL CLIENTS & DEVICES COUNT + DIRECT REPORT JUMP) */}
        {activeTab === 'franchises' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold text-amber-400">Franchise List ({allFranchises.length})</h2>
              <span className="text-xs text-slate-400">
                हर फ़्रेंचाइज़ी के पास कुल कितने क्लाइंट और डिवाइस हैं, यहाँ से सीधे देखें
              </span>
            </div>
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Franchise Name</th>
                  <th className="py-2 pr-3">City</th>
                  <th className="py-2 pr-3">Clients Count</th>
                  <th className="py-2 pr-3">Active / Quota Dev</th>
                  <th className="py-2 pr-3">Contact</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {allFranchises.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5 pr-3 font-semibold text-white">{f.full_name}</td>
                    <td className="py-2.5 pr-3">{f.city}</td>
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => {
                          setMonitoringSourceFilter(f.id);
                          setReportClientVideo(null);
                          setActiveTab('monitoring');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-extrabold text-xs cursor-pointer"
                      >
                        {f.clientCount} Clients →
                      </button>
                    </td>
                    <td className="py-2.5 pr-3">
                      {f.deviceCount} / {f.approved_devices} Dev • {f.approved_km} KM
                    </td>
                    <td className="py-2.5 pr-3">
                      {f.mobile ? (
                        <a
                          href={`https://wa.me/91${f.mobile}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> {f.mobile}
                        </a>
                      ) : (
                        <span className="text-slate-500">No Mobile</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-bold text-xs">{f.status}</td>
                    <td className="py-2.5 flex items-center gap-2">
                      <button
                        onClick={() => handleToggleBlock(f)}
                        className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-bold cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5 inline mr-1" />
                        {f.status === 'blocked' ? 'Unblock' : 'Block'}
                      </button>
                      <button
                        onClick={() => handleDeleteProfile(f.id)}
                        className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: CLIENT LIST */}
        {activeTab === 'clients' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-emerald-400">Client List ({allClients.length})</h2>
                <span className="text-xs text-slate-400">
                  ड्रॉपडाउन से My Clients या किसी भी फ़्रेंचाइज़ी के क्लाइंट देखें; नाम पर क्लिक कर User ID / Password देखें
                </span>
              </div>

              <select
                value={clientSourceFilter}
                onChange={(e) => setClientSourceFilter(e.target.value)}
                className="px-4 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-xs sm:text-sm font-semibold text-white outline-none"
              >
                <option value="ALL">All Clients ({rawClients.length})</option>
                <option value="OWN_ADMIN">My Clients — Add Video ({ownClientsCount})</option>
                {franchiseWithCounts.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.full_name} ({f.city || 'City'}) — {f.clientCount} Clients
                  </option>
                ))}
              </select>
            </div>

            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Client Name / Business</th>
                  <th className="py-2 pr-3">Mobile Number</th>
                  <th className="py-2 pr-3">Package Days</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {allClients.map((c) => {
                  const pkg = getClientPackageInfo(c);
                  return (
                    <tr key={c.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => setSelectedClient(c)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-semibold text-amber-400 group-hover:underline">
                            {c.full_name || c.business_name || '-'}
                          </p>
                          <p className="text-xs text-slate-400">
                            {c.business_name ? `${c.business_name} • ` : ''}
                            {c.city || '-'}
                          </p>
                        </button>
                      </td>
                      <td className="py-2.5 pr-3">
                        {c.mobile ? (
                          <a
                            href={`https://wa.me/91${c.mobile}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> {c.mobile}
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-white">{pkg.packageText}</p>
                        {pkg.subText && <p className="text-xs text-slate-400">{pkg.subText}</p>}
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-bold text-xs">{c.status}</td>
                      <td className="py-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedClient(c)}
                          className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> ID / Pass
                        </button>
                        <button
                          onClick={() => handleToggleBlock(c)}
                          className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          {c.status === 'blocked' ? 'Unblock' : 'Block'}
                        </button>
                        <button
                          onClick={() => handleDeleteProfile(c.id)}
                          className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {allClients.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No clients found for this selection.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 6: MONITORING (PROOF-OF-PLAY REPORT + 1-DAY TIME BAR + LIVE FLEET MAP WITH REFRESH & DEVICE CONTROL) */}
        {activeTab === 'monitoring' && (
          <div className="space-y-5">
            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Total Devices</p>
                <p className="text-2xl font-extrabold text-sky-400">{filteredDevices.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Total Franchises</p>
                <p className="text-2xl font-extrabold text-emerald-400">{allFranchises.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Today&apos;s Total Plays</p>
                <p className="text-2xl font-extrabold text-amber-400">{todayTotalPlays}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Total Plays Logged</p>
                <p className="text-2xl font-extrabold text-white">{filteredPlayLogs.length}</p>
              </div>
            </div>

            {/* Sub-Navigation & Franchise Filter */}
            {!reportClientVideo && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMonitoringSubView('clients')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      monitoringSubView === 'clients'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Users className="w-4 h-4" /> Client Ad Performance ({clientMonitoringRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitoringSubView('live_map')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      monitoringSubView === 'live_map'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Radio className="w-4 h-4" /> Live Fleet View ({filteredDevices.length} Autos)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={monitoringSourceFilter}
                    onChange={(e) => setMonitoringSourceFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-500/40 text-xs font-semibold text-white outline-none"
                  >
                    <option value="ALL">All Franchises &amp; Direct</option>
                    <option value="OWN_ADMIN">Direct / Super Admin Ads</option>
                    {franchiseWithCounts.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.full_name} ({f.city}) — {f.clientCount} Clients
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={loadAllData}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              </div>
            )}

            {/* VIEW A: CLIENT-WISE SUMMARY LIST */}
            {!reportClientVideo && monitoringSubView === 'clients' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-bold text-base text-white">
                      Client Playback Summary — {cityFilter === 'ALL_INDIA' ? 'All India' : cityFilter}
                    </h3>
                    <p className="text-xs text-slate-400">
                      किसी भी क्लाइंट पर क्लिक करके तारीख-वार रिपोर्ट, वन-डे टाइम स्लाइडर और ऑटो लोकेशन मैप देखें
                    </p>
                  </div>
                </div>

                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-3">Client / Business Name</th>
                      <th className="py-2.5 pr-3">City / Franchise</th>
                      <th className="py-2.5 pr-3">Today&apos;s Plays</th>
                      <th className="py-2.5 pr-3">Total Plays</th>
                      <th className="py-2.5 pr-3">Last Active</th>
                      <th className="py-2.5">Report &amp; Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {clientMonitoringRows.map((row) => (
                      <tr
                        key={row.video.id}
                        onClick={() => {
                          setReportClientVideo(row);
                          setDatePreset('today');
                          setStartDate(todayStr);
                          setEndDate(todayStr);
                          setSelectedHour('all');
                          setFocusedMapCoords(null);
                        }}
                        className="hover:bg-slate-800/60 transition cursor-pointer"
                      >
                        <td className="py-3 pr-3">
                          <p className="font-bold text-amber-400 hover:underline">{row.shopName}</p>
                          <p className="text-[11px] text-slate-400">{row.ownerName}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="text-slate-200 font-medium">{row.city}</p>
                          <p className="text-[11px] text-slate-400">{row.sourceLabel}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-extrabold">
                            {row.todayPlays} Plays
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-bold text-white">{row.totalPlays}</td>
                        <td className="py-3 pr-3 text-xs text-slate-400">
                          {row.lastPlayedAt ? new Date(row.lastPlayedAt).toLocaleDateString() : 'Not played yet'}
                        </td>
                        <td className="py-3">
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold">
                            <MapPin className="w-3.5 h-3.5" /> View Report
                          </span>
                        </td>
                      </tr>
                    ))}
                    {clientMonitoringRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No client ads found for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* VIEW B: DRILL-DOWN CLIENT PERFORMANCE REPORT + SMART 1-DAY TIME BAR + SIDE-BY-SIDE MAP */}
            {reportClientVideo && (
              <div className="space-y-5">
                <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setReportClientVideo(null)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                      <h3 className="text-lg font-bold text-amber-400">
                        Ad Performance Report — {reportClientVideo.shopName}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Owner: {reportClientVideo.ownerName} • {reportClientVideo.sourceLabel}
                      </p>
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
                        <Calendar className="w-4 h-4 text-amber-400" /> Date Filter:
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
                              ? 'bg-amber-500 text-slate-950'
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
                          All Day ({playLogs.filter((l) => l.video_id === reportClientVideo.video.id && toLocalDateStr(l.played_at) === startDate).length})
                        </button>
                        {Array.from({ length: 24 }, (_, hr) => {
                          const hrCount = playLogs.filter(
                            (l) =>
                              l.video_id === reportClientVideo.video.id &&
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
                                  ? 'bg-sky-500 text-slate-950 font-bold'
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

                {/* Split Layout: Left = Date-Wise Count Table | Right = Auto Route & Pin Map */}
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
                          <th className="py-2">Autos</th>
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
                            <td className="py-2.5 text-slate-300">{dRow.devicesUsed.size} Auto(s)</td>
                            <td className="py-2.5">
                              {dRow.sampleLat && dRow.sampleLng ? (
                                <span className="text-amber-400 hover:underline inline-flex items-center gap-1 text-xs font-bold">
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold cursor-pointer disabled:opacity-50"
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

            {/* VIEW C: LIVE FLEET VIEW (ALL AUTOS WITH REFRESH BUTTON & DEVICE CONTROL PANEL) */}
            {!reportClientVideo && monitoringSubView === 'live_map' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <h3 className="font-bold text-sm text-emerald-400 flex items-center gap-2">
                      <Radio className="w-4 h-4" /> Fleet Autos ({filteredDevices.length})
                    </h3>
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                      {filteredDevices.map((d) => {
                        const dLastLog = playLogs.find((l) => l.device_id === d.id || l.device_id === d.device_code);
                        const dLat = d.lat || dLastLog?.lat || 23.1765;
                        const dLng = d.lng || dLastLog?.lng || 75.7885;
                        const isSelected = activeControlDevice?.id === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setSelectedLiveDevice({ ...d, lat: dLat, lng: dLng })}
                            className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500/15 border-amber-400'
                                : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm text-white">
                                {d.vehicle_number || d.vehicle_no || d.device_code} ({d.city})
                              </span>
                              <span
                                className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                                  d.status === 'active'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {d.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">
                              Driver: {d.owner_name || '-'} • {d.owner_phone || d.owner_contact || '-'}
                            </p>
                            <p className="text-[11px] font-mono text-amber-400 mt-1">
                              GPS: {Number(dLat).toFixed(4)}, {Number(dLng).toFixed(4)}
                            </p>
                          </button>
                        );
                      })}
                      {filteredDevices.length === 0 && (
                        <p className="text-xs text-slate-400 py-6 text-center">No devices found.</p>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-amber-400 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" />
                        {activeControlDevice
                          ? `Live Pin: ${activeControlDevice.vehicle_number || activeControlDevice.device_code} (${activeControlDevice.city} • ${activeControlDevice.owner_name || 'Owner'})`
                          : `Live Fleet Map — ${cityFilter === 'ALL_INDIA' ? 'All India' : cityFilter}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-400">
                          {Number(activeControlDevice?.lat || 23.1765).toFixed(5)},{' '}
                          {Number(activeControlDevice?.lng || 75.7885).toFixed(5)}
                        </span>
                        <button
                          type="button"
                          onClick={handleRefreshMap}
                          disabled={refreshingMap}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshingMap ? 'animate-spin' : ''}`} />
                          {refreshingMap ? 'Refreshing...' : 'Refresh Location'}
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 min-h-[380px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                      <iframe
                        key={`${activeControlDevice?.id}-${activeControlDevice?.lat}-${activeControlDevice?.lng}`}
                        title="Live Admin Fleet Map"
                        width="100%"
                        height="100%"
                        className="min-h-[380px]"
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                          Number(activeControlDevice?.lng || 75.7885) - 0.015
                        }%2C${Number(activeControlDevice?.lat || 23.1765) - 0.015}%2C${
                          Number(activeControlDevice?.lng || 75.7885) + 0.015
                        }%2C${Number(activeControlDevice?.lat || 23.1765) + 0.015}&layer=mapnik&marker=${
                          activeControlDevice?.lat || 23.1765
                        }%2C${activeControlDevice?.lng || 75.7885}`}
                      />
                    </div>
                  </div>
                </div>

                {/* DEVICE CONTROL PANEL (OWNER DETAILS, VOLUME +/- & REMOTE REBOOT/SHUTDOWN) */}
                {activeControlDevice && (
                  <DeviceControlPanel
                    key={activeControlDevice.id}
                    device={activeControlDevice}
                    onUpdate={loadAllData}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CLIENT CREDENTIALS MODAL */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-amber-400 flex items-center gap-2">
                <KeyRound className="w-5 h-5" /> Client Login Details
              </h3>
              <button
                onClick={() => setSelectedClient(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs sm:text-sm">
              <p><strong>Business:</strong> {selectedClient.business_name || '-'}</p>
              <p><strong>Owner:</strong> {selectedClient.full_name || '-'}</p>
              <p><strong>City / Mobile:</strong> {selectedClient.city} | {selectedClient.mobile || '-'}</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 font-mono text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">User ID (Email):</span>
                <span className="text-sky-400 font-bold text-sm select-all">{selectedClient.email || '-'}</span>
              </div>
              <div className="pt-2 border-t border-slate-800">
                <span className="text-slate-400 block text-[11px]">Password:</span>
                {selectedClient.generated_password ? (
                  <span className="text-amber-400 font-bold text-base tracking-wider select-all">
                    {selectedClient.generated_password}
                  </span>
                ) : (
                  <span className="text-slate-400 font-sans text-xs">
                    क्लाइंट ने खुद साइन-अप किया था (उनका पासवर्ड सुरक्षित है)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCopyCredentials(selectedClient)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copy ID &amp; Pass
              </button>
              {selectedClient.mobile && (
                <a
                  href={`https://wa.me/91${selectedClient.mobile}?text=${encodeURIComponent(
                    `Hello ${selectedClient.business_name || selectedClient.full_name},\n\nYour ADONGO Client Dashboard account is ready for ad monitoring:\nLogin Link: ${
                      typeof window !== 'undefined' ? `${window.location.origin}/client-login` : 'https://adongo.store/client-login'
                    }\nUser ID: ${selectedClient.email}\nPassword: ${
                      selectedClient.generated_password || '(Your self-created password)'
                    }`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" /> Send on WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}