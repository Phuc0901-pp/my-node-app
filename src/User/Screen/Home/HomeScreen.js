// src/User/Screens/Home/HomeScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Alert } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { getCredentials } from '../../../utils/secureStore';
import { fetchAnnouncements, listTasksForAccount } from '../../../services/Services';
import { useUserTaskContext } from '../../../Context/UserTaskContext';
import { useFocusEffect } from '@react-navigation/native';

export default function HomeScreen({ navigation }) {
  const [refreshing, setRefreshing] = useState(false);
  const [hello, setHello] = useState('');
  const [ann, setAnn] = useState([]);
  const [stats, setStats] = useState({ pending: 0, inProgress: 0, done: 0 });
  const { refreshUserCounts } = useUserTaskContext();

  const load = useCallback(async () => {
    try {
      setRefreshing(true);
      const creds = await getCredentials().catch(() => ({}));
      const acc = creds?.account || '';
      setHello(acc ? `Xin chào ${acc}` : 'Xin chào');
      const [pending, accepted, announcements] = await Promise.all([
        acc ? listTasksForAccount(acc, 'pending')  : [],
        acc ? listTasksForAccount(acc, 'accepted') : [],
        fetchAnnouncements(4, acc), // lấy 4 thông báo gần nhất để nhá
      ]);
      const inProgress = accepted.filter(x => x.status === 'IN_PROGRESS').length;
      const done = accepted.filter(x => x.status === 'DONE').length;
      setStats({ pending: pending.length, inProgress, done });
      setAnn(announcements || []);
      await refreshUserCounts();
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không thể tải dữ liệu Home');
    } finally {
      setRefreshing(false);
    }
  }, [refreshUserCounts]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <ScrollView style={s.root} contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <Text style={s.h1}>{hello}</Text>

      {/* KPIs */}
      <View style={s.cardRow}>
        <View style={s.statCard}><Text style={s.statNum}>{stats.pending}</Text><Text style={s.statTxt}>Chờ nhận</Text></View>
        <View style={s.statCard}><Text style={s.statNum}>{stats.inProgress}</Text><Text style={s.statTxt}>Đang làm</Text></View>
        <View style={s.statCard}><Text style={s.statNum}>{stats.done}</Text><Text style={s.statTxt}>Đã xong</Text></View>
      </View>

      {/* Shortcuts */}
      <View style={s.shortRow}>
        <Shortcut
          color="#ff0000ff"
          icon="document-text-outline"
          label="Báo cáo"
          onPress={() => navigation.navigate('Report', { screen: 'ReportMain' })}
        />
        <Shortcut
          color="#46f700ff"
          icon="notifications-outline"
          label="Message"
          onPress={() => navigation.navigate('User', { screen: 'Account' })}
        />
        <Shortcut
          color="#fffb00"
          dark
          icon="checkmark-done-outline"
          label="Tasks"
          onPress={() => navigation.navigate('Tasks', { screen: 'TasksMain' })}
        />
      </View>

      {/* Ann preview */}
      <Text style={s.h2}>Thông báo mới</Text>
      {ann.length === 0 ? (
        <Text style={s.muted}>— Không có thông báo —</Text>
      ) : ann.map(a => (
        <View key={String(a.ID || a.id)} style={s.ann}>
          <Text style={s.annTitle} numberOfLines={1}>{a.TITLE || a.title}</Text>
          <Text style={s.annBody} numberOfLines={2}>{a.BODY || a.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function Shortcut({ color, icon, label, onPress, dark }) {
  return (
    <TouchableOpacity onPress={onPress} style={[s.short, { backgroundColor: color, borderColor: color }]}>
      <Ionicons name={icon} size={22} color={dark ? '#000' : '#fff'} />
      <Text style={[s.shortTxt, dark && { color:'#000' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0b' },
  h1: { color: '#fff', fontSize: 28, textAlign:"center", fontWeight: '900' },
  h2: { color: '#fff', fontSize: 16, fontWeight: '900', marginTop: 16, marginBottom: 6 },

  cardRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  statCard: { flex: 1, backgroundColor: '#151515', borderRadius: 12, borderWidth: 1, borderColor: '#262626', padding: 12, alignItems: 'center' },
  statNum: { color: '#fffb00', fontSize: 22, fontWeight: '900' },
  statTxt: { color: '#cfcfcf', marginTop: 4 },

  shortRow: { flexDirection:'row', gap:10, marginTop:12 },
  short: { flex:1, borderRadius:14, borderWidth:1, paddingVertical:14, paddingHorizontal:12, flexDirection:'row', alignItems:'center', gap:8 },
  shortTxt: { color:'#fff', fontWeight:'900' },

  ann: { backgroundColor: '#151515', borderRadius: 10, borderWidth: 1, borderColor: '#262626', padding: 12, marginTop: 8 },
  annTitle: { color: '#fff', fontWeight: '800' },
  annBody: { color: '#cfcfcf', marginTop: 4 },
  muted: { color: '#8c8c8c', fontStyle: 'italic' },
});
