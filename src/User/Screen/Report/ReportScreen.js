// src/User/Screen/Report/ReportScreen.js
import React, { useCallback, useState } from 'react';
import { SectionList, View, Text, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount } from '../../../services/Services';
import { useUserTaskContext } from '../../../Context/UserTaskContext';

export default function ReportScreen() {
  const { reportCounts, refreshCounts } = useUserTaskContext();
  const [sections, setSections] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback( async () => {
    setRefreshing(true);
    try {
      const creds = await getCredentials().catch(()=>({}));
      const acc = creds?.account || '';
      if (!acc) {
        setSections([]);
        return;
      }

      const [pending, accepted] = await Promise.all([
        listTasksForAccount(acc, 'pending'),
        listTasksForAccount(acc, 'accepted'),
      ]);
      const all = [...pending, ...accepted];

      const pend = all.filter(t => String(t.reportStatus||'').toUpperCase() === 'PENDING_REVIEW');
      const ok   = all.filter(t => String(t.reportStatus||'').toUpperCase() === 'APPROVED');

      // Gom theo Project để user dễ quản lý
      const groupByProject = (arr) => {
        const map = {};
        arr.forEach(t=>{
          if (!map[t.projectId]) map[t.projectId] = [];
          map[t.projectId].push(t);
        });
        return Object.keys(map).map(pid=>({ title:`📌 Project ${pid}`, data:map[pid] }));
      };

      setSections([
        { title:`📨 Chờ duyệt (${pend.length})`, data:[], color:'#f97316', children: groupByProject(pend) },
        { title:`✅ Đã duyệt (${ok.length})`, data:[], color:'#22c55e', children: groupByProject(ok) },
      ]);

      await refreshCounts();
    } finally { setRefreshing(false); }
  }, [refreshCounts]);

  useFocusEffect(React.useCallback(() => { load(); }, [load]));

  const renderProject = (section) => (
    <View key={section.title} style={{marginBottom:10}}>
      <Text style={[s.h3,{color:'#38bdf8'}]}>{section.title}</Text>
      {section.data.map((item, idx)=>(
        <View key={idx} style={[s.card,{borderLeftColor:item.reportStatus==='APPROVED'?'#22c55e':'#f97316'}]}>
          <Text style={s.title}>{item.task || '(No Task)'}</Text>
          <Text style={s.sub}>{item.work || '(No Work)'}</Text>
          <Text style={s.meta}>📅 {item.start || '—'} → {item.end || '—'}</Text>
          <Text style={[s.tag,{color:item.reportStatus==='APPROVED'?'#22c55e':'#f97316'}]}>
            {item.reportStatus || '—'}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <SectionList
      style={{flex:1, backgroundColor:'#0b0b0b'}}
      sections={sections}
      keyExtractor={(it,idx)=>String(it?.id||idx)}
      renderSectionHeader={({section}) => <Text style={[s.h2,{color:section.color}]}>{section.title}</Text>}
      renderItem={({item,section}) => null}
      ListHeaderComponent={
        <View style={{padding:16}}>
          <Text style={{color:'#fff'}}>
            Tổng quan • Chờ duyệt: {reportCounts.pending} • Đã duyệt: {reportCounts.approved}
          </Text>
        </View>
      }
      contentContainerStyle={{padding:16, paddingBottom:24}}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor="#fffb00" />}
      ListEmptyComponent={<Text style={{color:'#8c8c8c', textAlign:'center', marginTop:20}}>— Không có report —</Text>}
      renderSectionFooter={({section}) => section.children?.map(renderProject)}
    />
  );
}

const s = StyleSheet.create({
  h2:{fontWeight:'900', marginTop:8, marginBottom:6, fontSize:16},
  h3:{fontWeight:'700', marginVertical:4, fontSize:14},
  card:{backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, marginBottom:8, borderLeftWidth:5},
  title:{color:'#fff', fontWeight:'800', fontSize:15},
  sub:{color:'#ccc', marginTop:2, fontSize:13},
  meta:{color:'#aaa', marginTop:2, fontSize:12},
  tag:{fontWeight:'900', marginTop:4}
});
