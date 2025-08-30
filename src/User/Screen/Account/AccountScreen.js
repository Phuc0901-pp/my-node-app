// src/Admin/Screens/User/AccountScreen.js
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Alert, Linking, ActivityIndicator } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import { getCredentials } from '../../../utils/secureStore';
import { getStaffRowByAccount, fetchAnnouncements } from '../../../services/Services';
import { uploadWithObjectName, slug } from '../../../services/uploader';
import { UPLOADER_BASE } from '../../../config';

// ✨ dùng theme toàn app
import { useTheme } from '../../../theme/ThemeProvider';

export default function AccountScreen({ navigation }) {
  const { theme } = useTheme();

  const [profile, setProfile]  = useState(null);
  const [avatarUrl, setAvatar] = useState(null);
  const [loading, setLoading]  = useState(false);

  // Thông báo
  const [ann, setAnn]          = useState([]);

  // Lịch sử Bảng phân công
  const [hist, setHist]        = useState([]);
  const [loadingHist, setLoadingHist] = useState(false);

  // 🔒 Secret taps mở trang ẩn
  const [taps, setTaps] = useState(0);
  const timerRef = useRef(null);
  const SECRET_COUNT = 5;
  const WINDOW_MS = 4000;

  const onSecretPress = () => {
    setTaps((prev) => {
      const next = prev + 1;
      if (next === 1) {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setTaps(0), WINDOW_MS);
      }
      if (next >= SECRET_COUNT) {
        clearTimeout(timerRef.current);
        setTaps(0);
        navigation.navigate('HiddenSettings');
      }
      return next;
    });
  };

  const buildAvatarKey = (idCode) => `Avatar/${slug(idCode || 'unknown')}_Avatar.jpg`;

  async function existsOnMinio(key) {
    try {
      const res = await fetch(`${UPLOADER_BASE}/exists/${encodeURIComponent(key)}`);
      const json = await res.json();
      return !!json?.exists;
    } catch { return false; }
  }

  /** List history objects from MinIO by prefix (robust) */
  async function fetchAssignmentHistory(userAccount) {
    try {
      setLoadingHist(true);
      const users = [slug(userAccount || ''), 'unknown'].filter(Boolean);
      let all = [];

      async function listByPrefix(prefix) {
        const url = `${UPLOADER_BASE}/list?prefix=${encodeURIComponent(prefix)}&recursive=1`;
        const res = await fetch(url);
        const json = await res.json();

        const arr =
          Array.isArray(json) ? json :
          Array.isArray(json.objects) ? json.objects :
          Array.isArray(json.files)   ? json.files   :
          Array.isArray(json.data)    ? json.data    : [];

        return arr.map(it => {
          const key = it?.name || it?.Key || it?.key || it?.objectName || it?.path || '';
          if (!key || !String(key).endsWith('.txt')) return null;

          const last = it?.lastModified || it?.LastModified || it?.modified || it?.mtime || null;
          const size = it?.size || it?.Size || 0;

          const parts = String(key).split('/');
          const rangeFolder = parts.length > 1 ? parts[parts.length - 2] : '';
          const rangeLabel = rangeFolder.replace(/-to-/i, ' \u2192 ');

          return { key, range: rangeLabel || rangeFolder, size, last };
        }).filter(Boolean);
      }

      for (const u of users) {
        const prefix = `history/bang_phan_cong/${u}/`;
        const got = await listByPrefix(prefix);
        all = all.concat(got);
      }

      all.sort((a, b) => (new Date(b.last || 0)) - (new Date(a.last || 0)));
      setHist(all);
    } catch (e) {
      console.warn('fetch history failed', e);
      setHist([]);
    } finally {
      setLoadingHist(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const creds = await getCredentials().catch(() => ({}));
      const acc = (creds?.account || '').trim();
      if (!acc) return;

      const row = await getStaffRowByAccount(acc);
      setProfile(row || {});
      const idCode = row?.['ID CODE'] || row?.ID_CODE || acc;

      // avatar
      const colUrl = row?.AVATAR || row?.avatar;
      if (colUrl) setAvatar(String(colUrl));
      else {
        const key = buildAvatarKey(idCode);
        const ok = await existsOnMinio(key);
        if (ok) setAvatar(`${UPLOADER_BASE}/file/${encodeURIComponent(key)}?t=${Date.now()}`);
      }

      // thông báo
      const anns = await fetchAnnouncements(20, acc);
      setAnn(anns || []);

      // lịch sử bảng phân công
      await fetchAssignmentHistory(acc);
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không tải được thông tin tài khoản');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function changeAvatar() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Cần quyền', 'Cho phép truy cập Thư viện để đổi ảnh đại diện.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (picked.canceled) return;
      const asset = picked.assets?.[0];
      if (!asset?.uri) return;

      const idCode = profile?.['ID CODE'] || profile?.ID_CODE || profile?.ACCOUNT || 'unknown';
      const objectName = buildAvatarKey(idCode);

      await uploadWithObjectName({
        fileUri: asset.uri,
        filename: `${slug(idCode)}_Avatar.jpg`,
        objectName,
        contentType: 'image/jpeg',
      });

      const viewUrl = `${UPLOADER_BASE}/file/${encodeURIComponent(objectName)}?t=${Date.now()}`;
      setAvatar(viewUrl);
      Alert.alert('Thành công', 'Đã cập nhật ảnh đại diện.');
    } catch (e) {
      Alert.alert('Upload lỗi', e?.message || 'Không thể upload ảnh');
    }
  }

  function goSupport(){ Linking.openURL('mailto:support@raitek.vn?subject=OM%20Support'); }
  function signOut(){ navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); }

  const fullName = profile?.STAFF || profile?.staff || '';
  const account  = profile?.ACCOUNT || '';

  const detailRows = [
    { label: 'ID CODE', value: profile?.['ID CODE'] || profile?.ID_CODE || '' },
    { label: 'ACCOUNT', value: account },
    { label: 'TEAM',    value: profile?.TEAM || '' },
    { label: 'POS',     value: profile?.POS  || profile?.POSITION || '' },
    { label: 'NUMBER',  value: profile?.NUMBER || profile?.PHONE || '' },
    { label: 'GENDER',  value: profile?.GENDER || '' },
  ];

  const fmtBytes = (n=0) => {
    if (n < 1024) return `${n}B`;
    if (n < 1024*1024) return `${(n/1024).toFixed(1)}KB`;
    return `${(n/1024/1024).toFixed(1)}MB`;
  };

  function openHistoryFile(key){
    const url = `${UPLOADER_BASE}/file/${encodeURIComponent(key)}?t=${Date.now()}`;
    Linking.openURL(url);
  }

  return (
    <ScrollView style={[s.root, { backgroundColor: theme.bg }]} contentContainerStyle={{ padding: 16 }}>
      {/* Header */}
      <View style={[s.headerCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={s.avatarWrap}>
          {avatarUrl ? <Image source={{ uri: avatarUrl }} style={s.avatar} /> : <View style={[s.avatar, s.avatarPlaceholder]} />}
          <TouchableOpacity style={[s.camBtn, { backgroundColor: theme.primary }]} onPress={changeAvatar}>
            <Ionicons name="camera" size={18} color="#000" />
          </TouchableOpacity>
        </View>
        <Text style={[s.name, { color: theme.text }]}>{fullName || '—'}</Text>
        <Text style={[s.account, { color: '#a8a8a8' }]}>@{account || 'account'}</Text>
        <TouchableOpacity style={[s.editBtn, { backgroundColor: theme.primary }]} onPress={changeAvatar}>
          <Text style={s.editTxt}>Đổi ảnh đại diện</Text>
        </TouchableOpacity>
      </View>

      {/* Thông tin chi tiết */}
      <Text style={[s.sectionTitle, { color: theme.text }]}>Thông tin chi tiết</Text>
      <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {detailRows.map((r, idx) => (
          <View key={idx} style={[s.row, idx !== detailRows.length - 1 && s.rowDivider]}>
            <Text style={[s.rowLabel, { color: '#9a9a9a' }]}>{r.label}</Text>
            <Text style={[s.rowValue, { color: theme.text }]}>{String(r.value || '—')}</Text>
          </View>
        ))}
      </View>

      {/* Lịch sử / Bảng phân công */}
      <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop:18, marginBottom:8 }}>
        <Text style={[s.sectionTitle, { color: theme.text }]}>Lịch sử / Bảng phân công</Text>
        <TouchableOpacity onPress={()=>fetchAssignmentHistory(account)} style={[s.refreshBtn, { backgroundColor: theme.primary }]}>
          {loadingHist
            ? <ActivityIndicator size="small" color="#000" />
            : <Text style={s.refreshTxt}>Làm mới</Text>}
        </TouchableOpacity>
      </View>
      <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {loadingHist ? (
          <Text style={[s.muted, { color: '#8c8c8c' }]}>Đang tải…</Text>
        ) : hist.length ? hist.map((h, i) => (
          <TouchableOpacity key={`${h.key}-${i}`} onPress={()=>openHistoryFile(h.key)} style={s.histItem}>
            <View style={s.itemLeft}>
              <Ionicons name="document-text-outline" size={20} color={theme.text} />
              <View>
                <Text style={[s.histTitle, { color: theme.text }]}>{h.range || '(không rõ ngày)'}</Text>
                <Text style={[s.histMeta, { color: '#cfcfcf' }]}>
                  {new Date(h.last || 0).toLocaleString()} • {fmtBytes(h.size)}
                </Text>
              </View>
            </View>
            <Ionicons name="open-outline" size={18} color="#9a9a9a" />
          </TouchableOpacity>
        )) : (
          <Text style={[s.muted, { color: '#8c8c8c' }]}>— Chưa có bảng phân công đã gửi —</Text>
        )}
      </View>

      {/* Thông báo */}
      <Text style={[s.sectionTitle, { color: theme.text }]}>Thông báo</Text>
      <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {ann?.length ? ann.map(a => (
          <View key={String(a.ID || a.id)} style={s.annItem}>
            <Text style={[s.annTitle, { color: theme.text }]}>{a.TITLE || a.title}</Text>
            <Text style={[s.annBody, { color: '#cfcfcf' }]}>{a.BODY || a.body}</Text>
          </View>
        )) : <Text style={[s.muted, { color: '#8c8c8c' }]}>— Không có thông báo —</Text>}
      </View>

      {/* Tùy chọn */}
      <Text style={[s.sectionTitle, { color: theme.text }]}>Tùy chọn</Text>
      <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {/* 👉 đổi sang secret-tap để mở trang ẩn */}
        <ListItem icon="settings-outline" label="Cài đặt" onPress={onSecretPress} />
        <ListItem icon="help-circle-outline" label="Hỗ trợ" onPress={goSupport} />
        <ListItem icon="log-out-outline" label="Đăng xuất" danger onPress={signOut} />
      </View>

      <Text style={[s.muted, { color: '#8c8c8c' }]}>{loading ? 'Đang tải…' : ''}</Text>
    </ScrollView>
  );
}

function ListItem({ icon, label, onPress, danger }) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity onPress={onPress} style={s.item}>
      <View style={s.itemLeft}>
        <Ionicons name={icon} size={20} color={danger ? '#ff6b6b' : theme.text} />
        <Text style={[s.itemTxt, { color: danger ? '#ff6b6b' : theme.text }]}>{label}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#9a9a9a" />
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  root:{ flex:1 },

  headerCard:{ borderWidth:1, borderRadius:16, padding:16, alignItems:'center' },
  avatarWrap:{ width:96, height:96, borderRadius:48, overflow:'hidden', marginBottom:10 },
  avatar:{ width:'100%', height:'100%' },
  avatarPlaceholder:{ backgroundColor:'#2b2b2b' },
  camBtn:{ position:'absolute', right:-2, bottom:-2, padding:8, borderRadius:16, borderWidth:1, borderColor:'#111' },
  name:{ fontSize:18, fontWeight:'900' },
  account:{ marginTop:4, marginBottom:8 },
  editBtn:{ paddingVertical:8, paddingHorizontal:14, borderRadius:10 },
  editTxt:{ color:'#fff', fontWeight:'800' },

  sectionTitle:{ fontSize:14, fontWeight:'900' },

  card:{ borderRadius:16, borderWidth:1, paddingHorizontal:12, paddingVertical:4 },
  row:{ paddingVertical:12 },
  rowDivider:{ borderBottomWidth:1, borderBottomColor:'#232323' },
  rowLabel:{ marginBottom:4, fontSize:12 },
  rowValue:{ fontWeight:'700' },

  // items chung
  item:{ paddingVertical:14, flexDirection:'row', alignItems:'center', justifyContent:'space-between', borderBottomWidth:1, borderBottomColor:'#232323' },
  itemLeft:{ flexDirection:'row', alignItems:'center', gap:10 },
  itemTxt:{ fontWeight:'800' },

  // lịch sử
  refreshBtn:{ paddingVertical:6, paddingHorizontal:10, borderRadius:8 },
  refreshTxt:{ color:'#000', fontWeight:'900' },
  histItem:{ paddingVertical:12, flexDirection:'row', alignItems:'center', justifyContent:'space-between', borderBottomWidth:1, borderBottomColor:'#232323' },
  histTitle:{ fontWeight:'800' },
  histMeta:{ marginTop:2, fontSize:12 },

  // thông báo
  annItem:{ paddingVertical:12, borderBottomWidth:1, borderBottomColor:'#232323' },
  annTitle:{ fontWeight:'800' },
  annBody:{ marginTop:4 },

  muted:{ textAlign:'center', marginTop:16 },
});
