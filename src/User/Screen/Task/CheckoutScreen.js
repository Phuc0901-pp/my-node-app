// src/User/Screen/Task/CheckoutScreen.js
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Image } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import dayjs from 'dayjs';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, checkoutTask } from '../../../services/Services';
import { uploadBatch, dateLabel } from '../../../services/uploader';

export default function CheckoutScreen({ route, navigation }) {
  const { projectId, projectName } = route.params;
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [photos, setPhotos] = useState({
    after: [], // ảnh dự án sau khi làm
    docs: []   // biên bản hồ sơ
  });

  const todayKey = dateLabel(new Date());

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account||'').trim();
      if (!acc) return;

      const accepted = await listTasksForAccount(acc,'accepted');
      const projTasks = accepted.filter(t=>String(t.projectId)===String(projectId));
      setTasks(projTasks);
    } catch(e) {
      Alert.alert('Lỗi load Checkout', e.message);
    } finally {
      setLoading(false);
    }
  },[projectId]);

  useEffect(()=>{ load(); },[load]);

  const allApproved = tasks.length>0 && tasks.every(t=>t.reportStatus==='APPROVED');

  const addPhoto = async (field, useCamera=false, type='image') => {
    try {
      const opts = type==='video'
        ? { mediaTypes: ImagePicker.MediaTypeOptions.Videos, videoMaxDuration:120 }
        : { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality:0.8 };
      const res = useCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if(res.canceled) return;
      const asset = res.assets[0];
      setPhotos(p=>({...p,[field]:[...p[field],{uri:asset.uri,type}]}));
    } catch(e){ Alert.alert('Lỗi chọn ảnh', e.message); }
  };
  const removePhoto=(field,idx)=>{
    const arr=[...photos[field]];arr.splice(idx,1);
    setPhotos(p=>({...p,[field]:arr}));
  };

  const doCheckout = async () => {
    try {
      if (!allApproved) throw new Error('Chưa đủ điều kiện Checkout');

      // upload ảnh checkout
      const prefix=`${todayKey}/${projectId}/Checkout`;
      const up = async (arr,sec)=>uploadBatch({
        files:arr.map((f,i)=>({
          uri:f.uri, localUri:f.uri,
          name:`${sec}_${i+1}.${f.type==='video'?'mp4':'jpg'}`
        })),
        prefix:`${prefix}/${sec}`, meta:{projectId}
      });

      const upAfter = await up(photos.after,'After');
      const upDocs  = await up(photos.docs,'Docs');

      for (const t of tasks) {
        await checkoutTask(t.id, {
          projectId, date:todayKey,
          checkout:{
            after:upAfter.map(f=>f.proxyUrl),
            docs: upDocs.map(f=>f.proxyUrl)
          }
        });
      }
      Alert.alert('✅ Thành công', 'Đã Checkout toàn bộ công việc trong dự án');
      navigation.goBack();
    } catch(e) {
      Alert.alert('Lỗi Checkout', e.message);
    }
  };

  const Sec=({label,field})=>(
    <View style={{marginTop:14}}>
      <Text style={st.label}>{label}</Text>
      <View style={{flexDirection:'row',gap:8,marginTop:6}}>
        <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,true,'image')}>
          <Text style={st.btnTxt}>📷</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,false,'image')}>
          <Text style={st.btnTxt}>🖼️</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,true,'video')}>
          <Text style={st.btnTxt}>🎥</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal style={{marginTop:6}}>
        {photos[field].map((p,idx)=>(
          <TouchableOpacity key={idx} onPress={()=>removePhoto(field,idx)}>
            <Image source={{uri:p.uri}} style={st.thumb}/>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      {/* back */}
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}>
        <Ionicons name="arrow-back" size={20} color="#fff"/>
        <Text style={st.backTxt}>Quay lại</Text>
      </TouchableOpacity>

      <Text style={st.h1}>Checkout: {projectName}</Text>
      {loading && <ActivityIndicator color="#fffb00" style={{marginTop:20}}/>}

      <View style={st.box}>
        <Text style={st.label}>📊 Tiến độ:</Text>
        {tasks.map((t,idx)=>(
          <Text key={idx} style={st.task}>
            {t.task} - {t.work} → {t.reportStatus||'-'}
          </Text>
        ))}
      </View>

      {allApproved ? (
        <>
          <Sec label="📷 Ảnh dự án sau khi làm" field="after"/>
          <Sec label="📑 Biên bản hoàn thành" field="docs"/>

          <TouchableOpacity style={[st.btn,st.btnPrimary]} onPress={doCheckout}>
            <Text style={st.btnTxtPrimary}>✅ Checkout dự án</Text>
          </TouchableOpacity>
        </>
      ) : (
        <Text style={{color:'#facc15',marginTop:20}}>
          ⚠️ Cần tất cả báo cáo được Admin duyệt mới có thể Checkout.
        </Text>
      )}
    </ScrollView>
  );
}

const st=StyleSheet.create({
  root:{flex:1,backgroundColor:'#0b0b0b'},
  backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},
  backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},
  h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},
  box:{backgroundColor:'#151515',padding:12,borderRadius:10},
  label:{color:'#facc15',fontWeight:'700',marginBottom:6},
  task:{color:'#fff',marginBottom:4},
  btn:{backgroundColor:'#333',padding:8,borderRadius:8,marginRight:8},
  btnTxt:{color:'#fff'},
  btnPrimary:{backgroundColor:'#22c55e',marginTop:20},
  btnTxtPrimary:{color:'#000',fontWeight:'900'},
  thumb:{width:80,height:80,marginRight:8,borderRadius:8}
});
