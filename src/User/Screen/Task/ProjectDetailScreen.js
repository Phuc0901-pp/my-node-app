import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import dayjs from 'dayjs';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount } from '../../../services/Services';

export default function ProjectDetailScreen({ route, navigation }) {
  const { projectId, projectName } = route.params;
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account||'').trim();
      if (acc) {
        const all = [
          ...(await listTasksForAccount(acc,'pending')),
          ...(await listTasksForAccount(acc,'accepted'))
        ];
        setTasks(all.filter(t=>String(t.projectId)===String(projectId)));
      }
    } catch(e) {
      Alert.alert('Lỗi load Tasks', e.message);
    } finally {
      setLoading(false);
    }
  },[projectId]);

  useEffect(()=>{ load(); },[load]);
  useFocusEffect(useCallback(()=>{ load(); },[load]));

  const stats = {
    checkin: tasks.filter(t=>!t.status || t.status==='PENDING').length,
    work: tasks.filter(t=>['ACCEPTED','IN_PROGRESS'].includes(t.status)).length,
    report: tasks.filter(t=>t.reportStatus).length,
    checkout: tasks.filter(t=>t.reportStatus==='APPROVED').length,
  };

  const Shortcut = ({icon,label,badge,screen,color})=>(
    <TouchableOpacity style={[st.shortcut,{backgroundColor:color}]} 
      onPress={()=>navigation.push(screen,{projectId,projectName})}>
      <Ionicons name={icon} size={22} color="#fff" style={st.icon}/>
      <Text style={st.shortcutTxt}>{label}</Text>
      {badge>0 && <View style={st.badge}><Text style={st.badgeTxt}>{badge}</Text></View>}
    </TouchableOpacity>
  );

  return (
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      {/* nút quay lại */}
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}>
        <Ionicons name="arrow-back" size={20} color="#fff"/>
        <Text style={st.backTxt}>Quay lại</Text>
      </TouchableOpacity>

      <Text style={st.h1}>{projectName}</Text>

      <View style={st.grid}>
        <Shortcut icon="log-in-outline" label="Check-in" badge={stats.checkin} screen="CheckinScreen" color="#06b6d4"/>
        <Shortcut icon="construct-outline" label="Work" badge={stats.work} screen="WorkScreen" color="#ef4444"/>
        <Shortcut icon="cloud-upload-outline" label="Report" badge={stats.report} screen="ReportScreen" color="#22c55e"/>
        <Shortcut icon="log-out-outline" label="Checkout" badge={stats.checkout} screen="CheckoutScreen" color="#8b5cf6"/>
      </View>

      <Text style={st.h2}>Danh sách công việc</Text>
      {loading && <ActivityIndicator color="#fffb00"/>}
      {!loading && tasks.length===0 && <Text style={st.no}>— Không có công việc —</Text>}
      {tasks.map(t=>(
        <View key={t.id} style={st.card}>
          <Text style={st.work}>{t.work||'-'}</Text>
          <Text style={st.task}>{t.task||'-'}</Text>
          <Text style={st.meta}>
            {t.start?dayjs(t.start).format('DD/MM HH:mm'):'-'} → {t.end?dayjs(t.end).format('DD/MM HH:mm'):'-'}
          </Text>
          <Text style={st.meta}>Status: {t.status||'PENDING'} | Report: {t.reportStatus||'-'}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const st=StyleSheet.create({
  root:{flex:1,backgroundColor:'#0b0b0b'},
  backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},
  backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},
  h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},
  h2:{color:'#fff',fontSize:16,fontWeight:'700',marginTop:10,marginBottom:6},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:12,marginBottom:16},
  shortcut:{flex:1,minWidth:'45%',borderRadius:12,padding:12,position:'relative'},
  shortcutTxt:{color:'#fff',fontWeight:'800'},
  icon:{marginBottom:8},
  badge:{position:'absolute',right:10,top:10,paddingHorizontal:6,paddingVertical:2,borderRadius:10,backgroundColor:'#facc15'},
  badgeTxt:{color:'#000',fontWeight:'900',fontSize:12},
  card:{backgroundColor:'#be185d',padding:12,borderRadius:10,marginBottom:10}, // hồng
  work:{color:'#fff',fontSize:15,fontWeight:'900'},
  task:{color:'#fff',fontSize:13,marginBottom:4},
  meta:{color:'#eee',fontSize:12},
  no:{color:'#888',fontStyle:'italic'}
});
