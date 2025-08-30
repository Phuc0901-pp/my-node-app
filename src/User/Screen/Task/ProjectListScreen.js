import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, listProjects } from '../../../services/Services';

export default function ProjectListScreen({ navigation }) {
  const [account, setAccount] = useState('');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account||'').trim();
      setAccount(acc);

      if (acc) {
        const allTasks = [
          ...(await listTasksForAccount(acc,'pending')),
          ...(await listTasksForAccount(acc,'accepted'))
        ];
        const projMeta = await listProjects();

        // group theo projectId
        const projMap = {};
        allTasks.forEach(t=>{
          if (!projMap[t.projectId]) projMap[t.projectId] = { id:t.projectId, name:'', total:0, done:0 };
          projMap[t.projectId].total++;
          if (t.status==='DONE' || t.reportStatus==='APPROVED') projMap[t.projectId].done++;
        });

        // gắn tên từ listProjects
        const list = Object.values(projMap).map(p=>{
          const m = projMeta.find(x=>String(x.id)===String(p.id));
          return { ...p, name:m?.name||(`Dự án ${p.id}`), percent: p.total? Math.round((p.done/p.total)*100):0 };
        });

        setProjects(list);
      }
    } catch(e) {
      Alert.alert('Lỗi load Projects', e.message);
    } finally {
      setLoading(false);
    }
  },[]);

  useEffect(()=>{ load(); },[load]);
  useFocusEffect(useCallback(()=>{ load(); },[load]));

  const renderProject = (p)=>(
    <TouchableOpacity key={p.id} style={st.card} onPress={()=>
      navigation.push('ProjectDetail',{ projectId:p.id, projectName:p.name })
    }>
      <Text style={st.title}>{p.name}</Text>
      <Text style={st.meta}>{p.done}/{p.total} công việc ({p.percent}%)</Text>
      <View style={st.progressWrap}>
        <View style={[st.progressBar,{width:`${p.percent}%`}]} />
      </View>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      <Text style={st.h1}>Danh sách dự án</Text>
      {loading && <ActivityIndicator color="#fffb00" style={{marginTop:20}}/>}
      {!loading && projects.length===0 && <Text style={st.no}>— Không có dự án nào —</Text>}
      {projects.map(renderProject)}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  root:{flex:1,backgroundColor:'#0b0b0b'},
  h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},
  card:{backgroundColor:'#151515',padding:12,borderRadius:10,marginBottom:12},
  title:{color:'#fff',fontSize:16,fontWeight:'900'},
  meta:{color:'#aaa',marginTop:4,marginBottom:6},
  progressWrap:{height:8,backgroundColor:'#333',borderRadius:4,overflow:'hidden'},
  progressBar:{height:8,backgroundColor:'#fffb00'},
  no:{color:'#888',fontStyle:'italic'}
});
