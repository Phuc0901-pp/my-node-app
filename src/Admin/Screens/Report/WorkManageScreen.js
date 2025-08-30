// src/Admin/Screen/Task/WorkManageScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  Alert, RefreshControl, ActivityIndicator, Modal, Image, Linking, ScrollView 
} from 'react-native';
import { listAllTasks, reviewReport, reopenTask, getTaskById } from '../../../services/Services';
import { useAdminTaskContext } from '../../../Context/AdminTaskContext';

export default function WorkManageScreen() {
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState([]);
  const [approved, setApproved] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const { refreshAdminCounts } = useAdminTaskContext();

  const [viewModal, setViewModal] = useState(false);
  const [currentFiles, setCurrentFiles] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await listAllTasks();
      setPending(all.filter(x => String(x.reportStatus||'') === 'PENDING_REVIEW'));
      setApproved(all.filter(x => String(x.reportStatus||'') === 'APPROVED'));
    } finally { setLoading(false); }
  }, []);

  useEffect(()=>{ load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    await refreshAdminCounts?.();
    setRefreshing(false);
  }, [load, refreshAdminCounts]);

  const doApprove = async (it) => {
    try {
      await reviewReport(it.id, 'APPROVE', 'OK');
      Alert.alert('Thành công', 'Đã duyệt report.');
      onRefresh();
    } catch(e){ Alert.alert('Lỗi', e?.message || 'Không duyệt được.'); }
  };
  const doReject = async (it) => {
    try {
      await reviewReport(it.id, 'REJECT', 'Thiếu minh chứng');
      Alert.alert('Thành công', 'Đã từ chối report.');
      onRefresh();
    } catch(e){ Alert.alert('Lỗi', e?.message || 'Không từ chối được.'); }
  };
  const doReopen = async (it) => {
    try {
      await reopenTask(it.id, 'Cần làm lại 1 số bước');
      Alert.alert('OK', 'Đã mở lại task.');
      onRefresh();
    } catch(e){ Alert.alert('Lỗi', e?.message || 'Không mở lại được.'); }
  };

  const openFiles = async (taskId) => {
    try {
      const full = await getTaskById(taskId); // có REPORT_JSON
      let files = [];
      try {
        const rep = full.REPORT_JSON ? JSON.parse(full.REPORT_JSON) : {};
        files = [
          ...(rep?.work?.before || []),
          ...(rep?.work?.during || []),
          ...(rep?.work?.after  || []),
        ];

        // chuẩn hóa: nếu chỉ là string thì convert thành object
        files = files.map((f, idx) => {
          if (typeof f === 'string') {
            return { proxyUrl: f, name: `media_${idx+1}.jpg` };
          }
          return f;
        });
      } catch {}
      setCurrentFiles(files);
      setViewModal(true);
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không đọc được report');
    }
  };

  const Item = ({ item, kind }) => (
    <View style={s.row}>
      <View style={{ flex:1 }}>
        <Text style={s.title}>{item.projectId} • {item.task} • {item.work}</Text>
        <Text style={s.sub}>
          {item.staff || '—'} • {item.start || '—'} → {item.end || '—'} • {item.reportStatus || '—'}
        </Text>
      </View>
      <View style={{flexDirection:'row', gap:8}}>
        <TouchableOpacity style={s.ghostBtn} onPress={()=>openFiles(item.id)}>
          <Text style={s.ghostTxt}>Xem file</Text>
        </TouchableOpacity>
        {kind === 'pending' ? (
          <>
            <TouchableOpacity style={s.primaryBtn} onPress={()=>doApprove(item)}>
              <Text style={s.primaryTxt}>Duyệt</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.ghostBtn} onPress={()=>doReject(item)}>
              <Text style={s.ghostTxt}>Từ chối</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={s.ghostBtn} onPress={()=>doReopen(item)}>
            <Text style={s.ghostTxt}>Mở lại</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  if (loading) return <ActivityIndicator style={{marginTop:16}} />;

  return (
    <View style={s.root}>
      <Text style={s.h1}>Report chờ duyệt</Text>
      <FlatList
        data={pending}
        keyExtractor={(it) => String(it.id)}
        renderItem={({item}) => <Item item={item} kind="pending" />}
        ListEmptyComponent={<Text style={s.muted}>— Không có report chờ duyệt —</Text>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
        contentContainerStyle={s.card}
      />

      <Text style={[s.h1, {marginTop:20}]}>Report đã duyệt</Text>
      <FlatList
        data={approved}
        keyExtractor={(it) => String(it.id)}
        renderItem={({item}) => <Item item={item} kind="approved" />}
        ListEmptyComponent={<Text style={s.muted}>— Chưa có report đã duyệt —</Text>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
        contentContainerStyle={s.card}
      />

      {/* Modal xem file */}
      <Modal visible={viewModal} transparent animationType="slide" onRequestClose={()=>setViewModal(false)}>
        <View style={s.modalWrap}>
          <View style={s.modalCard}>
            <Text style={s.h1}>File báo cáo</Text>
            <ScrollView style={{maxHeight:500}}>
              {currentFiles.map((f, idx)=>(
                <TouchableOpacity key={idx} style={s.fileRow} onPress={()=> Linking.openURL(f.proxyUrl)}>
                  {f.proxyUrl?.endsWith('.mp4') ? (
                    <View style={[s.thumb,{alignItems:'center',justifyContent:'center'}]}>
                      <Text style={{color:'#fff'}}>🎥 Video</Text>
                    </View>
                  ) : (
                    <Image source={{ uri: f.proxyUrl }} style={s.thumb} />
                  )}
                  <View style={{flex:1}}>
                    <Text style={s.fileName}>{f.name || f.key || `media_${idx+1}`}</Text>
                    <Text style={s.fileUrl} numberOfLines={1}>{f.proxyUrl}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={[s.ghostBtn,{alignSelf:'center', marginTop:10}]} onPress={()=>setViewModal(false)}>
              <Text style={s.ghostTxt}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root:{ flex:1, backgroundColor:'#0b0b0b', padding:16 },
  h1:{ color:'#fffb00', fontSize:18, fontWeight:'900', textAlign:"center", marginBottom:10 },
  card:{ backgroundColor:'#151515', borderRadius:14, borderWidth:1, borderColor:'#262626', padding:8 },
  row:{ flexDirection:'row', alignItems:'center', gap:10, paddingVertical:10, borderBottomWidth:1, borderBottomColor:'#242424' },
  title:{ color:'#fff', fontWeight:'800' },
  sub:{ color:'#a4a4a4', fontSize:12 },
  primaryBtn:{ backgroundColor:'#22c55e', paddingVertical:8, paddingHorizontal:10, borderRadius:8 },
  primaryTxt:{ color:'#000', fontWeight:'900' },
  ghostBtn:{ borderColor:'#3a3a3a', borderWidth:1, paddingVertical:8, paddingHorizontal:10, borderRadius:8 },
  ghostTxt:{ color:'#fff', fontWeight:'800' },
  muted:{ color:'#9a9a9a', fontStyle:'italic', textAlign:'center', paddingVertical:12 },

  modalWrap:{ flex:1, backgroundColor:'rgba(0,0,0,0.6)', justifyContent:'center', padding:16 },
  modalCard:{ backgroundColor:'#111', borderRadius:14, padding:14, borderWidth:1, borderColor:'#333' },
  fileRow:{ flexDirection:'row', gap:10, alignItems:'center', marginBottom:10 },
  thumb:{ width:56, height:56, borderRadius:8, backgroundColor:'#222' },
  fileName:{ color:'#fff', fontWeight:'800' },
  fileUrl:{ color:'#a4a4a4', fontSize:12 },
});
