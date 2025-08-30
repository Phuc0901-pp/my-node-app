// src/User/Screen/Task/CheckinScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import dayjs from 'dayjs';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getCredentials } from '../../../utils/secureStore';
import { listTasksForAccount, acceptTask, checkinTask } from '../../../services/Services';
import { uploadBatch, dateLabel } from '../../../services/uploader';

export default function CheckinScreen({ route, navigation }) {
  const { projectId, projectName } = route.params;
  const [account, setAccount] = useState('');
  const [photos, setPhotos] = useState({
    project: [], cccdFront: [], cccdBack: [],
    atlFront: [], atlBack: [], tools: [], docs: []
  });

  const todayKey = dateLabel(new Date());
  const draftKey = `checkin_${projectId}_${todayKey}`;

  useEffect(() => {
    (async () => {
      const creds = await getCredentials().catch(()=>({}));
      setAccount((creds?.account||'').trim());
      const draft = await AsyncStorage.getItem(draftKey);
      if(draft) setPhotos(JSON.parse(draft));
    })();
  }, [draftKey]);

  const saveDraft = async (data) => {
    setPhotos(data);
    await AsyncStorage.setItem(draftKey, JSON.stringify(data));
  };

  const addPhoto = async (field, useCamera=false, type='image') => {
    const opts = type==='video'
      ? { mediaTypes: ImagePicker.MediaTypeOptions.Videos, videoMaxDuration:120 }
      : { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality:0.8 };
    const res = useCamera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if(res.canceled) return;
    const asset = res.assets[0];
    const updated = { ...photos, [field]: [...photos[field], { uri: asset.uri, type }] };
    saveDraft(updated);
  };
  const removePhoto = (field, idx) => {
    const arr = [...photos[field]];
    arr.splice(idx,1);
    saveDraft({ ...photos, [field]: arr });
  };

  const canCheckin = photos.cccdFront.length>0 && photos.cccdBack.length>0 && photos.atlFront.length>0 && photos.atlBack.length>0;

  const doCheckin = async () => {
    try {
      if(!account) throw new Error('Không tìm thấy account');
      const pending = await listTasksForAccount(account,'pending');
      const accepted = await listTasksForAccount(account,'accepted');
      let task = pending.find(t=>String(t.projectId)===String(projectId));
      if(task){ await acceptTask(task.id); }
      else { task = accepted.find(t=>String(t.projectId)===String(projectId)); }
      if(!task) throw new Error('Không có task để checkin');

      const meta = { idCode: account, projectId };
      const prefix = `${todayKey}/${projectId}/Checkin`;
      const uploadSec = (arr,sec)=>uploadBatch({
        files: arr.map((f,i)=>({uri:f.uri,localUri:f.uri,name:`${sec}_${i+1}.${f.type==='video'?'mp4':'jpg'}`, ext:f.type==='video'?'mp4':'jpg'})),
        prefix:`${prefix}/${sec}`, meta
      });

      const upProject=await uploadSec(photos.project,'Project');
      const upCCCD_F=await uploadSec(photos.cccdFront,'CCCD_Front');
      const upCCCD_B=await uploadSec(photos.cccdBack,'CCCD_Back');
      const upATL_F=await uploadSec(photos.atlFront,'ATL_Front');
      const upATL_B=await uploadSec(photos.atlBack,'ATL_Back');
      const upTools =await uploadSec(photos.tools,'Tools');
      const upDocs  =await uploadSec(photos.docs,'Docs');

      const payload = {
        account, projectId, projectName, date: todayKey,
        project: upProject.map(f=>f.proxyUrl),
        cccd: { front: upCCCD_F[0]?.proxyUrl, back: upCCCD_B[0]?.proxyUrl },
        atl: { front: upATL_F[0]?.proxyUrl, back: upATL_B[0]?.proxyUrl },
        tools: upTools.map(f=>f.proxyUrl),
        docs: upDocs.map(f=>f.proxyUrl)
      };

      await checkinTask(task.id, payload);
      await AsyncStorage.removeItem(draftKey);
      Alert.alert('✅ Thành công','Đã chấm công');
      navigation.replace('WorkScreen',{projectId,projectName});
    } catch(e) { Alert.alert('Lỗi Check-in', e.message); }
  };

  const Sec = ({title,field,multi}) => (
    <View style={{marginTop:14}}>
      <Text style={st.label}>{title}</Text>
      <View style={{flexDirection:'row',gap:8,marginTop:6}}>
        <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,true,'image')}><Text style={st.btnTxt}>📷</Text></TouchableOpacity>
        <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,false,'image')}><Text style={st.btnTxt}>🖼️</Text></TouchableOpacity>
        {multi && <TouchableOpacity style={st.btn} onPress={()=>addPhoto(field,true,'video')}><Text style={st.btnTxt}>🎥</Text></TouchableOpacity>}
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
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}><Ionicons name="arrow-back" size={20} color="#fff"/><Text style={st.backTxt}>Quay lại</Text></TouchableOpacity>
      <Text style={st.h1}>Check-in: {projectName}</Text>
      <Sec title="📌 Dự án" field="project" multi/>
      <Sec title="🪪 CCCD mặt trước" field="cccdFront"/>
      <Sec title="🪪 CCCD mặt sau" field="cccdBack"/>
      <Sec title="🛡️ Thẻ ATLĐ mặt trước" field="atlFront"/>
      <Sec title="🛡️ Thẻ ATLĐ mặt sau" field="atlBack"/>
      <Sec title="🔧 Công cụ" field="tools" multi/>
      <Sec title="📑 Hồ sơ" field="docs" multi/>
      {canCheckin
        ? <TouchableOpacity style={[st.btn,st.btnPrimary]} onPress={doCheckin}><Text style={st.btnTxtPrimary}>✅ Chấm công</Text></TouchableOpacity>
        : <Text style={{color:'#facc15',marginTop:10}}>⚠️ Thiếu CCCD & ATLĐ</Text>}
    </ScrollView>
  );
}
const st=StyleSheet.create({root:{flex:1,backgroundColor:'#0b0b0b'},backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},h1:{color:'#fff',fontSize:18,fontWeight:'900',marginBottom:12},label:{color:'#fff',fontWeight:'700'},btn:{backgroundColor:'#333',padding:8,borderRadius:8,marginRight:6},btnTxt:{color:'#fff'},btnPrimary:{backgroundColor:'#22c55e',marginTop:20},btnTxtPrimary:{color:'#000',fontWeight:'900',textAlign:'center'},thumb:{width:80,height:80,marginRight:8,borderRadius:8}});
