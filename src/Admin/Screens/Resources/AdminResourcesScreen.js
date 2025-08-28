import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { listAllTasks, listStaff, listProjects } from '../../../services/Services';

export default function ResourceScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [staff, setStaff] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [s, t, p] = await Promise.all([listStaff(), listAllTasks(), listProjects()]);
      setStaff(s || []);
      setTasks(t || []);
      setProjects(p || []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const projMap = useMemo(() => {
    const m = new Map();
    projects.forEach(p => m.set(String(p.id), String(p.name)));
    return m;
  }, [projects]);

  const data = useMemo(() => {
    // gom dự án theo account (STAFF cột là account)
    const map = new Map(); // acc -> Set(projectId)
    tasks.forEach(t => {
      const acc = String(t.staff || '').trim();
      if (!acc) return;
      const pid = String(t.projectId || '').trim();
      if (!map.has(acc)) map.set(acc, new Set());
      if (pid) map.get(acc).add(pid);
    });

    return (staff || [])
      .map(s => {
        const acc = String(s.account || '').trim();
        const set = map.get(acc) || new Set();
        const ids = Array.from(set.values());
        const names = ids.map(id => projMap.get(id) || id);
        return {
          account: acc,
          staff: s.staff || acc,
          team: s.team || '',
          count: ids.length,
          projects: names,
        };
      })
      .filter(row => {
        const k = q.trim().toLowerCase();
        if (!k) return true;
        return (
          row.staff.toLowerCase().includes(k) ||
          row.account.toLowerCase().includes(k) ||
          row.projects.join(' ').toLowerCase().includes(k)
        );
      })
      .sort((a,b) => b.count - a.count || a.staff.localeCompare(b.staff));
  }, [staff, tasks, projMap, q]);

  return (
    <View style={s.root}>
      <Text style={s.h1}>Nguồn lực nhân sự</Text>
      {loading && <ActivityIndicator />}
      <View style={s.card}>
        <TextInput
          style={s.input}
          placeholder="Tìm theo tên, account hoặc dự án…"
          placeholderTextColor="#8e8e8e"
          value={q}
          onChangeText={setQ}
        />
      </View>

      <FlatList
        data={data}
        keyExtractor={(it) => it.account}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 16 }}
        renderItem={({ item }) => (
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{item.staff}</Text>
              <Text style={s.sub}>{item.account} • {item.team || '—'}</Text>
              <View style={s.chipsWrap}>
                {item.projects.length ? item.projects.map((p, i) => (
                  <Text key={`${item.account}-${i}`} style={s.chip}>{p}</Text>
                )) : <Text style={s.none}>— Chưa được phân công —</Text>}
              </View>
            </View>
            <View style={s.badge}>
              <Text style={s.badgeTxt}>{item.count}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={!loading ? <Text style={s.muted}>Không có dữ liệu.</Text> : null}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root:{ flex:1, backgroundColor:'#0b0b0b' },
  h1:{ color:'#fffb00', fontSize:18, fontWeight:'900', margin:14, textAlign:'center' },
  card:{ backgroundColor:'#151515', borderRadius:14, borderWidth:1, borderColor:'#262626', padding:12, marginHorizontal:14, marginBottom:10 },
  input:{ backgroundColor:'#1e1e1e', color:'#fff', borderWidth:1, borderColor:'#2a2a2a', borderRadius:10, paddingHorizontal:10, paddingVertical:10 },

  row:{ flexDirection:'row', alignItems:'center', gap:10, paddingVertical:12, borderBottomWidth:1, borderBottomColor:'#242424' },
  title:{ color:'#fff', fontWeight:'800' },
  sub:{ color:'#a8a8a8', fontSize:12, marginTop:2 },
  chipsWrap:{ flexDirection:'row', flexWrap:'wrap', gap:6, marginTop:8 },
  chip:{ backgroundColor:'#1e293b', color:'#e2e8f0', paddingHorizontal:8, paddingVertical:6, borderRadius:999, fontSize:12 },
  none:{ color:'#8c8c8c', fontStyle:'italic', marginTop:6 },

  badge:{ backgroundColor:'#fffb00', borderRadius:999, minWidth:28, paddingHorizontal:8, paddingVertical:6, alignItems:'center' },
  badgeTxt:{ color:'#000', fontWeight:'900' },

  muted:{ color:'#8c8c8c', textAlign:'center', marginTop:20 },
});
