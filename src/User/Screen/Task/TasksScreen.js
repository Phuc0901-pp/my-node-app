import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, listProjects } from '../../../services/Services';
import { useUserTaskContext } from '../../../Context/UserTaskContext';

export default function TasksScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState([]);
  const [accepted, setAccepted] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [projMap, setProjMap] = useState({});
  const { refreshUserCounts } = useUserTaskContext();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account || '').trim();
      const [p, a, projs] = await Promise.all([
        acc ? listTasksForAccount(acc, 'pending')  : [],
        acc ? listTasksForAccount(acc, 'accepted') : [],
        listProjects()
      ]);
      const map = {};
      (projs||[]).forEach(x => { map[String(x.id)] = x.name; });
      setProjMap(map);
      setPending(p||[]); setAccepted(a||[]);
    } finally { setLoading(false); }
  }, []);

  useEffect(()=>{ load(); }, [load]);
  useFocusEffect(useCallback(()=>{ load(); }, [load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    await refreshUserCounts?.();
    setRefreshing(false);
  }, [load, refreshUserCounts]);

  const projects = useMemo(() => {
    const byProj = new Map();
    const all = [...pending, ...accepted];
    all.forEach(t => {
      const pid = String(t.projectId || '—');
      const arr = byProj.get(pid) || [];
      arr.push(t);
      byProj.set(pid, arr);
    });
    return Array.from(byProj.entries()).map(([projectId, tasks]) => {
      const stats = { total: tasks.length, pending:0, inProgress:0, accepted:0, done:0 };
      tasks.forEach(x => {
        const st = String(x.status||'').toUpperCase();
        if (!st || st==='PENDING') stats.pending++;
        if (st==='ACCEPTED')       stats.accepted++;
        if (st==='IN_PROGRESS')    stats.inProgress++;
        if (st==='DONE')           stats.done++;
      });
      return { projectId, projectName: projMap[String(projectId)] || String(projectId), tasks, stats };
    });
  }, [pending, accepted, projMap]);

  const Card = ({ proj }) => (
    <TouchableOpacity
      style={s.card}
      onPress={() => navigation.navigate('TaskBucket', { projectId: proj.projectId, projectName: proj.projectName })}
    >
      <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
        <Text style={s.title}>Dự án: {proj.projectName}</Text>
        <Ionicons name="chevron-forward" size={18} color="#9aa" />
      </View>
      <View style={s.row}>
        <Badge label="Chờ"        val={proj.stats.pending} />
        <Badge label="Accepted"   val={proj.stats.accepted} />
        <Badge label="Đang làm"   val={proj.stats.inProgress} />
        <Badge label="Xong"       val={proj.stats.done} />
      </View>
      <Text style={s.mutedSmall}>Tổng task: {proj.stats.total}</Text>
    </TouchableOpacity>
  );

  const Badge = ({label, val}) => (
    <View style={s.badge}>
      <Text style={s.badgeVal}>{val}</Text>
      <Text style={s.badgeLbl}>{label}</Text>
    </View>
  );

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={{ padding:16, paddingBottom:24 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
    >
      <Text style={s.h1}>Dự án bạn phụ trách</Text>
      {loading && <ActivityIndicator style={{marginTop:12}} color="#fffb00" />}

      {!loading && projects.length === 0 ? (
        <Text style={s.muted}>— Không có công việc —</Text>
      ) : projects.map(p => <Card key={p.projectId} proj={p} />)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root:{flex:1, backgroundColor:'#0b0b0b'},
  h1:{color:'#fff', fontWeight:'900', fontSize:18, marginBottom:10},
  card:{backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, marginBottom:12},
  title:{color:'#fff', fontWeight:'800'},
  row:{flexDirection:'row', gap:10, marginTop:10, flexWrap:'wrap'},
  badge:{backgroundColor:'#1b1b1b', borderWidth:1, borderColor:'#2a2a2a', borderRadius:10, paddingVertical:6, paddingHorizontal:10},
  badgeVal:{color:'#fffb00', fontWeight:'900'},
  badgeLbl:{color:'#cfcfcf', marginTop:2, fontSize:12},
  muted:{color:'#8c8c8c', fontStyle:'italic', textAlign:'center', marginTop:20},
  mutedSmall:{color:'#8c8c8c', fontSize:12, marginTop:8},
});
