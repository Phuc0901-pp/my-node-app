import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, TextInput, Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';

import { adminCounts, listAllTasks, fetchAnnouncements, createAnnouncement, getStaffRowByAccount } from '../../../services/Services';
import { getCredentials } from '../../../utils/secureStore';

export default function AdminHomeScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ pendingApproval: 0, approved: 0 });
  const [taskStats, setTaskStats] = useState({ total: 0, inProgress: 0, accepted: 0, done: 0 });

  // Thông báo (panel ẩn trong Home)
  const [showAnn, setShowAnn] = useState(false);
  const [annList, setAnnList] = useState([]);
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody]   = useState('');
  const [toCsv, setToCsv] = useState('users'); // all | users | admins | csv

  // Quyền
  const [account, setAccount] = useState('');
  const [access, setAccess]   = useState('USER'); // ADMIN | USER

  const isAdmin = String(access).toUpperCase() === 'ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const creds = await getCredentials().catch(() => ({}));
      const acc = String(creds?.account || '').trim(); setAccount(acc);

      // quyền từ Sheet
      if (acc) {
        const row = await getStaffRowByAccount(acc).catch(()=>null);
        setAccess(String(row?.ACCESS || 'USER'));
      }

      // KPI + task
      const [c, all] = await Promise.all([
        adminCounts().catch(() => ({ pendingApproval: 0, approved: 0 })),
        listAllTasks().catch(() => []),
      ]);
      setCounts({ pendingApproval: Number(c?.pendingApproval || 0), approved: Number(c?.approved || 0) });
      const t = { total: all.length, inProgress: 0, accepted: 0, done: 0 };
      all.forEach(x => {
        const st = String(x.status || '').toUpperCase();
        if (st === 'IN_PROGRESS') t.inProgress++;
        else if (st === 'ACCEPTED') t.accepted++;
        else if (st === 'DONE') t.done++;
      });
      setTaskStats(t);

      // danh sách thông báo (lọc theo quyền ở Apps Script)
      if (acc) {
        const anns = await fetchAnnouncements(20, acc).catch(()=>[]);
        setAnnList(anns || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const doSend = useCallback(async () => {
    try {
      if (!isAdmin) return Alert.alert('Không có quyền', 'Chỉ ADMIN được tạo thông báo.');
      if (!title.trim()) return Alert.alert('Thiếu dữ liệu', 'Nhập tiêu đề thông báo.');
      setSending(true);
      await createAnnouncement({ title, body, to: toCsv || 'users', by: account || 'admin' });
      Alert.alert('Thành công', 'Đã gửi thông báo.');
      setTitle(''); setBody('');
      // refresh list
      const anns = await fetchAnnouncements(20, account).catch(()=>[]);
      setAnnList(anns || []);
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không thể gửi.');
    } finally {
      setSending(false);
    }
  }, [title, body, toCsv, account, isAdmin]);

  const Shortcut = ({ icon, label, onPress, badge }) => (
    <TouchableOpacity onPress={onPress} style={s.shortcut}>
      <View style={s.shortcutIconWrap}><Ionicons name={icon} size={20} color="#0b0b0b" /></View>
      <Text style={s.shortcutTxt}>{label}</Text>
      {typeof badge === 'number' && badge > 0 && (
        <View style={s.badge}><Text style={s.badgeTxt}>{badge}</Text></View>
      )}
    </TouchableOpacity>
  );

  const Kpi = ({ title, value, accent }) => (
    <View style={s.kpi}>
      <Text style={[s.kpiV, accent && { color: accent }]}>{value}</Text>
      <Text style={s.kpiT}>{title}</Text>
    </View>
  );

  const Chip = ({ value, active, onPress, label }) => (
    <TouchableOpacity onPress={()=>onPress(value)} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipTxt, active && s.chipTxtActive]}>{label || value}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={s.root} contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
      <Text style={s.h1}>Raitek — Admin</Text>
      <Text style={s.sub}>Tổng quan nhanh</Text>

      {/* KPIs */}
      <View style={s.kpiRow}>
        <Kpi title="Report chờ duyệt" value={String(counts.pendingApproval)} accent="#f59e0b" />
        <Kpi title="Report đã duyệt"  value={String(counts.approved)}        accent="#22c55e" />
      </View>
      <View style={s.kpiRow}>
        <Kpi title="Tổng task" value={String(taskStats.total)} />
        <Kpi title="Đang làm"  value={String(taskStats.inProgress)} accent="#60a5fa" />
        <Kpi title="Accepted"  value={String(taskStats.accepted)}    accent="#eab308" />
        <Kpi title="Hoàn tất"  value={String(taskStats.done)}        accent="#22c55e" />
      </View>

      {/* Shortcuts */}
      <Text style={s.section}>Truy cập nhanh</Text>
      <View style={s.grid}>
        <Shortcut icon="folder-open-outline" label="Dự án"  onPress={() => navigation.navigate('AProjects')} />
        <Shortcut icon="list-outline"        label="Task"   onPress={() => navigation.navigate('ATasks')} />
        <Shortcut icon="document-text-outline" label="Report" onPress={() => navigation.navigate('AReport')} badge={counts.pendingApproval} />
        <Shortcut icon="people-outline"      label="Resource" onPress={() => navigation.navigate('AResources')} />
        {/* ẨN TRONG HOME: mở/đóng panel Thông báo */}
        <Shortcut icon="megaphone-outline"   label="Thông báo" onPress={() => setShowAnn(v=>!v)} />
      </View>

      {/* PANEL THÔNG BÁO (ẩn/hiện trong Home) */}
      {showAnn && (
        <View style={s.annPanel}>
          <View style={s.annHead}>
            <Text style={s.annH1}>Thông báo</Text>
            <TouchableOpacity onPress={()=>setShowAnn(false)}><Ionicons name="close" color="#9aa" size={22} /></TouchableOpacity>
          </View>

          {/* Composer: chỉ ADMIN thấy input gửi */}
          {isAdmin ? (
            <View style={s.card}>
              <Text style={s.label}>Tiêu đề</Text>
              <TextInput style={s.input} placeholder="Nhập tiêu đề" placeholderTextColor="#7d7d7d"
                value={title} onChangeText={setTitle} />

              <Text style={s.label}>Nội dung</Text>
              <TextInput style={[s.input,{height:110, textAlignVertical:'top'}]} multiline
                placeholder="Nhập nội dung" placeholderTextColor="#7d7d7d"
                value={body} onChangeText={setBody} />

              <Text style={s.label}>Người nhận</Text>
              <View style={{flexDirection:'row', gap:8, marginBottom:8}}>
                {['all','users','admins'].map(opt => (
                  <Chip key={opt} value={opt} label={opt.toUpperCase()} active={toCsv===opt} onPress={setToCsv} />
                ))}
              </View>
              <TextInput style={s.input}
                placeholder="Hoặc nhập CSV account: alice,bob (bỏ trống dùng lựa chọn trên)"
                placeholderTextColor="#7d7d7d"
                value={toCsv}
                onChangeText={setToCsv}
              />

              <TouchableOpacity style={[s.btn, sending && {opacity:0.6}]} disabled={sending} onPress={doSend}>
                <Text style={s.btnTxt}>{sending ? 'Đang gửi…' : 'Gửi thông báo'}</Text>
              </TouchableOpacity>
              <Text style={s.hint}>Bạn đang đăng nhập: <Text style={{fontWeight:'900', color:'#fff'}}>{account || '—'}</Text> • Quyền: <Text style={{fontWeight:'900', color:isAdmin?'#22c55e':'#f59e0b'}}>{access||'USER'}</Text></Text>
            </View>
          ) : (
            <View style={[s.card,{borderStyle:'dashed'}]}>
              <Text style={{color:'#d6d6d6'}}>Bạn không có quyền tạo thông báo. Liên hệ ADMIN.</Text>
            </View>
          )}

          {/* List: mới nhất → cũ */}
          <Text style={[s.section,{marginTop:14}]}>Thông báo gần đây</Text>
          {!annList?.length ? (
            <Text style={s.muted}>— Chưa có thông báo —</Text>
          ) : annList.map(a => (
            <View key={String(a.ID || a.id)} style={s.annItem}>
              <Text style={s.annTitle}>{a.TITLE || a.title}</Text>
              <Text style={s.annMeta}>By {(a.CREATED_BY||a.by)||'admin'} • {String(a.CREATED_AT||'').replace('T',' ').slice(0,16)}</Text>
              <Text style={s.annBody}>{a.BODY || a.body}</Text>
            </View>
          ))}
        </View>
      )}

      {loading && <ActivityIndicator style={{ marginTop: 12 }} color="#fffb00" />}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0b' },
  h1: { color: '#fffb00', fontSize: 26, fontWeight: '900', textAlign: 'center', marginBottom: 2 },
  sub: { color: '#9aa', textAlign: 'center', marginBottom: 12 },

  section: { color: '#fff', fontWeight: '900', marginTop: 18, marginBottom: 8, fontSize: 14 },

  kpiRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 6 },
  kpi: { flexGrow: 1, minWidth: 110, backgroundColor: '#151515', borderWidth: 1, borderColor: '#262626', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 12 },
  kpiV: { color: '#e5e5e5', fontWeight: '900', fontSize: 18 },
  kpiT: { color: '#a3a3a3', fontSize: 12, marginTop: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  shortcut: { width: '47%', backgroundColor: '#151515', borderWidth: 1, borderColor: '#262626', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 12 },
  shortcutIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#fffb00', alignItems: 'center', justifyContent: 'center', marginBottom: 10, borderWidth: 1, borderColor: '#111' },
  shortcutTxt: { color: '#fff', fontWeight: '800' },
  badge: { position: 'absolute', right: 10, top: 10, backgroundColor: '#ff3b30', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeTxt: { color: '#fff', fontWeight: '900', fontSize: 12 },

  // Announcement panel
  annPanel:{ marginTop:16, backgroundColor:'#0f0f0f', borderRadius:16, borderWidth:1, borderColor:'#262626', padding:12 },
  annHead:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:8 },
  annH1:{ color:'#fff', fontWeight:'900', fontSize:16 },

  card:{ backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, gap:8 },
  label:{ color:'#cfcfcf', fontWeight:'700', fontSize:12 },
  input:{ backgroundColor:'#0f0f0f', color:'#fff', borderWidth:1, borderColor:'#262626', borderRadius:10, paddingHorizontal:12, paddingVertical:10 },

  chip:{ paddingVertical:6, paddingHorizontal:10, borderRadius:999, borderWidth:1, borderColor:'#2a2a2a', backgroundColor:'#121212' },
  chipActive:{ backgroundColor:'#fffb00', borderColor:'#fffb00' },
  chipTxt:{ color:'#ddd', fontWeight:'800' },
  chipTxtActive:{ color:'#000' },

  btn:{ marginTop:4, backgroundColor:'#fffb00', borderRadius:10, paddingVertical:12, alignItems:'center' },
  btnTxt:{ color:'#000', fontWeight:'900' },
  hint:{ color:'#8c8c8c', marginTop:8, fontSize:12 },

  annItem:{ backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, marginTop:8 },
  annTitle:{ color:'#fff', fontWeight:'900' },
  annMeta:{ color:'#8f8f8f', fontSize:12, marginTop:2 },
  annBody:{ color:'#d8d8d8', marginTop:6 },

  muted:{ color:'#8c8c8c', textAlign:'center', marginTop:6 },
});
