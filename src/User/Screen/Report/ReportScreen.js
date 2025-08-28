import React, {useCallback, useState} from 'react';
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
      const [pending, accepted] = await Promise.all([
        acc ? listTasksForAccount(acc, 'pending')  : [],
        acc ? listTasksForAccount(acc, 'accepted') : [],
      ]);
      const all = [...pending, ...accepted];
      const pend = all.filter(t => (String(t.reportStatus||'').toUpperCase() === 'PENDING_REVIEW'));
      const ok   = all.filter(t => (String(t.reportStatus||'').toUpperCase() === 'APPROVED'));
      setSections([
        { title:`Chờ duyệt (${pend.length})`, data: pend },
        { title:`Đã duyệt (${ok.length})`, data: ok },
      ]);
      await refreshCounts();
    } finally { setRefreshing(false); }
  }, [refreshCounts]);

  useFocusEffect(React.useCallback(() => { load(); }, [load]));

  return (
    <SectionList
      style={{flex:1, backgroundColor:'#0b0b0b'}}
      sections={sections}
      keyExtractor={(it,idx)=>String(it?.id||idx)}
      renderSectionHeader={({section}) => <Text style={s.h2}>{section.title}</Text>}
      renderItem={({item}) => (
        <View style={s.card}>
          <Text style={s.title}>{item.projectId} • {item.task}</Text>
          {!!item.work && <Text style={s.mono}>{item.work}</Text>}
          <Text style={s.tag}>Report: {item.reportStatus || '—'}</Text>
        </View>
      )}
      ListHeaderComponent={
        <View style={{padding:16}}>
          <Text style={{color:'#fff'}}>Chờ duyệt: {reportCounts.pending} • Đã duyệt: {reportCounts.approved}</Text>
        </View>
      }
      contentContainerStyle={{padding:16, paddingBottom:24}}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor="#fffb00" />}
      ListEmptyComponent={<Text style={{color:'#8c8c8c', textAlign:'center', marginTop:20}}>— Không có report —</Text>}
    />
  );
}
const s = StyleSheet.create({
  h2:{color:'#fff', fontWeight:'900', marginTop:8, marginBottom:6},
  card:{backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', borderRadius:12, padding:12, marginBottom:10},
  title:{color:'#fff', fontWeight:'800'},
  mono:{color:'#cfcfcf', marginTop:4},
  tag:{color:'#a8a8a8', marginTop:6},
});
