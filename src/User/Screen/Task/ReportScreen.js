// src/User/Screen/Task/ReportScreen.js
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, submitReport } from '../../../services/Services';
import { uploadBatch } from '../../../services/uploader';

export default function ReportScreen({ route, navigation }) {
  const { projectId, projectName } = route.params;
  const [drafts, setDrafts] = useState([]);
  const [waiting, setWaiting] = useState([]);
  const [approved, setApproved] = useState([]);   // ✅ đã duyệt
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);   // draft tick chọn

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account||'').trim();

      // 1. Load draft trong AsyncStorage
      const keys = await AsyncStorage.getAllKeys();
      const subs = keys.filter(k => k.startsWith('report_'));
      const items = [];
      for (let k of subs) {
        const d = await AsyncStorage.getItem(k);
        if (d) {
          const parsed = JSON.parse(d);
          items.push({ key:k, taskId:parsed?.meta?.taskId, data:parsed });
        }
      }
      setDrafts(items);

      // 2. Load từ GAS
      if (acc) {
        const accepted = await listTasksForAccount(acc,'accepted');
        const projTasks = accepted.filter(t=>String(t.projectId)===String(projectId));
        setWaiting(projTasks.filter(t=>t.reportStatus==='PENDING_REVIEW'));
        setApproved(projTasks.filter(t=>t.reportStatus==='APPROVED')); // ✅ load approved
      }
    } catch(e) {
      Alert.alert('Lỗi load report', e.message);
    } finally {
      setLoading(false);
    }
  },[projectId]);

  useEffect(()=>{ load(); },[load]);

  const doSubmitMany = async (draftList) => {
    try {
      for (const draft of draftList) {
        const prefix=`${projectId}/Task/${draft.taskId}`;
        const up = async (arr,sec)=>uploadBatch({
          files:arr.map((f,i)=>({
            uri:f.uri,
            localUri:f.uri,
            name:`${sec}_${i+1}.${f.type==='video'?'mp4':'jpg'}`
          })),
          prefix:`${prefix}/${sec}`,meta:{projectId,workId:draft.taskId}
        });

        const upBefore=await up(draft.data.before.photos,'Before');
        const upDuring=await up(draft.data.during.photos,'During');
        const upAfter =await up(draft.data.after.photos,'After');

        const payload={
          projectId,projectName,taskId:draft.taskId,
          work:{
            before:upBefore.map(f=>f.proxyUrl),
            during:upDuring.map(f=>f.proxyUrl),
            after: upAfter.map(f=>f.proxyUrl)
          },
          notes:{
            before:draft.data.before.note,
            during:draft.data.during.note,
            after:draft.data.after.note
          },
          values:{
            before:draft.data.before.value,
            during:draft.data.during.value,
            after:draft.data.after.value
          }
        };

        await submitReport(draft.taskId,payload);
        await AsyncStorage.removeItem(draft.key);
      }
      Alert.alert('✅ Thành công',`Đã gửi ${draftList.length} báo cáo`);
      setSelected([]);
      load();
    } catch(e) {
      Alert.alert('Lỗi gửi', e.message);
    }
  };

  const doSubmitOne = async (draft) => {
    await doSubmitMany([draft]);
  };

  const toggleSelect = (key) => {
    setSelected(prev =>
      prev.includes(key) ? prev.filter(k=>k!==key) : [...prev,key]
    );
  };

  const selectedDrafts = drafts.filter(d=>selected.includes(d.key));

  const allApproved = waiting.length===0 && drafts.length===0 && approved.length>0;

  return (
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      {/* back */}
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}>
        <Ionicons name="arrow-back" size={20} color="#fff"/>
        <Text style={st.backTxt}>Quay lại</Text>
      </TouchableOpacity>

      <Text style={st.h1}>Report: {projectName}</Text>
      {loading && <ActivityIndicator color="#fffb00" style={{marginTop:20}}/>}

      {/* Draft chưa gửi */}
      <Text style={st.h2}>📌 Chưa gửi báo cáo</Text>
      {!drafts.length && <Text style={st.no}>— Không có —</Text>}
      {drafts.map((d,idx)=>(
        <TouchableOpacity key={idx} onPress={()=>toggleSelect(d.key)} style={[st.card, selected.includes(d.key)&&st.cardSelected]}>
          <Text style={st.task}>{d.data?.meta?.taskName || '(Không tên)'}</Text>
          <Text style={st.meta}>Hạng mục: {d.data?.meta?.workName || '-'}</Text>
          <View style={{flexDirection:'row',marginTop:6,gap:8}}>
            <TouchableOpacity style={st.btnSend} onPress={()=>doSubmitOne(d)}>
              <Text style={st.btnTxt}>📤 Gửi ngay</Text>
            </TouchableOpacity>
            <Text style={{color:selected.includes(d.key)?'#22c55e':'#888'}}>✓ Chọn</Text>
          </View>
        </TouchableOpacity>
      ))}

      {/* Nút gửi nhiều */}
      {selectedDrafts.length>0 && (
        <TouchableOpacity style={st.btnSendAll} onPress={()=>doSubmitMany(selectedDrafts)}>
          <Text style={st.btnTxtAll}>📤 Gửi {selectedDrafts.length} báo cáo đã chọn</Text>
        </TouchableOpacity>
      )}

      {/* Đang chờ duyệt */}
      <Text style={st.h2}>📨 Chờ duyệt</Text>
      {!waiting.length && <Text style={st.no}>— Không có —</Text>}
      {waiting.map((t,idx)=>(
        <View key={idx} style={[st.card,{borderLeftColor:'#3b82f6'}]}>
          <Text style={st.task}>{t.task} - {t.work}</Text>
          <Text style={st.meta}>Status: {t.reportStatus}</Text>
        </View>
      ))}

      {/* Đã duyệt */}
      <Text style={st.h2}>✅ Đã duyệt</Text>
      {!approved.length && <Text style={st.no}>— Không có —</Text>}
      {approved.map((t,idx)=>(
        <View key={idx} style={[st.card,{borderLeftColor:'#22c55e'}]}>
          <Text style={st.task}>{t.task} - {t.work}</Text>
          <Text style={st.meta}>Status: {t.reportStatus}</Text>
        </View>
      ))}

      {/* Điều hướng Checkout */}
      {allApproved && (
        <TouchableOpacity style={st.btnCheckout} onPress={()=>navigation.push('CheckoutScreen',{projectId,projectName})}>
          <Text style={st.btnTxtCheckout}>🔓 Tất cả đã duyệt → Checkout</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const st=StyleSheet.create({
  root:{flex:1,backgroundColor:'#0b0b0b'},
  backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},
  backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},
  h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},
  h2:{color:'#facc15',fontSize:16,fontWeight:'700',marginTop:10,marginBottom:6},
  card:{backgroundColor:'#151515',padding:12,borderRadius:10,marginBottom:10,borderLeftWidth:4,borderLeftColor:'#facc15'},
  cardSelected:{borderColor:'#22c55e',borderWidth:2},
  task:{color:'#fff',fontSize:14,fontWeight:'700',marginBottom:4},
  meta:{color:'#aaa',fontSize:12},
  btnSend:{backgroundColor:'#22c55e',padding:6,borderRadius:6,alignItems:'center'},
  btnSendAll:{marginTop:12,backgroundColor:'#f97316',padding:10,borderRadius:8,alignItems:'center'},
  btnTxt:{color:'#000',fontWeight:'800'},
  btnTxtAll:{color:'#fff',fontWeight:'900'},
  btnCheckout:{marginTop:20,backgroundColor:'#06b6d4',padding:12,borderRadius:10,alignItems:'center'},
  btnTxtCheckout:{color:'#fff',fontWeight:'900'},
  no:{color:'#888',fontStyle:'italic'}
});
