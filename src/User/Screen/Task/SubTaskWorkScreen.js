// src/User/Screen/Task/SubTaskWorkScreen.js
import React,{useState,useEffect} from 'react';
import {View,Text,StyleSheet,TouchableOpacity,ScrollView,Image,TextInput,Alert} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { uploadBatch,dateLabel } from '../../../services/uploader';
import { submitReport } from '../../../services/Services';

export default function SubTaskWorkScreen({route,navigation}){
  const {projectId,projectName,task}=route.params;
  const todayKey=dateLabel(new Date());
  const draftKey=`report_${task.id}_${todayKey}`;

  const [sections,setSections]=useState({
    before:{photos:[],note:'',value:''},
    during:{photos:[],note:'',value:''},
    after:{photos:[],note:'',value:''}
  });

  // load draft từ bộ nhớ
  useEffect(()=>{(async()=>{
    const d=await AsyncStorage.getItem(draftKey);
    if(d) setSections(JSON.parse(d));
  })();},[draftKey]);

  const saveDraft=async(data)=>{
    const draftData={...data,meta:{taskId:task.id,taskName:task.task,workName:task.work}};
    setSections(draftData);
    await AsyncStorage.setItem(draftKey,JSON.stringify(draftData));
  };

  const addMedia=async(sec,useCamera=false,type='image')=>{
    const opts=type==='video'
      ?{mediaTypes:ImagePicker.MediaTypeOptions.Videos,videoMaxDuration:120}
      :{mediaTypes:ImagePicker.MediaTypeOptions.Images,quality:0.8};
    const res=useCamera?await ImagePicker.launchCameraAsync(opts):await ImagePicker.launchImageLibraryAsync(opts);
    if(res.canceled) return;
    const asset=res.assets[0];
    const updated={...sections,[sec]:{...sections[sec],photos:[...sections[sec].photos,{uri:asset.uri,type}]}};
    saveDraft(updated);
  };
  const removeMedia=(sec,idx)=>{
    const arr=[...sections[sec].photos];arr.splice(idx,1);
    saveDraft({...sections,[sec]:{...sections[sec],photos:arr}});
  };

  const doSubmit=async()=>{
    try{
      const prefix=`${todayKey}/${projectId}/Report/${task.id}`;
      const up=async(arr,sec)=>uploadBatch({
        files:arr.map((f,i)=>({
          uri:f.uri,
          localUri:f.uri,
          name:`${sec}_${i+1}.${f.type==='video'?'mp4':'jpg'}`
        })),
        prefix:`${prefix}/${sec}`,meta:{projectId,workId:task.id}
      });
      const upBefore=await up(sections.before.photos,'Before');
      const upDuring=await up(sections.during.photos,'During');
      const upAfter=await up(sections.after.photos,'After');

      const payload={
        projectId,projectName,taskId:task.id,date:todayKey,
        work:{
          before:upBefore.map(f=>f.proxyUrl),
          during:upDuring.map(f=>f.proxyUrl),
          after:upAfter.map(f=>f.proxyUrl)
        },
        notes:{
          before:sections.before.note,
          during:sections.during.note,
          after:sections.after.note
        },
        values:{
          before:sections.before.value,
          during:sections.during.value,
          after:sections.after.value
        }
      };

      await submitReport(task.id,payload);
      await AsyncStorage.removeItem(draftKey);

      Alert.alert('✅ Thành công','Báo cáo đã gửi và chờ Admin duyệt');
      // 👉 Điều hướng sang ReportScreen để hiển thị ngay trong "Chờ duyệt"
      navigation.replace('ReportScreen',{projectId,projectName});
    }catch(e){Alert.alert('Lỗi gửi',e.message);}
  };

  const Sec=({label,sec})=>(
    <View style={{marginTop:16}}>
      <Text style={st.h2}>{label}</Text>
      <View style={{flexDirection:'row',gap:8,marginTop:6}}>
        <TouchableOpacity style={st.btn} onPress={()=>addMedia(sec,true,'image')}><Text style={st.btnTxt}>📷</Text></TouchableOpacity>
        <TouchableOpacity style={st.btn} onPress={()=>addMedia(sec,false,'image')}><Text style={st.btnTxt}>🖼️</Text></TouchableOpacity>
        <TouchableOpacity style={st.btn} onPress={()=>addMedia(sec,true,'video')}><Text style={st.btnTxt}>🎥</Text></TouchableOpacity>
      </View>
      <ScrollView horizontal style={{marginTop:6}}>
        {sections[sec].photos.map((p,idx)=>(
          <TouchableOpacity key={idx} onPress={()=>removeMedia(sec,idx)}>
            <Image source={{uri:p.uri}} style={st.thumb}/>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <TextInput placeholder="📝 Ghi chú" placeholderTextColor="#888"
        value={sections[sec].note}
        onChangeText={t=>saveDraft({...sections,[sec]:{...sections[sec],note:t}})}
        style={st.input}/>
      <TextInput placeholder="📊 Nhập thông số" placeholderTextColor="#888"
        value={sections[sec].value}
        onChangeText={t=>saveDraft({...sections,[sec]:{...sections[sec],value:t}})}
        style={st.input}/>
    </View>
  );

  return(
    <ScrollView style={st.root} contentContainerStyle={{padding:16}}>
      <TouchableOpacity onPress={()=>navigation.goBack()} style={st.backBtn}>
        <Ionicons name="arrow-back" size={20} color="#fff"/>
        <Text style={st.backTxt}>Quay lại</Text>
      </TouchableOpacity>
      <Text style={st.h1}>{projectName}</Text>
      <Text style={st.sub}>Task: {task.task}</Text>
      <Sec label="Trước khi làm" sec="before"/>
      <Sec label="Trong khi làm" sec="during"/>
      <Sec label="Sau khi làm" sec="after"/>
      <TouchableOpacity style={[st.btn,st.btnPrimary]} onPress={doSubmit}>
        <Text style={st.btnTxtPrimary}>📤 Gửi báo cáo</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const st=StyleSheet.create({
  root:{flex:1,backgroundColor:'#0b0b0b'},
  backBtn:{flexDirection:'row',alignItems:'center',marginBottom:10},
  backTxt:{color:'#fff',marginLeft:6,fontWeight:'600'},
  h1:{color:'#fff',fontSize:18,fontWeight:'900'},
  sub:{color:'#aaa',marginBottom:10},
  h2:{color:'#fff',fontWeight:'900',marginTop:12},
  btn:{backgroundColor:'#333',padding:8,borderRadius:8,marginRight:8},
  btnTxt:{color:'#fff'},
  btnPrimary:{backgroundColor:'#facc15',marginTop:20},
  btnTxtPrimary:{color:'#000',fontWeight:'900',textAlign:'center'},
  thumb:{width:80,height:80,marginRight:8,borderRadius:8},
  input:{borderWidth:1,borderColor:'#444',borderRadius:8,padding:8,color:'#fff',marginTop:6}
});
