// src/User/Screen/Task/WorkScreen.js
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import dayjs from 'dayjs';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, acceptTask } from '../../../services/Services';

export default function WorkScreen({ route, navigation }) {
  const { projectId, projectName } = route.params;
  const [tasks, setTasks] = useState([]); const [loading,setLoading]=useState(true);

  const load = useCallback(async()=>{
    try{
      setLoading(true);
      const creds=await getCredentials().catch(()=>({}));
      const acc=(creds?.account||'').trim();
      if(acc){
        const pending=await listTasksForAccount(acc,'pending');
        const accepted=await listTasksForAccount(acc,'accepted');
        setTasks([...pending,...accepted].filter(t=>String(t.projectId)===String(projectId)));
      }
    }catch(e){Alert.alert('Lỗi tải',e.message);}finally{setLoading(false);}
  },[projectId]);

  useEffect(()=>{load();},[load]);
  useFocusEffect(useCallback(()=>{load();},[load]));

  const doAccept=async(id)=>{try{await acceptTask(id);Alert.alert('Đã nhận');load();}catch(e){Alert.alert('Lỗi',e.message);}};

  const pending=tasks.filter(t=>!t.status||t.status==='PENDING');
  const doing=tasks.filter(t=>['ACCEPTED','IN_PROGRESS'].includes(t.status));

  const Card=({t,color})=>(
    <View style={[st.card,{borderLeftColor:color}]}>
      <Text style={st.work}>{t.work||'-'}</Text>
      <Text style={st.task}>{t.task||'-'}</Text>
      <Text style={st.meta}>{t.start?dayjs(t.start).format('DD/MM HH:mm'):'-'} → {t.end?dayjs(t.end).format('DD/MM HH:mm'):'-'}</Text>
      <Text style={st.meta}>Status: {t.status||'PENDING'}</Text>
      {(!t.status||t.status==='PENDING')
        ? <TouchableOpacity style={st.btnAccept} onPress={()=>doAccept(t.id)}><Text style={st.btnTxt}>Nhận việc</Text></TouchableOpacity>
        : <TouchableOpacity style={st.btnCont} onPress={()=>navigation.push('SubTaskWork',{projectId,projectName,task:t})}><Text style={st.btnTxt}>Tiếp tục làm</Text></TouchableOpacity>}
    </View>
  );

  return (
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}><Ionicons name="arrow-back" size={20} color="#fff"/><Text style={st.backTxt}>Quay lại</Text></TouchableOpacity>
      <Text style={st.h1}>Work: {projectName}</Text>
      {loading&&<ActivityIndicator color="#fffb00" style={{marginTop:20}}/>}
      <Text style={st.h2}>📌 Chưa nhận</Text>
      {!pending.length&&<Text style={st.no}>— Không có —</Text>}
      {pending.map(t=><Card key={t.id} t={t} color="#f87171"/>)}
      <Text style={st.h2}>⚡ Đang làm</Text>
      {!doing.length&&<Text style={st.no}>— Không có —</Text>}
      {doing.map(t=><Card key={t.id} t={t} color="#4ade80"/>)}
    </ScrollView>
  );
}
const st=StyleSheet.create({root:{flex:1,backgroundColor:'#0b0b0b'},backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},h2:{color:'#facc15',fontSize:16,fontWeight:'700',marginTop:10,marginBottom:6},card:{backgroundColor:'#151515',padding:12,borderRadius:10,marginBottom:10,borderLeftWidth:6},work:{color:'#fff',fontSize:15,fontWeight:'900'},task:{color:'#ccc',fontSize:13,marginBottom:4},meta:{color:'#aaa',fontSize:12},btnAccept:{marginTop:8,backgroundColor:'#facc15',padding:8,borderRadius:6,alignItems:'center'},btnCont:{marginTop:8,backgroundColor:'#3b82f6',padding:8,borderRadius:6,alignItems:'center'},btnTxt:{color:'#000',fontWeight:'800'},no:{color:'#888',fontStyle:'italic'}});
