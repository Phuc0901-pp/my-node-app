// src/User/Screen/Task/TaskDetailScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert, ScrollView, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Slider from '@react-native-community/slider';
import dayjs from 'dayjs';

import { getCredentials } from '../../../utils/secureStore';
import { getStaffRowByAccount, checkinTask, submitReport, checkoutTask } from '../../../services/Services';
import { ensureMediaPermissions } from '../../../utils/ensurePermissions';
import { addAsset, loadDraft, saveDraft, clearDraft, makeProjectDraftKey } from '../../../utils/taskDraft';
import { slug, dateLabel, uploadBatch } from '../../../services/uploader';
import { dailyKey } from '../../../utils/quarters';

export default function TaskDetailScreen({ route, navigation }) {
  const task = route.params?.task || {};
  const [activeTab, setActiveTab] = useState(route.params?.tab || 'checkin'); // 'checkin' | 'work' | 'report' | 'checkout'

  // === Draft THEO NGÀY (check-in mỗi ngày) ===
  const projectId = String(task.projectId || '');
  const todayKey = dailyKey(new Date()); // YYYY_MM_DD
  const draftKey = makeProjectDraftKey(`${projectId}__d${todayKey}`);

  const [account, setAccount] = useState('');
  const [staff, setStaff] = useState({});
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState({ add:false, checkin:false, report:false, checkout:false });

  const projectSlug = slug(projectId || 'Project');
  const dLabel      = dateLabel(new Date());

  const refreshDraft = useCallback(async () => {
    const d = await loadDraft(draftKey);
    setDraft(d || {});
  }, [draftKey]);

  useEffect(()=>{ (async ()=>{
    await ensureMediaPermissions().catch(()=>{});
    const creds = await getCredentials().catch(()=>({}));
    setAccount(creds?.account || '');
    const row = creds?.account ? await getStaffRowByAccount(creds.account) : {};
    setStaff(row || {});
    await refreshDraft();
  })(); }, [refreshDraft]);

  // yêu cầu tối thiểu để check-in
  const checkinMissing = useMemo(() => {
    const miss = [];
    if (!(draft.participants?.length > 0)) miss.push('Lực lượng tham gia');
    if (!(draft.cccdFront?.length > 0))   miss.push('CCCD mặt trước');
    if (!(draft.cccdBack?.length > 0))    miss.push('CCCD mặt sau');
    if (!(draft.safetyFront?.length > 0)) miss.push('Thẻ ATLĐ mặt trước');
    if (!(draft.safetyBack?.length > 0))  miss.push('Thẻ ATLĐ mặt sau');
    return miss;
  }, [draft]);
  const canCheckin = checkinMissing.length === 0;

  // ===== pick (nén + thumb trong taskDraft) =====
  async function pickAsset(section, capture=false) {
    try {
      setBusy(b=>({...b, add:true}));
      const result = capture
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaType.All, quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaType.All, quality: 0.7 });

      if (result.canceled) return;
      const asset = result?.assets?.[0];
      if (!asset?.uri) return;

      await addAsset(draftKey, section, {
        uri: asset.uri,
        fileName: asset.fileName || (asset.type === 'video' ? 'clip.mp4' : 'photo.jpg'),
        type: asset.type === 'video' ? 'video' : 'image',
      });
      await refreshDraft();
    } catch (e) {
      Alert.alert('Lỗi chọn/chụp', e?.message || 'Không thể lấy media');
    } finally {
      setBusy(b=>({...b, add:false}));
    }
  }

  // ===== CHECK-IN (mỗi ngày) =====
  async function doCheckin() {
    try {
      if (!canCheckin) return Alert.alert('Thiếu dữ liệu', 'Cần: ' + checkinMissing.join(', '));
      setBusy(b=>({...b, checkin:true}));
      const meta = {
        idCode: staff['ID CODE'] || '',
        projectId,
        processName: task.task,
        workName: task.work,
        team: staff.TEAM || '',
        date: todayKey,
      };
      const prefix = `${projectSlug}/Chấm công/${dLabel}/Checkin`;
      const upGroups = [
        ...(draft.participants || []),
        ...(draft.cccdFront || []),
        ...(draft.cccdBack || []),
        ...(draft.safetyFront || []),
        ...(draft.safetyBack || []),
        ...(draft.tools || []),
        ...(draft.forms || []),
      ];

      const uploaded = await uploadBatch({
        files: upGroups.map(x => ({ uri: x.localUri || x.proxyUrl, name: x.name })),
        prefix, meta,
      });

      await checkinTask(task.id, { account, prefix, uploaded, date: todayKey });
      Alert.alert('Đã check-in', 'Bạn có thể tiếp tục vào mục Công việc.');
      setActiveTab('work');
    } catch (e) {
      Alert.alert('Check-in lỗi', e?.message || 'Không thể check-in');
    } finally {
      setBusy(b=>({...b, checkin:false}));
    }
  }

  // ===== REPORT =====
  async function doSubmitReport() {
    try {
      setBusy(b=>({...b, report:true}));
      const meta = {
        idCode: staff['ID CODE'] || '',
        projectId,
        processName: task.task,
        workName: task.work,
        team: staff.TEAM || '',
        date: todayKey,
        deviceQty: Number(draft.deviceQty || 0),
      };
      const basePrefix = `${projectSlug}/Report/${dLabel}`;
      const upBefore = await uploadBatch({ files: (draft.workBefore||[]).map(x=>({uri:x.localUri||x.proxyUrl,name:x.name})), prefix: `${basePrefix}/Truoc_khi_lam`,  meta });
      const upDuring = await uploadBatch({ files: (draft.workDuring||[]).map(x=>({uri:x.localUri||x.proxyUrl,name:x.name})), prefix: `${basePrefix}/Trong_khi_lam`,  meta });
      const upAfter  = await uploadBatch({ files: (draft.workAfter ||[]).map(x=>({uri:x.localUri||x.proxyUrl,name:x.name})), prefix: `${basePrefix}/Sau_khi_lam`,    meta });

      await submitReport(task.id, { account, work: { before: upBefore, during: upDuring, after: upAfter }, deviceQty: meta.deviceQty, date: todayKey });
      Alert.alert('Đã gửi', 'Report đã gửi, chờ duyệt.');
      setActiveTab('checkout');
    } catch (e) {
      Alert.alert('Lỗi gửi report', e?.message || 'Thử lại sau');
    } finally {
      setBusy(b=>({...b, report:false}));
    }
  }

  // ===== CHECKOUT =====
  const reportApproved = String(task?.reportStatus||'').toUpperCase() === 'APPROVED';
  async function doCheckout() {
    try {
      if (!reportApproved) return Alert.alert('Chưa thể checkout', 'Report chưa được APPROVED.');
      setBusy(b=>({...b, checkout:true}));
      if (draft.checkout?.length) {
        const meta = {
          idCode: staff['ID CODE'] || '',
          projectId,
          processName: task.task, workName: task.work, team: staff.TEAM || '',
          date: todayKey,
        };
        const prefix = `${projectSlug}/Chấm công/${dLabel}/Checkout`;
        await uploadBatch({ files: draft.checkout.map(x=>({uri:x.localUri||x.proxyUrl,name:x.name})), prefix, meta });
      }
      await checkoutTask(task.id, { at: new Date().toISOString(), date: todayKey });
      await clearDraft(draftKey);
      Alert.alert('Thành công', 'Đã checkout!');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Checkout lỗi', e?.message || 'Thử lại sau');
    } finally {
      setBusy(b=>({...b, checkout:false}));
    }
  }

  // ===== UI helpers =====
  const Sec = ({ title, children }) => (<View style={{ marginTop: 16 }}><Text style={st.h2}>{title}</Text>{children}</View>);
  const Row = ({ children }) => <View style={{ flexDirection:'row', gap:10, flexWrap:'wrap' }}>{children}</View>;
  const Btn = ({ title, onPress, primary, disabled }) => (
    <TouchableOpacity disabled={disabled} onPress={onPress} style={[st.btn, primary && st.btnPrimary, disabled && {opacity:0.5}]}>
      <Text style={[st.btnTxt, primary && st.btnTxtPrimary]}>{title}</Text>
    </TouchableOpacity>
  );
  const Thumbs = ({ list=[] }) => (
    <View style={{ flexDirection:'row', flexWrap:'wrap', gap:8, marginTop:8 }}>
      {list.map((it, idx) => (
        <Image key={idx} source={{ uri: it.thumbUri || it.localUri || it.proxyUrl }} style={st.thumb} resizeMode="cover" />
      ))}
    </View>
  );

  // lưu slider số lượng
  const setQty = async (v) => {
    const data = { ...(draft||{}), deviceQty: Math.round(v) };
    setDraft(data);
    await saveDraft(draftKey, data);
  };

  return (
    <ScrollView style={st.root} contentContainerStyle={{ padding:16, paddingBottom:24 }}>
      <Text style={st.h1}>{projectId} • {task?.task || ''}</Text>
      {!!task?.work && <Text style={st.sub}>{task.work}</Text>}
      <Text style={st.subSmall}>Check-in cho ngày: {dayjs().format('DD/MM/YYYY')}</Text>

      {/* Tabs */}
      <View style={st.tabs}>
        <TouchableOpacity onPress={()=>setActiveTab('checkin')}  style={[st.tab, activeTab==='checkin'  && st.tabOn]}><Text style={[st.tabTxt, activeTab==='checkin'  && st.tabTxtOn]}>Check-in</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setActiveTab('work')}     style={[st.tab, activeTab==='work'     && st.tabOn]}><Text style={[st.tabTxt, activeTab==='work'     && st.tabTxtOn]}>Công việc</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setActiveTab('report')}   style={[st.tab, activeTab==='report'   && st.tabOn]}><Text style={[st.tabTxt, activeTab==='report'   && st.tabTxtOn]}>Report</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setActiveTab('checkout')} style={[st.tab, activeTab==='checkout' && st.tabOn]}><Text style={[st.tabTxt, activeTab==='checkout' && st.tabTxtOn]}>Checkout</Text></TouchableOpacity>
      </View>

      {/* ===== CHECK-IN (ngày) ===== */}
      {activeTab === 'checkin' && (
        <Sec title="Check-in (theo ngày)">
          <Text style={st.label}>Lực lượng tham gia (ảnh/video)</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('participants', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('participants', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.participants} />

          <Text style={st.label}>CCCD</Text>
          <Row>
            <Btn title="Mặt trước (chụp)" onPress={()=>pickAsset('cccdFront', true)} disabled={busy.add}/>
            <Btn title="Mặt trước (chọn)" onPress={()=>pickAsset('cccdFront', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.cccdFront} />
          <Row style={{marginTop:8}}>
            <Btn title="Mặt sau (chụp)" onPress={()=>pickAsset('cccdBack', true)} disabled={busy.add}/>
            <Btn title="Mặt sau (chọn)" onPress={()=>pickAsset('cccdBack', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.cccdBack} />

          <Text style={st.label}>Thẻ ATLĐ</Text>
          <Row>
            <Btn title="Mặt trước (chụp)" onPress={()=>pickAsset('safetyFront', true)} disabled={busy.add}/>
            <Btn title="Mặt trước (chọn)" onPress={()=>pickAsset('safetyFront', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.safetyFront} />
          <Row style={{marginTop:8}}>
            <Btn title="Mặt sau (chụp)" onPress={()=>pickAsset('safetyBack', true)} disabled={busy.add}/>
            <Btn title="Mặt sau (chọn)" onPress={()=>pickAsset('safetyBack', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.safetyBack} />

          <Text style={st.label}>Dụng cụ lao động (tùy chọn)</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('tools', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('tools', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.tools} />

          <Text style={st.label}>Biểu mẫu (tùy chọn)</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('forms', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('forms', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.forms} />

          <View style={{ marginTop: 12, opacity: canCheckin ? 1 : 0.5 }}>
            <Btn primary title={busy.checkin ? 'Đang check-in…' : 'Xác nhận Check-in'} onPress={doCheckin} disabled={!canCheckin || busy.checkin}/>
            {!canCheckin && <Text style={st.warn}>Thiếu: {checkinMissing.join(', ')}</Text>}
          </View>
        </Sec>
      )}

      {/* ===== CÔNG VIỆC + SL THIẾT BỊ ===== */}
      {activeTab === 'work' && (
        <Sec title="Minh chứng công việc">
          <Text style={st.label}>Số lượng thiết bị</Text>
          <View style={st.sliderRow}>
            <Slider
              minimumValue={0}
              maximumValue={100}
              step={1}
              value={Number(draft.deviceQty || 0)}
              onValueChange={setQty}
              minimumTrackTintColor="#fffb00"
              thumbTintColor="#fffb00"
              style={{flex:1}}
            />
            <Text style={st.qtyLabel}>{Number(draft.deviceQty||0)}</Text>
          </View>

          <Text style={st.label}>Trước khi làm</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('workBefore', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('workBefore', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.workBefore} />

          <Text style={st.label}>Trong khi làm</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('workDuring', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('workDuring', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.workDuring} />

          <Text style={st.label}>Sau khi làm</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('workAfter', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('workAfter', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.workAfter} />
        </Sec>
      )}

      {/* ===== REPORT ===== */}
      {activeTab === 'report' && (
        <Sec title="Gửi Report">
          <Btn primary title={busy.report ? 'Đang gửi…' : 'Gửi Report'} onPress={doSubmitReport} disabled={busy.report}/>
        </Sec>
      )}

      {/* ===== CHECKOUT ===== */}
      {activeTab === 'checkout' && (
        <Sec title="Checkout">
          {!reportApproved && <Text style={[st.warn,{marginBottom:4}]}>Report chưa được APPROVED • Chưa thể checkout.</Text>}
          <Text style={st.label}>Ảnh checkout (tùy chọn)</Text>
          <Row>
            <Btn title="+ Chụp" onPress={()=>pickAsset('checkout', true)} disabled={busy.add}/>
            <Btn title="+ Thư viện" onPress={()=>pickAsset('checkout', false)} disabled={busy.add}/>
          </Row>
          <Thumbs list={draft.checkout} />
          <View style={{ marginTop: 10, opacity: reportApproved ? 1 : 0.5 }}>
            <Btn title={busy.checkout ? 'Đang checkout…' : 'Checkout'} onPress={doCheckout} primary={reportApproved} disabled={!reportApproved || busy.checkout}/>
          </View>
        </Sec>
      )}

      {(busy.add || busy.checkin || busy.report || busy.checkout) && (
        <View style={st.loadingOverlay}>
          <ActivityIndicator size="large" color="#fffb00" />
        </View>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  root:{flex:1, backgroundColor:'#0b0b0b'},
  h1:{color:'#fff', fontSize:18, fontWeight:'900'},
  sub:{color:'#cfcfcf', marginTop:4, marginBottom:8},
  subSmall:{color:'#9aa', marginBottom:8},
  h2:{color:'#fff', fontWeight:'900', marginBottom:8},
  label:{color:'#e5e5e5', marginTop:8, marginBottom:6},
  warn:{color:'#ffb020', marginTop:6},
  tabs:{flexDirection:'row', gap:8, marginTop:12, marginBottom:4},
  tab:{paddingVertical:8, paddingHorizontal:14, borderRadius:999, borderWidth:1, borderColor:'#2a2a2a'},
  tabOn:{backgroundColor:'#fffb00', borderColor:'#fffb00'},
  tabTxt:{color:'#e5e5e5', fontWeight:'800'},
  tabTxtOn:{color:'#000', fontWeight:'900'},
  btn:{borderWidth:1, borderColor:'#333', borderRadius:10, paddingVertical:10, paddingHorizontal:12, alignSelf:'flex-start', marginRight:8, marginTop:6},
  btnPrimary:{ backgroundColor:'#fffb00', borderColor:'#fffb00' },
  btnTxt:{color:'#fff', fontWeight:'800'},
  btnTxtPrimary:{color:'#000'},
  thumb:{width:84, height:84, borderRadius:8, backgroundColor:'#222'},
  sliderRow:{flexDirection:'row', alignItems:'center', gap:10, marginBottom:8},
  qtyLabel:{color:'#fffb00', fontWeight:'900', minWidth:36, textAlign:'right'},
  loadingOverlay:{ position:'absolute', left:0, right:0, bottom:0, top:0, alignItems:'center', justifyContent:'center', backgroundColor:'rgba(0,0,0,0.15)'},
});
