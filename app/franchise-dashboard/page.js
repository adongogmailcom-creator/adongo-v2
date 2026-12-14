'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '@/lib/supabase';
import DashboardNav from '@/components/DashboardNav';
import DeviceControlPanel from '@/components/DeviceControlPanel';
import {
  MonitorSmartphone,
  QrCode,
  FolderKanban,
  Video,
  Megaphone,
  CheckSquare,
  Users,
  Activity,
  PlusCircle,
  AlertTriangle,
  MessageCircle,
  Ban,
  Trash2,
  KeyRound,
  Wifi,
  Bluetooth,
  Battery,
  MapPin,
  Crosshair,
  Check,
  X,
  Loader2,
  PlayCircle,
  PauseCircle,
  ChevronDown,
  ChevronUp,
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

export default function FranchiseDashboardPage() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [franchise, setFranchise] = useState(null);
  const [activeTab, setActiveTab] = useState('devices');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [refreshingMap, setRefreshingMap] = useState(false);

  // Data States (Strictly City-Scoped)
  const [devices, setDevices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupMembers, setGroupMembers] = useState([]);
  const [clients, setClients] = useState([]);
  const [videos, setVideos] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [playLogs, setPlayLogs] = useState([]);
  const [myRequests, setMyRequests] = useState([]);

  // 1. Device Configure States
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrToken, setQrToken] = useState('');
  const [scannedDeviceCode, setScannedDeviceCode] = useState('');
  const [generatingQr, setGeneratingQr] = useState(false);
  const [deviceForm, setDeviceForm] = useState({
    vehicle_no: '',
    owner_name: '',
    owner_contact: '',
    kiosk_pin: '1234',
  });
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [pinModalDevice, setPinModalDevice] = useState(null);
  const [newPin, setNewPin] = useState('');

  // 2. Groups States
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDeviceIds, setNewGroupDeviceIds] = useState([]);
  const [editingGroup, setEditingGroup] = useState(null);

  // 3. Add Video States
  const [videoForm, setVideoForm] = useState({
    shop_owner_name: '',
    shop_name: '',
    shop_category: '',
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

  // 4. Campaign States
  const [campForm, setCampForm] = useState({
    video_id: '',
    target_scope: 'all_devices',
    target_ids: [],
  });

  // 6. Selected Client Modal State
  const [selectedClient, setSelectedClient] = useState(null);

  // 7. MONITORING & PROOF-OF-PLAY STATES
  const [todayStr, setTodayStr] = useState('');
  const [monitoringSubView, setMonitoringSubView] = useState('clients'); // 'clients' | 'live_map'
  const [monitoringSourceFilter, setMonitoringSourceFilter] = useState('ALL');
  const [reportClientVideo, setReportClientVideo] = useState(null);
  const [datePreset, setDatePreset] = useState('today'); // 'today' | '7days' | 'month' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedHour, setSelectedHour] = useState('all');
  const [focusedMapCoords, setFocusedMapCoords] = useState(null);
  const [selectedLiveDevice, setSelectedLiveDevice] = useState(null);

  useEffect(() => {
    const today = toLocalDateStr(new Date());
    setTodayStr(today);
    setStartDate(today);
    setEndDate(today);
  }, []);

  // 8. Expansion Request States
  const [expForm, setExpForm] = useState({
    request_type: 'device',
    requested_value: 5,
  });

  const loadCityData = useCallback(async (prof) => {
    if (!prof) return;
    const [dRes, gRes, gmRes, cRes, vRes, campRes, logRes, reqRes] = await Promise.all([
      supabase.from('devices').select('*').eq('franchise_id', prof.id).order('created_at', { ascending: false }),
      supabase.from('device_groups').select('*').eq('franchise_id', prof.id).order('created_at', { ascending: false }),
      supabase.from('group_members').select('*'),
      supabase.from('profiles').select('*').eq('role', 'client').ilike('city', prof.city).order('created_at', { ascending: false }),
      supabase.from('videos').select('*').ilike('city', prof.city).order('created_at', { ascending: false }),
      supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
      supabase
        .from('ad_play_logs')
        .select('*')
        .ilike('city', prof.city)
        .order('played_at', { ascending: false })
        .limit(5000),
      supabase.from('expansion_requests').select('*').eq('franchise_id', prof.id).order('created_at', { ascending: false }),
    ]);

    if (dRes.data) {
      setDevices(dRes.data);
      // Update selected device live coords if open
      setSelectedDevice((prev) => (prev ? dRes.data.find((x) => x.id === prev.id) || prev : null));
      setSelectedLiveDevice((prev) => {
        if (!prev) return null;
        const updated = dRes.data.find((x) => x.id === prev.id);
        return updated ? { ...updated, lat: updated.lat || prev.lat, lng: updated.lng || prev.lng } : prev;
      });
    }
    if (gRes.data) setGroups(gRes.data);
    if (gmRes.data) setGroupMembers(gmRes.data);
    if (cRes.data) setClients(cRes.data);
    if (vRes.data) setVideos(vRes.data);
    if (campRes.data) {
      setCampaigns(
        campRes.data.filter(
          (c) =>
            c.franchise_id === prof.id ||
            (c.created_by_role === 'admin' &&
              (c.target_scope === 'all_india' ||
                (c.city && c.city.toLowerCase() === prof.city.toLowerCase())))
        )
      );
    }
    if (logRes.data) setPlayLogs(logRes.data);
    if (reqRes.data) setMyRequests(reqRes.data);
  }, []);

  // Manual Refresh Handler for Live Map Coordinates
  const handleRefreshMap = async () => {
    if (!franchise || refreshingMap) return;
    setRefreshingMap(true);
    setFocusedMapCoords(null);
    await loadCityData(franchise);
    setRefreshingMap(false);
    setMsg({ type: 'success', text: 'Live GPS location refreshed!' });
  };

  useEffect(() => {
    const checkFranchise = async () => {
      const { data } = await supabase.auth.getUser();
      if (!data?.user) {
        router.push('/franchise-login');
        return;
      }
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();

      if (!prof || prof.role !== 'franchise' || prof.status !== 'approved') {
        await supabase.auth.signOut();
        router.push('/franchise-login');
        return;
      }
      setFranchise(prof);
      setAuthChecking(false);
      loadCityData(prof);
    };
    checkFranchise();
  }, [router, loadCityData]);

  // 2-Day Package Expiry Alert
  const expiringSoonVideos = videos.filter((v) => {
    if (!v.expires_at) return false;
    const diffDays = (new Date(v.expires_at) - new Date()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 2;
  });

  // --- MONITORING AGGREGATIONS (Client-wise Summary without raw Video ID) ---
  const clientMonitoringRows = useMemo(() => {
    return videos.map((v) => {
      const vLogs = playLogs.filter((l) => l.video_id === v.id);
      const todayPlays = vLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;
      const latestLog = vLogs[0] || null;
      return {
        video: v,
        shopName: v.shop_name || 'Unnamed Business',
        ownerName: v.shop_owner_name || '-',
        mobile: v.mobile || '',
        status: v.status,
        todayPlays,
        totalPlays: vLogs.length,
        lastPlayedAt: latestLog?.played_at || null,
        latestLat: latestLog?.lat || v.geo_lat || 23.1765,
        latestLng: latestLog?.lng || v.geo_lng || 75.7885,
      };
    });
  }, [videos, playLogs, todayStr]);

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

  // Filtered Logs for the Selected Client Report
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

  // Date-wise breakdown for the Selected Client Report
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
      label: reportClientVideo?.shopName || franchise?.city || 'City Center',
    };
  }, [focusedMapCoords, filteredReportLogs, reportClientVideo, franchise]);

  // Active Device for Live Fleet Control Panel
  const activeControlDevice = useMemo(() => {
    const raw = selectedLiveDevice || devices[0] || null;
    if (!raw) return null;
    return {
      ...raw,
      owner_phone: raw.owner_phone || raw.owner_contact || '',
      vehicle_number: raw.vehicle_number || raw.vehicle_no || '',
    };
  }, [selectedLiveDevice, devices]);

  // --- 1. DEVICE CONFIGURE HANDLERS ---
  const handleStartAddDevice = () => {
    if (devices.length >= (franchise?.approved_devices || 0)) {
      setMsg({
        type: 'error',
        text: `Device limit reached (${devices.length}/${franchise?.approved_devices}). Please use "8. Request for Device & Area".`,
      });
      return;
    }
    setQrToken('');
    setScannedDeviceCode('');
    setDeviceForm({
      vehicle_no: '',
      owner_name: '',
      owner_contact: '',
      kiosk_pin: '1234',
    });
    setShowQrModal(true);
  };

  const handleGenerateDeviceQr = async (e) => {
    e.preventDefault();
    const cleanPhone = deviceForm.owner_contact.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setMsg({ type: 'error', text: 'कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।' });
      return;
    }

    const cleanPin = (deviceForm.kiosk_pin || '1234').trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setMsg({ type: 'error', text: 'Kiosk PIN 4 अंकों का होना चाहिए (जैसे 1234)।' });
      return;
    }

    setGeneratingQr(true);
    setMsg({ type: '', text: '' });

    const token = `ADG-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const franchiseDisplayName =
      franchise.business_name || franchise.full_name || `${franchise.city} Franchise`;

    const cleanVehicle = deviceForm.vehicle_no.trim().toUpperCase();
    const cleanOwner = deviceForm.owner_name.trim();

    const { error } = await supabase.from('devices').insert({
      device_code: token,
      pairing_token: token,
      franchise_id: franchise.id,
      city: franchise.city,
      vehicle_no: cleanVehicle,
      vehicle_number: cleanVehicle,
      owner_name: cleanOwner,
      owner_contact: cleanPhone,
      owner_phone: cleanPhone,
      kiosk_pin: cleanPin,
      status: 'inactive',
      last_ping: new Date().toISOString(),
    });

    setGeneratingQr(false);

    if (error) {
      setMsg({ type: 'error', text: `Supabase Save Error: ${error.message}` });
      return;
    }

    const qrPayload = JSON.stringify({
      franchise_id: franchise.id,
      franchise_name: franchiseDisplayName,
      city: franchise.city,
      kiosk_pin: cleanPin,
      pairing_token: token,
    });

    setQrToken(qrPayload);
    setScannedDeviceCode(token);
    setMsg({
      type: 'success',
      text: `डेटा Supabase में सेव हो गया है! अब टैबलेट से यह QR कोड स्कैन करें।`,
    });
    loadCityData(franchise);
  };

  const handleToggleDeviceBlock = async (dev) => {
    const nextStatus = dev.status === 'blocked' ? 'active' : 'blocked';
    await supabase.from('devices').update({ status: nextStatus }).eq('id', dev.id);
    setMsg({ type: 'success', text: `Device ${dev.device_code} is now ${nextStatus}.` });
    loadCityData(franchise);
  };

  const handleUpdatePin = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      setMsg({ type: 'error', text: 'Kiosk PIN must be exactly 4 digits.' });
      return;
    }
    await supabase.from('devices').update({ kiosk_pin: newPin }).eq('id', pinModalDevice.id);
    setMsg({ type: 'success', text: `Kiosk PIN updated for ${pinModalDevice.device_code}.` });
    setPinModalDevice(null);
    setNewPin('');
    loadCityData(franchise);
  };

  const handleDeleteDevice = async (dev) => {
    if (!confirm(`Delete device ${dev.device_code}?`)) return;
    await supabase.from('devices').delete().eq('id', dev.id);
    if (selectedDevice?.id === dev.id) setSelectedDevice(null);
    loadCityData(franchise);
  };

  // --- 2. GROUPS HANDLERS ---
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    let res = await supabase
      .from('device_groups')
      .insert({ franchise_id: franchise.id, city: franchise.city, name: newGroupName.trim() })
      .select()
      .single();

    if (res.error && res.error.message.includes('name')) {
      res = await supabase
        .from('device_groups')
        .insert({ franchise_id: franchise.id, city: franchise.city, group_name: newGroupName.trim() })
        .select()
        .single();
    }

    if (res.error) {
      setMsg({ type: 'error', text: res.error.message });
      return;
    }

    if (newGroupDeviceIds.length > 0 && res.data) {
      const rows = newGroupDeviceIds.map((devId) => ({
        group_id: res.data.id,
        device_id: devId,
      }));
      await supabase.from('group_members').insert(rows);
    }

    setNewGroupName('');
    setNewGroupDeviceIds([]);
    setMsg({ type: 'success', text: 'Device Group created!' });
    loadCityData(franchise);
  };

  const handleToggleGroupMember = async (groupId, deviceId) => {
    const exists = groupMembers.find((m) => m.group_id === groupId && m.device_id === deviceId);
    if (exists) {
      await supabase.from('group_members').delete().eq('id', exists.id);
    } else {
      await supabase.from('group_members').insert({ group_id: groupId, device_id: deviceId });
    }
    loadCityData(franchise);
  };

  const handleDeleteGroup = async (groupId) => {
    if (!confirm('Delete this group?')) return;
    await supabase.from('group_members').delete().eq('group_id', groupId);
    await supabase.from('device_groups').delete().eq('id', groupId);
    if (editingGroup?.id === groupId) setEditingGroup(null);
    loadCityData(franchise);
  };

  // --- 3. ADD VIDEO & DELETE VIDEO ---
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
          city: franchise.city,
          mobile: cleanMobile,
        }),
      });

      const clientData = await clientRes.json();
      if (!clientRes.ok) {
        throw new Error(clientData.error || 'Client account creation failed.');
      }

      const fileExt = videoFile.name.split('.').pop();
      const fileName = `franchise_${franchise.id}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('ad-videos')
        .upload(fileName, videoFile);

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const { data: urlData } = supabase.storage
        .from('ad-videos')
        .getPublicUrl(fileName);

      const videoCode = `ADG-VID-${Math.floor(1000 + Math.random() * 9000)}`;
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + Number(videoForm.package_days));
      const radiusValue = videoForm.geo_radius_meters ? Number(videoForm.geo_radius_meters) : null;

      const { error: insertError } = await supabase.from('videos').insert({
        video_code: videoCode,
        uploader_role: 'franchise',
        franchise_id: franchise.id,
        client_id: clientData.profile.id,
        city: franchise.city,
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
        text: `Video Uploaded (${videoCode})! ${credInfo}`,
      });

      setVideoForm((p) => ({
        ...p,
        shop_owner_name: '',
        shop_name: '',
        shop_category: '',
        email: '',
        mobile: '',
        video_url: '',
        geo_radius_meters: '',
      }));
      setVideoFile(null);
      e.target.reset();
      loadCityData(franchise);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setUploadingVideo(false);
    }
  };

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
    loadCityData(franchise);
  };

  // --- 4. CAMPAIGNS HANDLERS ---
  const handlePublishCampaign = async (e) => {
    e.preventDefault();
    if (!campForm.video_id) return;
    const { error } = await supabase.from('campaigns').insert({
      created_by_role: 'franchise',
      franchise_id: franchise.id,
      target_scope: campForm.target_scope,
      city: franchise.city,
      video_id: campForm.video_id,
      target_ids: campForm.target_ids,
      is_published: true,
    });
    if (error) setMsg({ type: 'error', text: error.message });
    else {
      setMsg({ type: 'success', text: 'Local Campaign Published!' });
      setCampForm({ video_id: '', target_scope: 'all_devices', target_ids: [] });
      loadCityData(franchise);
    }
  };

  const handleToggleLocalCampaign = async (camp) => {
    if (camp.created_by_role === 'admin') return;
    await supabase.from('campaigns').update({ is_published: !camp.is_published }).eq('id', camp.id);
    loadCityData(franchise);
  };

  // --- 5 & 6. CLIENT APPROVALS & LIST ---
  const handleClientStatus = async (clientId, status) => {
    const { data, error } = await supabase
      .from('profiles')
      .update({ status })
      .eq('id', clientId)
      .select();

    if (error) {
      setMsg({ type: 'error', text: `Update failed: ${error.message}` });
      return;
    }

    if (!data || data.length === 0) {
      setMsg({ type: 'error', text: 'Permission denied! डेटाबेस ने अपडेट ब्लॉक कर दिया (RLS Policy चेक करें)।' });
      return;
    }

    setMsg({ type: 'success', text: `Client status updated to ${status}.` });
    loadCityData(franchise);
  };

  const handleVideoApproval = async (videoId, status) => {
    await supabase.from('videos').update({ status }).eq('id', videoId);
    setMsg({ type: 'success', text: `Client video marked ${status}.` });
    loadCityData(franchise);
  };

  const handleDeleteClient = async (clientId) => {
    if (!confirm('Permanently delete this client?')) return;
    await supabase.from('profiles').delete().eq('id', clientId);
    if (selectedClient?.id === clientId) setSelectedClient(null);
    loadCityData(franchise);
  };

  const handleCopyCredentials = (c) => {
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/client-login` : 'https://adongo.store/client-login';
    const text = `ADONGO Client Login\nLogin Link: ${loginUrl}\nUser ID (Email): ${c.email}\nPassword: ${c.generated_password || '(Self-created by client)'}`;
    navigator.clipboard.writeText(text);
    setMsg({ type: 'success', text: 'Client Login ID & Password copied!' });
  };

  // --- 8. EXPANSION REQUEST ---
  const handleExpansionSubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('expansion_requests').insert({
      franchise_id: franchise.id,
      city: franchise.city,
      request_type: expForm.request_type,
      requested_value: Number(expForm.requested_value),
      status: 'pending',
    });
    if (error) setMsg({ type: 'error', text: error.message });
    else {
      setMsg({ type: 'success', text: 'Expansion request sent to Super Admin!' });
      loadCityData(franchise);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
      </div>
    );
  }

  const pendingClients = clients.filter((c) => c.status === 'pending');
  const pendingVideos = videos.filter((v) => v.status === 'pending');
  const todayTotalPlays = playLogs.filter((l) => toLocalDateStr(l.played_at) === todayStr).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <DashboardNav
        title={`Franchise Dashboard — ${franchise.city}`}
        roleBadge={`Quota: ${devices.length}/${franchise.approved_devices} Dev | ${franchise.approved_km} KM`}
      />

      <div className="max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {/* 2-Day Package Expiry Alert */}
        {expiringSoonVideos.length > 0 && (
          <div className="bg-amber-500/15 border border-amber-500/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm font-semibold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>2-Day Package Expiry Alert: {expiringSoonVideos.length} city ad(s) expiring soon!</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {expiringSoonVideos.map((v) => (
                <a
                  key={v.id}
                  href={`https://wa.me/91${v.mobile}?text=Hello%20${encodeURIComponent(
                    v.shop_name || 'Client'
                  )},%20your%20ADONGO%20video%20(${v.video_code})%20expires%20within%202%20days.%20Please%20renew.`}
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

        {/* 8 Franchise Menus */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { id: 'devices', label: '1. Device Configure', icon: MonitorSmartphone },
            { id: 'groups', label: '2. Groups', icon: FolderKanban },
            { id: 'add_video', label: '3. Add Video', icon: Video },
            { id: 'campaigns', label: '4. Campaigns', icon: Megaphone },
            { id: 'approvals', label: `5. Approvals (${pendingClients.length + pendingVideos.length})`, icon: CheckSquare },
            { id: 'clients', label: '6. Client List', icon: Users },
            { id: 'monitoring', label: '7. Monitoring', icon: Activity },
            { id: 'request', label: '8. Request Device/Area', icon: PlusCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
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

        {/* TAB 1: DEVICE CONFIGURE */}
        {activeTab === 'devices' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="text-lg font-bold text-sky-400">Device Configure ({franchise.city})</h2>
                <p className="text-xs text-slate-400">
                  Configured: {devices.length} / Approved Limit: {franchise.approved_devices}
                </p>
              </div>
              <button
                onClick={handleStartAddDevice}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                Add New Device (QR Pairing)
              </button>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Device ID (Click for Health &amp; Control)</th>
                    <th className="py-2">City Name</th>
                    <th className="py-2">Vehicle No.</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5">
                        <button
                          onClick={() => setSelectedDevice(d)}
                          className="font-mono font-bold text-sky-400 hover:underline cursor-pointer"
                        >
                          {d.device_code}
                        </button>
                      </td>
                      <td className="py-2.5">{d.city}</td>
                      <td className="py-2.5">{d.vehicle_number || d.vehicle_no}</td>
                      <td className="py-2.5">
                        <span
                          className={`uppercase text-xs font-bold ${
                            d.status === 'active'
                              ? 'text-emerald-400'
                              : d.status === 'blocked'
                              ? 'text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="py-2.5 flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleToggleDeviceBlock(d)}
                          className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5 inline mr-1" />
                          {d.status === 'blocked' ? 'Unblock' : 'Block'}
                        </button>
                        <button
                          onClick={() => {
                            setPinModalDevice(d);
                            setNewPin(d.kiosk_pin || '1234');
                          }}
                          className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 text-xs font-bold cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 inline mr-1" />
                          Change PIN
                        </button>
                        <button
                          onClick={() => handleDeleteDevice(d)}
                          className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {devices.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No devices paired yet. Click &ldquo;Add New Device&rdquo; to generate a QR code.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selectedDevice && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-900 border border-sky-500/40 rounded-2xl p-5">
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-sky-400">
                        Device Health: {selectedDevice.device_code}
                      </h3>
                      <button
                        onClick={() => setSelectedDevice(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <p><strong>Vehicle No.:</strong> {selectedDevice.vehicle_number || selectedDevice.vehicle_no}</p>
                    <p><strong>Owner Name:</strong> {selectedDevice.owner_name}</p>
                    <p>
                      <strong>Owner Contact:</strong>{' '}
                      <a
                        href={`https://wa.me/91${selectedDevice.owner_phone || selectedDevice.owner_contact}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-4 h-4" /> {selectedDevice.owner_phone || selectedDevice.owner_contact}
                      </a>
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2">
                        <Wifi className={selectedDevice.wifi_status ? 'text-emerald-400' : 'text-rose-400'} />
                        <span>Wi-Fi: {selectedDevice.wifi_status ? 'ON' : 'OFF'}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2">
                        <Bluetooth className={selectedDevice.bluetooth_status ? 'text-sky-400' : 'text-rose-400'} />
                        <span>Bluetooth: {selectedDevice.bluetooth_status ? 'ON' : 'OFF'}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2">
                        <Battery className="text-emerald-400" />
                        <span>Battery: {selectedDevice.battery_level ?? 0}%</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2">
                        <KeyRound className="text-amber-400" />
                        <span>Kiosk PIN: {selectedDevice.kiosk_pin}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-sky-400 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> Live Device Location ({Number(selectedDevice.lat || 23.1765).toFixed(4)}, {Number(selectedDevice.lng || 75.7885).toFixed(4)})
                      </span>
                      <button
                        type="button"
                        onClick={handleRefreshMap}
                        disabled={refreshingMap}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingMap ? 'animate-spin' : ''}`} />
                        {refreshingMap ? 'Refreshing...' : 'Refresh Location'}
                      </button>
                    </div>
                    <div className="rounded-xl overflow-hidden border border-slate-800 min-h-[260px] bg-slate-950">
                      <iframe
                        key={`${selectedDevice.id}-${selectedDevice.lat}-${selectedDevice.lng}`}
                        title="OpenStreetMap Live Location"
                        width="100%"
                        height="260"
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                          Number(selectedDevice.lng || 75.7885) - 0.01
                        }%2C${Number(selectedDevice.lat || 23.1765) - 0.01}%2C${
                          Number(selectedDevice.lng || 75.7885) + 0.01
                        }%2C${Number(selectedDevice.lat || 23.1765) + 0.01}&layer=mapnik&marker=${
                          selectedDevice.lat || 23.1765
                        }%2C${selectedDevice.lng || 75.7885}`}
                      />
                    </div>
                  </div>
                </div>

                {/* DEVICE CONTROL PANEL (OWNER DETAILS, VOLUME +/- & REMOTE REBOOT/SHUTDOWN) */}
                <DeviceControlPanel
                  key={selectedDevice.id}
                  device={selectedDevice}
                  onUpdate={() => loadCityData(franchise)}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 2: GROUPS */}
        {activeTab === 'groups' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateGroup} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold text-sky-400">Create Device Group</h2>
              <input
                required
                placeholder="Enter Group Name (e.g. Railway Station Route)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
              <div className="space-y-2 max-h-52 overflow-y-auto p-3 rounded-xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 font-semibold">Select Devices (1 device can be in multiple groups):</p>
                {devices.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newGroupDeviceIds.includes(d.id)}
                      onChange={(e) => {
                        setNewGroupDeviceIds((prev) =>
                          e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                        );
                      }}
                      className="accent-sky-500"
                    />
                    <span className="font-mono text-sky-300">{d.device_code}</span> ({d.vehicle_number || d.vehicle_no})
                  </label>
                ))}
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Save Group
              </button>
            </form>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-lg font-bold text-white">Group List ({groups.length})</h2>
              <div className="space-y-3">
                {groups.map((g) => {
                  const members = groupMembers.filter((m) => m.group_id === g.id);
                  return (
                    <div key={g.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-bold text-sm">{g.name || g.group_name}</p>
                          <p className="text-xs text-slate-400">Total Devices: {members.length}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setEditingGroup(editingGroup?.id === g.id ? null : g)}
                            className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold cursor-pointer"
                          >
                            Add / Remove Devices
                          </button>
                          <button
                            onClick={() => handleDeleteGroup(g.id)}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {editingGroup?.id === g.id && (
                        <div className="pt-2 border-t border-slate-800 space-y-1.5">
                          {devices.map((d) => {
                            const checked = members.some((m) => m.device_id === d.id);
                            return (
                              <label key={d.id} className="flex items-center gap-2 text-xs cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleGroupMember(g.id, d.id)}
                                  className="accent-emerald-500"
                                />
                                <span className="font-mono text-sky-400">{d.device_code}</span> — {d.vehicle_number || d.vehicle_no}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ADD VIDEO */}
        {activeTab === 'add_video' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleAddVideo} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-sky-400">Add City Client Video ({franchise.city})</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Client Email से ऑटोमेटिक लॉगिन अकाउंट और पासवर्ड बन जाएगा (Client List में दिखेगा)।
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <input
                    required
                    placeholder="Shop Owner Name"
                    value={videoForm.shop_owner_name}
                    onChange={(e) => setVideoForm({ ...videoForm, shop_owner_name: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    placeholder="Shop / Business Name"
                    value={videoForm.shop_name}
                    onChange={(e) => setVideoForm({ ...videoForm, shop_name: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <input
                    required
                    placeholder="Shop Category"
                    value={videoForm.shop_category}
                    onChange={(e) => setVideoForm({ ...videoForm, shop_category: e.target.value })}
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
                    type="email"
                    placeholder="Client Email (Auto Login User ID)"
                    value={videoForm.email}
                    onChange={(e) => setVideoForm({ ...videoForm, email: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                  <select
                    value={videoForm.package_days}
                    onChange={(e) => setVideoForm({ ...videoForm, package_days: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  >
                    {[7, 14, 21, 28, 35, 56, 84, 182, 364].map((d) => (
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
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-300 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-sky-500 file:text-slate-950 hover:file:bg-sky-600 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Geo-Fence Trigger (Optional) */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" /> OpenStreetMap Geo-Fence Trigger (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={handleUseCurrentGps}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 cursor-pointer"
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
                          <option key={r} value={r}>{r} m</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={uploadingVideo}
                  className="w-full px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {uploadingVideo && <Loader2 className="w-4 h-4 animate-spin" />}
                  {uploadingVideo ? 'Creating Client & Uploading Video...' : 'Upload Video & Create Client Login'}
                </button>
              </form>

              {/* Live Map Preview */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-sky-400 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" /> Selected Geo-Fence Pin Preview
                  </span>
                  <span className="font-mono text-slate-400">
                    {videoForm.geo_lat || 23.1765}, {videoForm.geo_lng || 75.7885} ({videoForm.geo_radius_meters ? `${videoForm.geo_radius_meters}m` : 'No Geo-Fence'})
                  </span>
                </div>
                <div className="flex-1 min-h-[340px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <iframe
                    title="OpenStreetMap Geo-Fence Preview"
                    width="100%"
                    height="100%"
                    className="min-h-[340px]"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                      Number(videoForm.geo_lng || 75.7885) - 0.01
                    }%2C${Number(videoForm.geo_lat || 23.1765) - 0.01}%2C${
                      Number(videoForm.geo_lng || 75.7885) + 0.01
                    }%2C${Number(videoForm.geo_lat || 23.1765) + 0.01}&layer=mapnik&marker=${
                      videoForm.geo_lat || 23.1765
                    }%2C${videoForm.geo_lng || 75.7885}`}
                  />
                </div>
              </div>
            </div>

            {/* CLICKABLE CITY UPLOADED VIDEOS LIST */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowVideoList((prev) => !prev)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-800/50 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Video className="w-5 h-5 text-sky-400" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      Uploaded Videos List — {franchise.city} ({videos.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Click to view all city client videos, Video IDs, package details &amp; delete option
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">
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
                        <th className="py-2 pr-3">Client / Shop</th>
                        <th className="py-2 pr-3">Package &amp; Expiry</th>
                        <th className="py-2 pr-3">Mobile</th>
                        <th className="py-2 pr-3">Geo-Fence</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {videos.map((v) => (
                        <tr key={v.id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-sky-400">{v.video_code}</td>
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
                      {videos.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            No videos uploaded in {franchise.city} yet.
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

        {/* TAB 4: CAMPAIGNS */}
        {activeTab === 'campaigns' && (
          <div className="space-y-6">
            <form onSubmit={handlePublishCampaign} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-sky-400">Publish Local City Campaign</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <select
                  required
                  value={campForm.video_id}
                  onChange={(e) => setCampForm({ ...campForm, video_id: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  <option value="">Select Approved Video ID</option>
                  {videos
                    .filter((v) => v.status === 'approved')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.video_code} — {v.shop_name}
                      </option>
                    ))}
                </select>
                <select
                  value={campForm.target_scope}
                  onChange={(e) => setCampForm({ ...campForm, target_scope: e.target.value, target_ids: [] })}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                >
                  <option value="all_devices">All City Devices</option>
                  <option value="selected_devices">Selected Devices</option>
                  <option value="all_groups">All Groups</option>
                  <option value="selected_group">Selected Group</option>
                </select>
              </div>

              {campForm.target_scope === 'selected_devices' && (
                <div className="flex flex-wrap gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  {devices.map((d) => (
                    <label key={d.id} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={campForm.target_ids.includes(d.id)}
                        onChange={(e) =>
                          setCampForm((prev) => ({
                            ...prev,
                            target_ids: e.target.checked
                              ? [...prev.target_ids, d.id]
                              : prev.target_ids.filter((id) => id !== d.id),
                          }))
                        }
                      />
                      {d.device_code}
                    </label>
                  ))}
                </div>
              )}

              {campForm.target_scope === 'selected_group' && (
                <select
                  required
                  value={campForm.target_ids[0] || ''}
                  onChange={(e) => setCampForm({ ...campForm, target_ids: [e.target.value] })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                >
                  <option value="">Select Target Group</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name || g.group_name}</option>
                  ))}
                </select>
              )}

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Publish Local Campaign
              </button>
            </form>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-bold mb-3">Campaigns Running in {franchise.city}</h3>
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Source</th>
                    <th className="py-2">Target Scope</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 font-bold uppercase text-xs">
                        {c.created_by_role === 'admin' ? (
                          <span className="text-amber-400">Super Admin (Locked)</span>
                        ) : (
                          <span className="text-sky-400">Franchise Local</span>
                        )}
                      </td>
                      <td className="py-2.5 uppercase">{c.target_scope}</td>
                      <td className="py-2.5">
                        <span className={c.is_published ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                          {c.is_published ? 'Published' : 'Unpublished'}
                        </span>
                      </td>
                      <td className="py-2.5">
                        {c.created_by_role === 'admin' ? (
                          <span className="text-xs text-slate-500">Cannot Pause/Block</span>
                        ) : (
                          <button
                            onClick={() => handleToggleLocalCampaign(c)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer"
                          >
                            {c.is_published ? <PauseCircle className="w-4 h-4 text-rose-400" /> : <PlayCircle className="w-4 h-4 text-emerald-400" />}
                            {c.is_published ? 'Unpublish' : 'Publish'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: APPROVALS (CITY CLIENTS & VIDEOS) */}
        {activeTab === 'approvals' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold text-emerald-400">Pending Client Sign-Ups ({pendingClients.length})</h2>
              {pendingClients.length === 0 && <p className="text-xs text-slate-400">No pending client sign-ups.</p>}
              {pendingClients.map((c) => (
                <div key={c.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                  <div>
                    <p className="font-bold">{c.business_name} — {c.full_name}</p>
                    <p className="text-slate-400">{c.shop_category} | {c.mobile || 'No Mobile'} | {c.campaign_days} Days</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleClientStatus(c.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> Approve
                    </button>
                    <button
                      onClick={() => handleClientStatus(c.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold cursor-pointer"
                    >
                      <X className="w-4 h-4" /> Not Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold text-amber-400">Pending Client Videos / Upgrades ({pendingVideos.length})</h2>
              {pendingVideos.length === 0 && <p className="text-xs text-slate-400">No pending client videos.</p>}
              {pendingVideos.map((v) => (
                <div key={v.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                  <div>
                    <p className="font-bold">{v.video_code} — {v.shop_name}</p>
                    <p className="text-slate-400">
                      {v.package_days} Days | Geo-Fence: {v.geo_radius_meters ? `${v.geo_radius_meters}m` : 'None'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleVideoApproval(v.id, 'approved')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                    >
                      Approve Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: CLIENT LIST */}
        {activeTab === 'clients' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold text-emerald-400">City Clients ({clients.length})</h2>
              <span className="text-xs text-slate-400">
                किसी भी क्लाइंट के नाम पर क्लिक करके उसका User ID और Password देखें
              </span>
            </div>
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2">Business / Owner (Click for ID &amp; Pass)</th>
                  <th className="py-2">Contact</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedClient(c)}
                        className="text-left group cursor-pointer"
                      >
                        <p className="font-semibold text-sky-400 group-hover:underline">
                          {c.business_name || c.full_name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {c.full_name} {c.shop_category ? `• ${c.shop_category}` : ''}
                        </p>
                      </button>
                    </td>
                    <td className="py-2.5">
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
                        <span className="text-slate-500">No Mobile</span>
                      )}
                    </td>
                    <td className="py-2.5 uppercase font-bold text-xs">{c.status}</td>
                    <td className="py-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedClient(c)}
                        className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> ID / Pass
                      </button>
                      <button
                        onClick={() => handleClientStatus(c.id, c.status === 'blocked' ? 'approved' : 'blocked')}
                        className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-bold cursor-pointer"
                      >
                        {c.status === 'blocked' ? 'Unblock' : 'Block'}
                      </button>
                      <button
                        onClick={() => handleDeleteClient(c.id)}
                        className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
                {clients.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No clients in {franchise.city} yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 7: MONITORING (PROOF-OF-PLAY STATEMENT + 1-DAY TIME BAR + LIVE FLEET MAP & DEVICE CONTROL) */}
        {activeTab === 'monitoring' && (
          <div className="space-y-5">
            {/* Top 4 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">City Devices</p>
                <p className="text-2xl font-extrabold text-sky-400">{devices.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">City Clients</p>
                <p className="text-2xl font-extrabold text-emerald-400">{clients.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Today&apos;s City Plays</p>
                <p className="text-2xl font-extrabold text-amber-400">{todayTotalPlays}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400">Total Plays Logged</p>
                <p className="text-2xl font-extrabold text-white">{playLogs.length}</p>
              </div>
            </div>

            {/* Sub-Navigation: Client Performance List vs Live Fleet Map */}
            {!reportClientVideo && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMonitoringSubView('clients')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      monitoringSubView === 'clients'
                        ? 'bg-sky-500 text-slate-950'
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
                    <Radio className="w-4 h-4" /> Live Fleet View ({devices.length} Autos)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => loadCityData(franchise)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 cursor-pointer"
                >
                  Refresh Logs
                </button>
              </div>
            )}

            {/* VIEW A: CLIENT-WISE SUMMARY LIST */}
            {!reportClientVideo && monitoringSubView === 'clients' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-bold text-base text-white">
                      Client Playback Summary — {franchise.city}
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
                      <th className="py-2.5 pr-3">Owner</th>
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
                          <p className="font-bold text-sky-400 hover:underline">{row.shopName}</p>
                          <p className="text-[11px] text-slate-400">{row.video.shop_category || 'Advertisement'}</p>
                        </td>
                        <td className="py-3 pr-3 text-slate-300">{row.ownerName}</td>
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
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">
                            <MapPin className="w-3.5 h-3.5" /> View Report
                          </span>
                        </td>
                      </tr>
                    ))}
                    {clientMonitoringRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No client ads found in {franchise.city}.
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
                {/* Report Header & Back Button */}
                <div className="bg-slate-900 border border-sky-500/40 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setReportClientVideo(null)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                      <h3 className="text-lg font-bold text-sky-400">
                        Ad Performance Report — {reportClientVideo.shopName}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Owner: {reportClientVideo.ownerName} • City: {franchise.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-right">
                      <span className="block text-[11px] text-emerald-300">Selected Range Plays</span>
                      <span className="text-xl font-extrabold text-white">{filteredReportLogs.length}</span>
                    </div>
                  </div>
                </div>

                {/* Custom Date Filter Bar */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400 flex items-center gap-1 mr-1">
                        <Calendar className="w-4 h-4 text-sky-400" /> Date Filter:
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
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-slate-950 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    {/* Custom Start & End Date Inputs */}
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
                          घंटे के हिसाब से ऑटो की लोकेशन देखने के लिए समय चुनें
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
                      Multi-day range selected — Hourly Time Bar automatically disabled for fast performance. (Select a single date to enable Time Bar)
                    </div>
                  )}
                </div>

                {/* Split Layout: Left = Date-Wise Count Table | Right = Auto Route & Pin Map */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: Date-Wise Playback Table */}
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
                                <span className="text-sky-400 hover:underline inline-flex items-center gap-1 text-xs font-bold">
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

                  {/* Right: Side-by-Side Auto Pin-Point Map with Refresh Button */}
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold cursor-pointer disabled:opacity-50"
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
                    <p className="text-[11px] text-slate-400">
                      किसी भी तारीख पर क्लिक करने से उस दिन की ऑटो लोकेशन दाईं तरफ़ मैप पर पिन-पॉइंट हो जाएगी।
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW C: LIVE FLEET MAP TAB (ALL CITY AUTOS, LIVE PINS & DEVICE CONTROL) */}
            {!reportClientVideo && monitoringSubView === 'live_map' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left List of City Autos */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <h3 className="font-bold text-sm text-emerald-400 flex items-center gap-2">
                      <Radio className="w-4 h-4" /> Active Autos in {franchise.city} ({devices.length})
                    </h3>
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                      {devices.map((d) => {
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
                                ? 'bg-sky-500/15 border-sky-400'
                                : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm text-white">
                                {d.vehicle_number || d.vehicle_no || d.device_code}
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
                              Driver: {d.owner_name || '-'} • {d.device_code}
                            </p>
                            <p className="text-[11px] font-mono text-sky-400 mt-1">
                              GPS: {Number(dLat).toFixed(4)}, {Number(dLng).toFixed(4)}
                            </p>
                          </button>
                        );
                      })}
                      {devices.length === 0 && (
                        <p className="text-xs text-slate-400 py-6 text-center">No devices paired in {franchise.city}.</p>
                      )}
                    </div>
                  </div>

                  {/* Right Live Map */}
                  <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-sky-400 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" />
                        {activeControlDevice
                          ? `Live Pin: ${activeControlDevice.vehicle_number || activeControlDevice.device_code} (${activeControlDevice.owner_name || 'Owner'})`
                          : `Live Fleet Map — ${franchise.city}`}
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
                        title="Live City Fleet Map"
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
                    onUpdate={() => loadCityData(franchise)}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 8: REQUEST FOR DEVICE & AREA */}
        {activeTab === 'request' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleExpansionSubmit} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-sky-400">Request Extra Devices or Area (KM)</h2>
              <select
                value={expForm.request_type}
                onChange={(e) => setExpForm({ ...expForm, request_type: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              >
                <option value="device">Increase Device Limit</option>
                <option value="area">Increase Area (KM)</option>
              </select>
              <input
                type="number"
                min="1"
                required
                value={expForm.requested_value}
                onChange={(e) => setExpForm({ ...expForm, requested_value: e.target.value })}
                placeholder="Enter extra count / KM"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
              />
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Submit Request to Admin
              </button>
            </form>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
              <h3 className="font-bold">My Past Requests</h3>
              {myRequests.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex justify-between text-xs">
                  <span className="uppercase font-semibold">
                    +{r.requested_value} {r.request_type}
                  </span>
                  <span className="uppercase font-bold text-amber-400">{r.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CLIENT CREDENTIALS MODAL */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-sky-500/40 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sky-400 flex items-center gap-2">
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

      {/* QR PAIRING MODAL */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sky-400">
                {!scannedDeviceCode ? 'Add New Device Details' : 'Scan QR on Tablet'}
              </h3>
              <button
                onClick={() => setShowQrModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!scannedDeviceCode ? (
              <form onSubmit={handleGenerateDeviceQr} className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      City Name (Auto)
                    </label>
                    <input
                      readOnly
                      value={franchise.city || ''}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Franchise Name (Auto)
                    </label>
                    <input
                      readOnly
                      value={franchise.business_name || franchise.full_name || franchise.city}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Vehicle No. *
                  </label>
                  <input
                    required
                    placeholder="e.g. MP13ER1234"
                    value={deviceForm.vehicle_no}
                    onChange={(e) =>
                      setDeviceForm({ ...deviceForm, vehicle_no: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Vehicle Owner / Driver Name *
                  </label>
                  <input
                    required
                    placeholder="Owner Name"
                    value={deviceForm.owner_name}
                    onChange={(e) =>
                      setDeviceForm({ ...deviceForm, owner_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Owner Contact (WhatsApp) *
                    </label>
                    <input
                      required
                      type="tel"
                      maxLength={10}
                      pattern="[0-9]{10}"
                      placeholder="10-digit Mobile"
                      value={deviceForm.owner_contact}
                      onChange={(e) =>
                        setDeviceForm({ ...deviceForm, owner_contact: e.target.value.replace(/\D/g, '') })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Kiosk PIN (4 Digits) *
                    </label>
                    <input
                      required
                      maxLength={4}
                      placeholder="1234"
                      value={deviceForm.kiosk_pin}
                      onChange={(e) =>
                        setDeviceForm({ ...deviceForm, kiosk_pin: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={generatingQr}
                  className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  {generatingQr ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Saving &amp; Generating QR...
                    </>
                  ) : (
                    <>
                      <QrCode className="w-4 h-4" /> Generate QR
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="text-center space-y-4">
                <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                  ✓ Saved in Supabase ({franchise.city} • {deviceForm.vehicle_no.toUpperCase()})
                </div>
                <div className="bg-white p-4 rounded-xl inline-block">
                  <QRCodeSVG value={qrToken} size={190} />
                </div>
                <p className="text-xs text-slate-400">
                  टैबलेट में AdOnGo ऐप खोलकर यह QR स्कैन करें, डिवाइस अपने आप Active हो जाएगा।
                </p>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHANGE KIOSK PIN MODAL */}
      {pinModalDevice && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form onSubmit={handleUpdatePin} className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-bold text-amber-400">Change Kiosk PIN ({pinModalDevice.device_code})</h3>
            <input
              type="text"
              maxLength={4}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="4-Digit PIN"
              className="w-full text-center text-2xl tracking-[0.5em] font-bold py-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinModalDevice(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Save PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}