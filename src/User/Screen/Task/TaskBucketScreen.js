// src/User/Screen/Task/TaskBucketScreen.js
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import dayjs from 'dayjs';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount } from '../../../services/Services';
import { getQuarterRange, quarterLabel, currentQuarter, isInQuarter } from '../../../utils/quarters';

function bucketOfTaskName(name='') {
  const s = String(name).toLowerCase();
  if (s.includes('phòng ngừa')) return 'PREVENTIVE';
  if (s.includes('khắc phục'))  return 'CORRECTIVE';
  return 'OTHER';
}
const getStart = (t) => t?.start || t?.startIso || t?.['START TIME'] || t?.START || t?.START_DATE;

export default function TaskBucketScreen({ route, navigation }) {
  const projectId   = String(route.params?.projectId || '');
  const projectName = String(route.params?.projectName || projectId);

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState({ pending:[], accepted:[] });
  const [account, setAccount] = useState('');

  // QUÝ
  const [year, setYear] = useState(dayjs().year());
  const [quarter, setQuarter] = useState(currentQuarter());
  const range = useMemo(() => getQuarterRange(year, quarter), [year, quarter]);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account || '').trim();
      setAccount(acc);
      const [p, a] = await Promise.all([
        acc ? listTasksForAccount(acc, 'pending')  : [],
        acc ? listTasksForAccount(acc, 'accepted') : [],
      ]);
      const byProj = (xs) => (xs||[]).filter(t => String(t.projectId||'') === projectId);
      setTasks({ pending: byProj(p), accepted: byProj(a) });
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không tải được task');
    } finally { setLoading(false); }
  }, [projectId]);

  useEffect(()=>{ load(); }, [load]);
  useFocusEffect(useCallback(()=>{ load(); }, [load]));

  // Lọc theo quý
  const all = useMemo(() => {
    const list = [...tasks.pending, ...tasks.accepted];
    return list.filter(t => {
      const st = getStart(t);
      return st ? isInQuarter(st, year, quarter) : true; // nếu task không có ngày, vẫn hiển thị
    });
  }, [tasks, year, quarter]);

  const stats = useMemo(() => {
    const s = { pending:0, accepted:0, inProgress:0, done:0, reportPending:0, reportApproved:0 };
    all.forEach(x => {
      const st = String(x.status||'').toUpperCase();
      if (!st || st==='PENDING') s.pending++;
      if (st==='ACCEPTED')       s.accepted++;
      if (st==='IN_PROGRESS')    s.inProgress++;
      if (st==='DONE')           s.done++;
      const rs = String(x.reportStatus||'').toUpperCase();
      if (rs === 'PENDING_REVIEW') s.reportPending++;
      if (rs === 'APPROVED')       s.reportApproved++;
    });
    return s;
  }, [all]);

  const buckets = useMemo(() => {
    const b = { PREVENTIVE:[], CORRECTIVE:[], OTHER:[] };
    all.forEach(t => { b[bucketOfTaskName(t.task)].push(t); });
    return b;
  }, [all]);

  const QuarterChips = () => (
    <View style={st.qRow}>
      {[1,2,3,4].map(q => (
        <TouchableOpacity key={q} onPress={()=>setQuarter(q)} style={[st.chip, quarter===q && st.chipOn]}>
          <Text style={[st.chipTxt, quarter===q && st.chipTxtOn]}>Q{q}</Text>
        </TouchableOpacity>
      ))}
      <View style={{flexDirection:'row', marginLeft:'auto', gap:6}}>
        <TouchableOpacity onPress={()=>setYear(y=>y-1)} style={st.yearBtn}><Text style={st.yearTxt}>–</Text></TouchableOpacity>
        <Text style={st.yearLabel}>{year}</Text>
        <TouchableOpacity onPress={()=>setYear(y=>y+1)} style={st.yearBtn}><Text style={st.yearTxt}>+</Text></TouchableOpacity>
      </View>
    </View>
  );

  const Shortcut = ({ icon, label, onPress, badge }) => (
    <TouchableOpacity onPress={onPress} style={st.shortcut}>
      <View style={st.shortcutIconWrap}><Ionicons name={icon} size={20} color="#0b0b0b" /></View>
      <Text style={st.shortcutTxt}>{label}</Text>
      {!!badge && badge>0 && <View style={st.badge}><Text style={st.badgeTxt}>{badge}</Text></View>}
    </TouchableOpacity>
  );

  const TaskItem = ({ t }) => {
    const stUp = String(t.status||'').toUpperCase();
    const doneBySomeoneElse =
      stUp === 'DONE' && t?.completedBy && String(t.completedBy) !== String(account);
    const muted = stUp === 'DONE' || doneBySomeoneElse;
    return (
      <TouchableOpacity
        style={[st.item, muted && {opacity:0.35}]}
        onPress={()=>navigation.navigate('TaskDetail', { task: t, tab:'work' })}
      >
        <Text style={st.itemTitle}>{t.task}</Text>
        {!!t.work && <Text style={st.itemSub}>{t.work}</Text>}
        <Text style={st.itemTag}>
          {quarterLabel(year, quarter)} • Trạng thái: {t.status || 'PENDING'}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView style={st.root} contentContainerStyle={{ padding:16, paddingBottom:28 }}>
      <Text style={st.h1}>Dự án: {projectName}</Text>
      <Text style={st.range}>{range.start.format('DD/MM')} → {range.end.format('DD/MM/YYYY')}</Text>

      <QuarterChips />

      {/* KPIs */}
      <View style={st.kpiRow}>
        <Kpi title="Chờ nhận" value={stats.pending} />
        <Kpi title="Accepted" value={stats.accepted} />
        <Kpi title="Đang làm" value={stats.inProgress} />
        <Kpi title="Hoàn tất" value={stats.done} />
      </View>

      {/* Shortcuts */}
      <Text style={st.section}>Truy cập nhanh</Text>
      <View style={st.grid}>
        <Shortcut
          icon="log-in-outline"
          label="Check-in (theo ngày)"
          onPress={()=>{
            const pickables = all.filter(x => String(x.status||'').toUpperCase()!=='DONE');
            if (!pickables.length) return Alert.alert('Không có task để check-in');
            navigation.navigate('TaskDetail', { tab:'checkin', task: pickables[0] });
          }}
          badge={stats.accepted + stats.pending}
        />
        <Shortcut
          icon="construct-outline"
          label="Công việc"
          onPress={()=> {
            if (!all.length) return Alert.alert('Không có công việc.');
            navigation.navigate('TaskDetail', { tab:'work', task: all[0] });
          }}
          badge={all.length}
        />
        <Shortcut
          icon="cloud-upload-outline"
          label="Gửi báo cáo"
          onPress={()=> {
            const reportables = all.filter(x=>{
              const st = String(x.status||'').toUpperCase();
              return st==='ACCEPTED' || st==='IN_PROGRESS';
            });
            if (!reportables.length) return Alert.alert('Không có task để gửi report');
            navigation.navigate('TaskDetail', { tab:'report', task: reportables[0] });
          }}
          badge={stats.accepted + stats.inProgress}
        />
        <Shortcut
          icon="log-out-outline"
          label="Checkout"
          onPress={()=> {
            const checkoutables = all.filter(x => String(x.reportStatus||'').toUpperCase() === 'APPROVED');
            if (!checkoutables.length) return Alert.alert('Chưa có task nào được duyệt để checkout');
            navigation.navigate('TaskDetail', { tab:'checkout', task: checkoutables[0] });
          }}
          badge={stats.reportApproved}
        />
      </View>

      {loading && <ActivityIndicator style={{marginTop:12}} color="#fffb00" />}

      {/* Sections công việc */}
      <Text style={st.section}>Bảo dưỡng phòng ngừa</Text>
      {buckets.PREVENTIVE.length ? buckets.PREVENTIVE.map(t => <TaskItem key={t.id} t={t} />) : <Empty />}

      <Text style={st.section}>Bảo dưỡng khắc phục</Text>
      {buckets.CORRECTIVE.length ? buckets.CORRECTIVE.map(t => <TaskItem key={t.id} t={t} />) : <Empty />}

      <Text style={st.section}>Công việc khác</Text>
      {buckets.OTHER.length ? buckets.OTHER.map(t => <TaskItem key={t.id} t={t} />) : <Empty />}
    </ScrollView>
  );
}

function Kpi({ title, value }) {
  return (
    <View style={st.kpi}>
      <Text style={st.kpiV}>{String(value)}</Text>
      <Text style={st.kpiT}>{title}</Text>
    </View>
  );
}
const Empty = () => <Text style={st.muted}>— Không có công việc —</Text>;

const st = StyleSheet.create({
  root:{ flex:1, backgroundColor:'#0b0b0b' },
  h1:{ color:'#fff', fontSize:18, fontWeight:'900' },
  range:{ color:'#a3a3a3', marginTop:4, marginBottom:8 },
  section:{ color:'#fff', fontWeight:'900', marginTop:18, marginBottom:8, fontSize:14 },

  qRow:{ flexDirection:'row', alignItems:'center', gap:8, marginVertical:10 },
  chip:{ paddingVertical:6, paddingHorizontal:12, borderRadius:999, borderWidth:1, borderColor:'#2a2a2a' },
  chipOn:{ backgroundColor:'#fffb00', borderColor:'#fffb00' },
  chipTxt:{ color:'#ddd', fontWeight:'800' }, chipTxtOn:{ color:'#000', fontWeight:'900' },
  yearBtn:{ width:30, height:30, borderRadius:8, backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', alignItems:'center', justifyContent:'center' },
  yearTxt:{ color:'#fff', fontSize:18, fontWeight:'900' },
  yearLabel:{ color:'#fff', fontWeight:'900', alignSelf:'center', minWidth:52, textAlign:'center' },

  kpiRow:{ flexDirection:'row', gap:10, flexWrap:'wrap', marginBottom:6 },
  kpi:{ flexGrow:1, minWidth:110, backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:14, paddingVertical:12, paddingHorizontal:12 },
  kpiV:{ color:'#e5e5e5', fontWeight:'900', fontSize:18 }, kpiT:{ color:'#a3a3a3', fontSize:12, marginTop:4 },

  grid:{ flexDirection:'row', flexWrap:'wrap', gap:12 },
  shortcut:{ width:'47%', backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:16, paddingVertical:16, paddingHorizontal:12 },
  shortcutIconWrap:{ width:34, height:34, borderRadius:10, backgroundColor:'#fffb00', alignItems:'center', justifyContent:'center', marginBottom:10, borderWidth:1, borderColor:'#111' },
  shortcutTxt:{ color:'#fff', fontWeight:'800' },
  badge:{ position:'absolute', right:10, top:10, backgroundColor:'#ff3b30', paddingHorizontal:8, paddingVertical:2, borderRadius:10 },
  badgeTxt:{ color:'#fff', fontWeight:'900', fontSize:12 },

  item:{ backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, marginBottom:10 },
  itemTitle:{ color:'#fff', fontWeight:'800' }, itemSub:{ color:'#cfcfcf', marginTop:4 }, itemTag:{ color:'#a8a8a8', marginTop:6 },
  muted:{ color:'#8c8c8c', fontStyle:'italic' },
});
