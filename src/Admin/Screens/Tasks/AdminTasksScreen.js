import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  TextInput, FlatList, Modal, Alert
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import * as FileSystem from 'expo-file-system';

import {
  listProjects, listProcesses, listWorkItems, listProjectMembers, createAssignments
} from '../../../services/Services';
import { getCredentials } from '../../../utils/secureStore';
import { uploadWithObjectName, slug } from '../../../services/uploader';
import { goBackSafe } from '../../../navigation/navHelpers';
import CalendarPopup from '../../../components/WorkDatePickerVN';
/* ===== Helpers ===== */
function parseDMY(s) {
  if (!s) return '';
  const m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const [_, d, mo, y] = m;
  return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')} 00:00:00`;
}
function dmyRangeLabel(a,b){ return `${a} - ${b}`; }

function resolveProcessIds(processes){
  const out = { preventive:{id:'',name:''}, corrective:{id:'',name:''}, other:{id:'',name:'Công việc khác'} };
  processes.forEach(p => {
    const n = String(p.name||p.PROCESS||'').toLowerCase();
    if (n.includes('phòng ngừa'))  out.preventive = { id:String(p.id), name:p.name||p.PROCESS };
    else if (n.includes('khắc phục')) out.corrective = { id:String(p.id), name:p.name||p.PROCESS };
    else if (n.includes('khác')) out.other = { id:String(p.id), name:p.name||p.PROCESS };
  });
  if (!out.preventive.id) out.preventive = { id:'80001', name:'Bảo dưỡng phòng ngừa' };
  if (!out.corrective.id) out.corrective = { id:'80002', name:'Bảo dưỡng khắc phục' };
  if (!out.other.id)      out.other      = { id:'80003', name:'Công việc khác' };
  return out;
}
function Checkbox({ value, onChange }) {
  return (
    <TouchableOpacity onPress={()=>onChange && onChange(!value)} style={s.ckWrap}>
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={22} color="#fffb00" />
    </TouchableOpacity>
  );
}
/* Quarters */
function quarterRangeDMY(year, q){
  const startMonth = (q-1)*3 + 1; // 1,4,7,10
  const endMonth   = startMonth + 2;
  const pad = n => String(n).padStart(2,'0');
  const lastDay = (y,m) => new Date(y, m, 0).getDate(); // m = 1..12
  const s = `01/${pad(startMonth)}/${year}`;
  const e = `${pad(lastDay(year, endMonth))}/${pad(endMonth)}/${year}`;
  return { startDMY:s, endDMY:e };
}
function quarterLabel(q){ return `Q${q}`; }

function DateField({ label, value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Text style={s.label}>{label}</Text>
      <TouchableOpacity
        style={[s.input, { justifyContent: 'center' }]}
        onPress={() => setOpen(true)}
      >
        <Text style={{ color: value ? '#fff' : '#8e8e8e' }}>
          {value || 'dd/mm/yyyy'}
        </Text>
      </TouchableOpacity>

      <CalendarPopup
        visible={open}
        value={value}
        onPick={(d) => { onChange(d); setOpen(false); }}
        onClear={() => { onChange(''); setOpen(false); }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export default function AdminTasksScreen({ navigation }) {
  /* ===== META ===== */
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [works, setWorks] = useState([]);
  const [members, setMembers] = useState([]);

  /* ===== STATE ===== */
  const [projPickerOpen, setProjPickerOpen] = useState(true);
  const [searchProject, setSearchProject] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');

  // quý/năm (chọn bằng nút)
  const now = new Date();
  const curYear = now.getFullYear();
  const [yearSel, setYearSel] = useState(curYear);
  const [qSel, setQSel] = useState(null); // 1..4

  const [startDMY, setStartDMY] = useState('');
  const [endDMY, setEndDMY]     = useState('');

  const [assignees, setAssignees] = useState([]); // accounts

  // PM selections
  const [pmMap, setPmMap] = useState({});

  // Corrective
  const [enableCorrective, setEnableCorrective] = useState(false);
  const [corrContent, setCorrContent] = useState('');
  const [corrNeedBefore, setCorrNeedBefore] = useState(true);
  const [corrNeedDuring, setCorrNeedDuring] = useState(true);
  const [corrNeedAfter, setCorrNeedAfter] = useState(true);
  const [corrNote, setCorrNote] = useState('');
  const [corrData, setCorrData] = useState('');

  // Other
  const [enableOther, setEnableOther] = useState(false);
  const [otherContent, setOtherContent] = useState('');
  const [otherNeedBefore, setOtherNeedBefore] = useState(true);
  const [otherNeedDuring, setOtherNeedDuring] = useState(true);
  const [otherNeedAfter, setOtherNeedAfter] = useState(true);
  const [otherNote, setOtherNote] = useState('');
  const [otherData, setOtherData] = useState('');

  // modal pick work
  const [pickModal, setPickModal] = useState(false);
  const [workSearch, setWorkSearch] = useState('');

  /* ===== Load meta ===== */
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [projs, procs, wrs] = await Promise.all([
          listProjects(), listProcesses(), listWorkItems()
        ]);
        setProjects(projs || []);
        setProcesses(procs || []);
        setWorks(wrs || []);
      } catch (e) {
        Alert.alert('Lỗi', e?.message || 'Không tải được dữ liệu.');
      } finally { setLoading(false); }
    })();
  }, []);

  // chọn project -> gợi ý nhân sự
  useEffect(() => {
    (async () => {
      if (!projectId) { setMembers([]); setAssignees([]); return; }
      try {
        const m = await listProjectMembers(projectId);
        setMembers(m || []);
        setAssignees([]);
        const p = (projects||[]).find(x => String(x.id) === String(projectId));
        setProjectName(p?.name || projectId);
      } catch (e) {
        Alert.alert('Lỗi', e?.message || 'Không tải được danh sách nhân sự.');
      }
    })();
  }, [projectId, projects]);

  /* ===== Filters ===== */
  const filteredProjects = useMemo(() => {
    const q = searchProject.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(p =>
      String(p.id).toLowerCase().includes(q) || String(p.name||'').toLowerCase().includes(q)
    );
  }, [projects, searchProject]);

  const filteredWorks = useMemo(() => {
    const q = workSearch.trim().toLowerCase();
    if (!q) return works;
    return works.filter(w =>
      String(w.id).toLowerCase().includes(q) || String(w.name||'').toLowerCase().includes(q)
    );
  }, [works, workSearch]);

  // sắp xếp nhân sự theo ID CODE → STAFF
  const sortedMembers = useMemo(() => {
    const arr = (members || []).slice();
    arr.sort((a,b) => {
      const ac = String(a['ID CODE'] || a.IDCODE || a.idCode || '').toLowerCase();
      const bc = String(b['ID CODE'] || b.IDCODE || b.idCode || '').toLowerCase();
      if (ac !== bc) return ac < bc ? -1 : 1;
      const an = String(a.staff || '').toLowerCase();
      const bn = String(b.staff || '').toLowerCase();
      return an < bn ? -1 : (an > bn ? 1 : 0);
    });
    return arr;
  }, [members]);

  /* ===== Helpers ===== */
  const toggleAssignee = (acc) =>
    setAssignees(prev => prev.includes(acc) ? prev.filter(x => x!==acc) : [...prev, acc]);

  const pmToggle = (w) => {
    setPmMap(prev => {
      const cur = prev[w.id] || { picked:false, note:'', qty:1, name:w.name };
      return { ...prev, [w.id]: { ...cur, picked: !cur.picked, name:w.name } };
    });
  };
  const pmChange = (id, patch) => {
    setPmMap(prev => ({ ...prev, [id]: { ...(prev[id]||{}), ...patch } }));
  };

  const procIds = useMemo(()=> resolveProcessIds(processes), [processes]);

  // chọn quý => set range
  function onPickQuarter(q){
    setQSel(q);
    const { startDMY:s, endDMY:e } = quarterRangeDMY(yearSel, q);
    setStartDMY(s); setEndDMY(e);
  }

  // reset sau khi gửi
  function resetForm() {
    setQSel(null);
    setStartDMY(''); setEndDMY('');
    setAssignees([]);
    setPmMap({});
    setEnableCorrective(false);
    setCorrContent(''); setCorrNote(''); setCorrData('');
    setCorrNeedBefore(true); setCorrNeedDuring(true); setCorrNeedAfter(true);
    setEnableOther(false);
    setOtherContent(''); setOtherNote(''); setOtherData('');
  }

  /* ===== Submit ===== */
  async function submitAssignments() {
    if (!projectId) return Alert.alert('Thiếu dự án', 'Chọn dự án.');
    if (!startDMY || !endDMY || !qSel) return Alert.alert('Thiếu thời hạn', 'Chọn Năm và Quý.');
    if (!assignees.length) return Alert.alert('Thiếu nhân sự', 'Chọn ít nhất 1 người.');
    const startIso = parseDMY(startDMY);
    const endIso   = parseDMY(endDMY);

    const todo = [];
    const pmSelected = Object.entries(pmMap)
      .filter(([_,v]) => !!v.picked && (v.name||'').trim())
      .map(([id,v]) => ({
        id,
        name: v.name,
        customNote: [v.note || '', (v.qty>1 ? `SL TB: ${v.qty}` : '')].filter(Boolean).join(' • ')
      }));
    if (pmSelected.length) {
      todo.push({ processId: procIds.preventive.id, processName: procIds.preventive.name, tasks: pmSelected });
    }
    if (enableCorrective && (corrContent||'').trim()) {
      const hints = [];
      if (corrNeedBefore) hints.push('YC ảnh: Trước');
      if (corrNeedDuring) hints.push('YC ảnh: Trong');
      if (corrNeedAfter)  hints.push('YC ảnh: Sau');
      if (corrNote)       hints.push(`Ghi chú: ${corrNote}`);
      if (corrData)       hints.push(`Dữ liệu: ${corrData}`);
      todo.push({
        processId: procIds.corrective.id,
        processName: procIds.corrective.name,
        tasks: [{ id:'', name: corrContent.trim(), customNote: hints.join(' • ') }]
      });
    }
    if (enableOther && (otherContent||'').trim()) {
      const hints = [];
      if (otherNeedBefore) hints.push('YC ảnh: Trước');
      if (otherNeedDuring) hints.push('YC ảnh: Trong');
      if (otherNeedAfter)  hints.push('YC ảnh: Sau');
      if (otherNote)       hints.push(`Ghi chú: ${otherNote}`);
      if (otherData)       hints.push(`Dữ liệu: ${otherData}`);
      todo.push({
        processId: procIds.other.id,
        processName: procIds.other.name,
        tasks: [{ id:'', name: otherContent.trim(), customNote: hints.join(' • ') }]
      });
    }
    if (!todo.length) return Alert.alert('Chưa có hạng mục', 'Chọn ít nhất 1 công việc.');

    try {
      setLoading(true);
      let total = 0;
      for (const blk of todo) {
        const payload = { projectId, processId: blk.processId, processName: blk.processName, startIso, endIso, tasks: blk.tasks, assignees };
        const inserted = await createAssignments(payload);
        total += inserted;
      }

      // build doc
      const range = dmyRangeLabel(startDMY, endDMY);
      const ts = new Date();
      const stamp = `${ts.getFullYear()}${String(ts.getMonth()+1).padStart(2,'0')}${String(ts.getDate()).padStart(2,'0')}_${String(ts.getHours()).padStart(2,'0')}${String(ts.getMinutes()).padStart(2,'0')}${String(ts.getSeconds()).padStart(2,'0')}`;

      const doc =
`RAITEK • LỆNH PHÂN CÔNG

Dự án      : ${projectName} (${projectId})
Thời hạn   : ${range} • ${quarterLabel(qSel)}-${yearSel}
Nhân sự    : ${assignees.join(', ')}

--- HẠNG MỤC ---
${pmSelected.length ? `• ${procIds.preventive.name}\n` + pmSelected.map((t,i)=>`  ${i+1}. ${t.name}${t.customNote ? ' — ' + t.customNote : ''}`).join('\n')+'\n' : ''}${(enableCorrective && corrContent)?`• ${procIds.corrective.name}\n  1. ${corrContent}${corrNote? ' — '+corrNote:''}\n`:''}${(enableOther && otherContent)?`• ${procIds.other.name}\n  1. ${otherContent}${otherNote? ' — '+otherNote:''}\n`:''}

Tổng dòng phân công ghi vào DATA: ${total}
Ngày tạo   : ${new Date().toLocaleString()}`;

      // write local
      const localPath = `${FileSystem.documentDirectory}phan_cong_${stamp}.txt`;
      await FileSystem.writeAsStringAsync(localPath, doc, { encoding: FileSystem.EncodingType.UTF8 });

      // Tạo tên folder không có dấu '/' cho khoảng ngày
      const rangeFolder = `${startDMY.replaceAll('/','-')}-to-${endDMY.replaceAll('/','-')}`;

      // upload 1: dev/<Qx>/BPC/<Du an>/<rangeFolder>/...
      const qFolder = quarterLabel(qSel);
      const objectName1 = `dev/${qFolder}/BPC/${slug(projectName)}/${rangeFolder}/phan_cong_${stamp}.txt`;
      await uploadWithObjectName({
        fileUri: localPath,
        filename: `phan_cong_${stamp}.txt`,
        objectName: objectName1,
        contentType: 'text/plain',
      });

      // upload 2: history/bang_phan_cong/<USER>/<rangeFolder>/...
      const creds = await getCredentials().catch(()=>({}));
      const user = (creds?.account || 'unknown').trim();
      const objectName2 = `history/bang_phan_cong/${slug(user)}/${rangeFolder}/phan_cong_${stamp}.txt`;
      await uploadWithObjectName({
        fileUri: localPath,
        filename: `phan_cong_${stamp}.txt`,
        objectName: objectName2,
        contentType: 'text/plain',
      });


      Alert.alert('Thành công', `Đã tạo ${total} dòng phân công và lưu lệnh phân công.`);
      resetForm(); // <— reset ngay sau khi gửi
      goBackSafe(navigation, { name: 'AdminTasks' });
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không tạo được phân công.');
    } finally { setLoading(false); }
  }

  /* ============== UI ============== */
  const ListHeader = (
    <View style={{ paddingHorizontal: 14, paddingTop: 14 }}>
      <Text style={s.h1}>Phân công theo dự án</Text>
      {loading && <ActivityIndicator color="#fffb00" />}

      <View style={s.card}>
        <View style={[s.row, {justifyContent:'space-between', alignItems:'center'}]}>
          <Text style={s.secTitle}>1) Chọn dự án</Text>
          {!!projectId && (
            <TouchableOpacity style={s.btnOutline} onPress={()=>setProjPickerOpen(p=>!p)}>
              <Text style={s.btnOutlineTxt}>{projPickerOpen ? 'Thu gọn' : 'Đổi dự án'}</Text>
            </TouchableOpacity>
          )}
        </View>

        {!projPickerOpen && !!projectId ? (
          <View style={s.selectedProj}>
            <Ionicons name="briefcase-outline" size={18} color="#fffb00" />
            <Text style={s.selTxt}>{projectId} • {projectName}</Text>
          </View>
        ) : (
          <>
            <TextInput
              style={[s.input,{marginTop:6}]}
              placeholder="Tìm dự án (ID hoặc tên)…"
              placeholderTextColor="#8e8e8e"
              value={searchProject}
              onChangeText={setSearchProject}
            />
            <Text style={[s.secTitle,{marginBottom:6, marginTop:10}]}>Danh sách dự án</Text>
          </>
        )}
      </View>
    </View>
  );

  const ListFooter = (
    <View style={{ paddingHorizontal:14, paddingBottom: 18 }}>
      {/* Time range: chọn năm + quý */}
      <View style={s.card}>
        <Text style={s.secTitle}>2) Thời hạn dự án</Text>

        <Text style={s.label}>Năm</Text>
        <View style={[s.row, { gap: 8, flexWrap: 'wrap', marginTop: 6 }]}>
          {[curYear, curYear + 1].map(y => (
            <TouchableOpacity
              key={y}
              onPress={() => {
                setYearSel(y);
                if (qSel) {
                  const r = quarterRangeDMY(y, qSel);
                  setStartDMY(r.startDMY); setEndDMY(r.endDMY);
                }
              }}
              style={[s.chip, yearSel === y && s.chipOn]}
            >
              <Text style={[s.chipTxt, yearSel === y && s.chipTxtOn]}>{y}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[s.label, { marginTop: 10 }]}>Chọn Quý (3 tháng)</Text>
        <View style={[s.row, { gap: 8, flexWrap: 'wrap', marginTop: 6 }]}>
          {[1, 2, 3, 4].map(q => (
            <TouchableOpacity
              key={q}
              onPress={() => onPickQuarter(q)}
              style={[s.chip, qSel === q && s.chipOn]}
            >
              <Text style={[s.chipTxt, qSel === q && s.chipTxtOn]}>Q{q}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Hai ô chọn ngày — bấm để mở lịch */}
        <View style={[s.row, { gap: 10, marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <DateField label="Bắt đầu" value={startDMY} onChange={setStartDMY} />
          </View>
          <View style={{ flex: 1 }}>
            <DateField label="Kết thúc" value={endDMY} onChange={setEndDMY} />
          </View>
        </View>
      </View>


      {/* Members: bảng 2 cột ID CODE | STAFF */}
      <View style={s.card}>
        <Text style={s.secTitle}>3) Chọn nhân sự</Text>
        {!projectId ? (
          <Text style={s.muted}>Chọn dự án để gợi ý nhân sự.</Text>
        ) : (
          <View style={{marginTop:8}}>
            <View style={s.memberHeader}>
              <Text style={[s.memberHeadTxt,{flex:0.9}]}>ID CODE</Text>
              <Text style={[s.memberHeadTxt,{flex:2}]}>STAFF</Text>
              <Text style={[s.memberHeadTxt,{width:24, textAlign:'right'}]}>✓</Text>
            </View>
            <View style={{height:8}} />
            <FlatList
              data={sortedMembers}
              keyExtractor={(m,idx)=>String(m.account||m.staff||idx)}
              ItemSeparatorComponent={()=> <View style={{height:1, backgroundColor:'#242424'}}/>}
              renderItem={({item})=>{
                const acc  = item.account || '';
                const code = item['ID CODE'] || item.IDCODE || item.idCode || '';
                const name = item.staff || acc || '';
                const on = assignees.includes(acc);
                return (
                  <TouchableOpacity onPress={()=>toggleAssignee(acc)} style={[s.memberRow, on && {backgroundColor:'#1a1a1a'}]}>
                    <Text style={[s.memberCell, {flex:0.9}]} numberOfLines={1}>{code || '—'}</Text>
                    <Text style={[s.memberCell, {flex:2}]} numberOfLines={1}>{name}</Text>
                    <Ionicons name={on ? 'checkmark' : 'remove-outline'} size={16} color={on ? '#fffb00' : '#555'} />
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        )}
      </View>

      {/* Works */}
      <View style={s.card}>
        <Text style={s.secTitle}>4) Công việc</Text>

        {/* Preventive */}
        <View style={s.block}>
          <View style={s.blockHdr}>
            <Text style={s.blockTitle}>Bảo dưỡng phòng ngừa</Text>
            <TouchableOpacity style={s.btnSm} onPress={()=>setPickModal(true)}>
              <Text style={s.btnTxt}>+ Chọn từ danh sách</Text>
            </TouchableOpacity>
          </View>

          {Object.entries(pmMap).filter(([_,v])=>v.picked).length ? (
            Object.entries(pmMap).filter(([_,v])=>v.picked).map(([id,v],idx)=>(
              <View key={id} style={s.pmRow}>
                <Text style={s.pmName}>{idx+1}. {v.name}</Text>
                <View style={s.row}>
                  <View style={{flex:1}}>
                    <TextInput
                      style={s.noteInput}
                      placeholder="Ghi chú (tuỳ chọn)…"
                      placeholderTextColor="#8e8e8e"
                      value={v.note || ''}
                      onChangeText={(t)=>pmChange(id, { note:t })}
                      multiline
                    />
                  </View>
                  <View style={{width:10}}/>
                  <View style={{width:110}}>
                    <Text style={s.label}>Số lượng TB</Text>
                    <TextInput
                      style={s.input}
                      keyboardType="number-pad"
                      value={String(v.qty ?? 1)}
                      onChangeText={(t)=>pmChange(id, { qty: Math.max(1, parseInt(t||'1',10)||1) })}
                    />
                  </View>
                </View>
              </View>
            ))
          ) : <Text style={s.muted}>Chưa chọn công việc phòng ngừa.</Text>}
        </View>

        {/* Corrective */}
        <View style={s.block}>
          <View style={s.blockHdr}>
            <View style={s.row}>
              <Checkbox value={enableCorrective} onChange={setEnableCorrective} />
              <Text style={s.blockTitle}>Bảo dưỡng khắc phục</Text>
            </View>
          </View>
          {enableCorrective && (
            <View style={{marginTop:8}}>
              <Text style={s.label}>Nội dung công việc</Text>
              <TextInput style={s.input} placeholder="Mô tả ngắn…" placeholderTextColor="#8e8e8e" value={corrContent} onChangeText={setCorrContent}/>
              <View style={[s.row,{marginTop:8, flexWrap:'wrap'}]}>
                <View style={s.row}><Checkbox value={corrNeedBefore} onChange={setCorrNeedBefore}/><Text style={s.ckTxt}>Trước khi làm</Text></View>
                <View style={[s.row,{marginLeft:14}]}><Checkbox value={corrNeedDuring} onChange={setCorrNeedDuring}/><Text style={s.ckTxt}>Trong lúc làm</Text></View>
                <View style={[s.row,{marginLeft:14}]}><Checkbox value={corrNeedAfter} onChange={setCorrNeedAfter}/><Text style={s.ckTxt}>Sau khi làm</Text></View>
              </View>
              <Text style={s.label}>Ghi chú</Text>
              <TextInput style={s.noteInput} placeholder="…" placeholderTextColor="#8e8e8e" value={corrNote} onChangeText={setCorrNote} multiline/>
              <Text style={s.label}>Dữ liệu (nếu có)</Text>
              <TextInput style={s.noteInput} placeholder="Ví dụ: Thông số, số giờ, serial…" placeholderTextColor="#8e8e8e" value={corrData} onChangeText={setCorrData} multiline/>
            </View>
          )}
        </View>

        {/* Other */}
        <View style={s.block}>
          <View style={s.blockHdr}>
            <View style={s.row}>
              <Checkbox value={enableOther} onChange={setEnableOther} />
              <Text style={s.blockTitle}>Công việc khác</Text>
            </View>
          </View>
          {enableOther && (
            <View style={{marginTop:8}}>
              <Text style={s.label}>Nội dung công việc</Text>
              <TextInput style={s.input} placeholder="Mô tả ngắn…" placeholderTextColor="#8e8e8e" value={otherContent} onChangeText={setOtherContent}/>
              <View style={[s.row,{marginTop:8, flexWrap:'wrap'}]}>
                <View style={s.row}><Checkbox value={otherNeedBefore} onChange={setOtherNeedBefore}/><Text style={s.ckTxt}>Trước khi làm</Text></View>
                <View style={[s.row,{marginLeft:14}]}><Checkbox value={otherNeedDuring} onChange={setOtherNeedDuring}/><Text style={s.ckTxt}>Trong lúc làm</Text></View>
                <View style={[s.row,{marginLeft:14}]}><Checkbox value={otherNeedAfter} onChange={setOtherNeedAfter}/><Text style={s.ckTxt}>Sau khi làm</Text></View>
              </View>
              <Text style={s.label}>Ghi chú</Text>
              <TextInput style={s.noteInput} placeholder="…" placeholderTextColor="#8e8e8e" value={otherNote} onChangeText={setOtherNote} multiline/>
              <Text style={s.label}>Dữ liệu (nếu có)</Text>
              <TextInput style={s.noteInput} placeholder="Ví dụ: Thông số, số giờ, serial…" placeholderTextColor="#8e8e8e" value={otherData} onChangeText={setOtherData} multiline/>
            </View>
          )}
        </View>
      </View>

      {/* submit */}
      <View style={[s.row,{ marginTop:10 }]}>
        <TouchableOpacity style={s.submitBtn} onPress={submitAssignments}>
          <Text style={s.submitTxt}>Gửi phân công</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={s.root}>
      <FlatList
        data={projPickerOpen ? filteredProjects : []}
        keyExtractor={(it) => String(it.id)}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[s.rowSel, projectId===String(item.id) && s.rowSelActive]}
            onPress={() => {
              setProjectId(String(item.id));
              setProjectName(item.name);
              setProjPickerOpen(false);
            }}
          >
            <Text style={s.rowSelTitle}>{item.id}</Text>
            <Text style={s.rowSelSub}>{item.name}</Text>
            {projectId === String(item.id) && <Ionicons name="checkmark-circle" size={18} color="#fffb00" />}
          </TouchableOpacity>
        )}
        ItemSeparatorComponent={() => <View style={{height:1, backgroundColor:'#242424'}} />}
        ListHeaderComponent={ListHeader}
        ListFooterComponent={ListFooter}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 10 }}
        removeClippedSubviews
      />

      {/* Modal chọn Work PM */}
      <Modal visible={pickModal} animationType="slide" onRequestClose={()=>setPickModal(false)}>
        <View style={s.modalRoot}>
          <Text style={s.h1}>Chọn hạng mục PM</Text>
          <View style={s.row}>
            <TextInput
              style={[s.input,{flex:1}]}
              placeholder="Tìm theo ID hoặc tên…"
              placeholderTextColor="#8e8e8e"
              value={workSearch}
              onChangeText={setWorkSearch}
            />
            <TouchableOpacity onPress={()=>setPickModal(false)} style={[s.btnSm,{marginLeft:10}]}>
              <Text style={s.btnTxt}>Đóng</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={filteredWorks}
            keyExtractor={(it)=>String(it.id)}
            style={{flex:1, marginTop:10}}
            ItemSeparatorComponent={()=><View style={{height:1,backgroundColor:'#242424'}}/>}
            renderItem={({item})=>{
              const v = pmMap[item.id]?.picked || false;
              return (
                <TouchableOpacity style={s.rowSel} onPress={()=>pmToggle(item)}>
                  <Ionicons name={v ? 'checkbox' : 'square-outline'} size={20} color="#fffb00" />
                  <Text style={[s.rowSelTitle,{width:84}]}>{item.id}</Text>
                  <Text style={s.rowSelSub}>{item.name}</Text>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={<Text style={s.muted}>Không có Work.</Text>}
            keyboardShouldPersistTaps="handled"
          />
        </View>
      </Modal>
    </View>
  );
}

/* ================== STYLES ================== */
const s = StyleSheet.create({
  root:{ flex:1, backgroundColor:'#0b0b0b' },
  h1:{ color:'#fffb00', fontSize:18, fontWeight:'900', marginBottom:10, textAlign:'center' },

  card:{ backgroundColor:'#151515', borderRadius:14, borderWidth:1, borderColor:'#262626', padding:12, marginBottom:12 },
  secTitle:{ color:'#fff', fontWeight:'900', marginBottom:8 },
  label:{ color:'#9aa' },

  row:{ flexDirection:'row', alignItems:'center' },
  input:{ backgroundColor:'#1e1e1e', color:'#fff', borderWidth:1, borderColor:'#2a2a2a', borderRadius:10, paddingHorizontal:10, paddingVertical:10 },

  // nút đổi/thu gọn dự án
  btnOutline:{ paddingVertical:6, paddingHorizontal:10, borderRadius:8, borderWidth:1, borderColor:'#3a3a3a' },
  btnOutlineTxt:{ color:'#fffb00', fontWeight:'800' },
  selectedProj:{ flexDirection:'row', alignItems:'center', gap:8, backgroundColor:'#101010', borderWidth:1, borderColor:'#2a2a2a', borderRadius:10, paddingHorizontal:10, paddingVertical:8 },
  selTxt:{ color:'#e5e5e5', fontWeight:'800' },

  // project list rows
  rowSel:{ flexDirection:'row', alignItems:'center', gap:8, paddingVertical:10, paddingHorizontal:14 },
  rowSelActive:{ backgroundColor:'#1a1a1a' },
  rowSelTitle:{ color:'#fffb00', fontWeight:'900', width:78 },
  rowSelSub:{ color:'#e5e5e5', flex:1 },

  // chips
  chip:{ borderWidth:1, borderColor:'#3a3a3a', paddingHorizontal:10, paddingVertical:8, borderRadius:999 },
  chipOn:{ backgroundColor:'#fffb00' },
  chipTxt:{ color:'#fff', fontWeight:'700' },
  chipTxtOn:{ color:'#000', fontWeight:'900' },

  block:{ borderTopWidth:1, borderTopColor:'#242424', paddingTop:10, marginTop:10 },
  blockHdr:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' },
  blockTitle:{ color:'#fff', fontWeight:'900', fontSize:16 },

  btnSm:{ backgroundColor:'#0ea5e9', paddingVertical:8, paddingHorizontal:12, borderRadius:8 },
  btnTxt:{ color:'#fff', fontWeight:'800' },

  pmRow:{ marginTop:10 },
  pmName:{ color:'#fff', fontWeight:'800', marginBottom:6 },
  noteInput:{ marginTop:6, backgroundColor:'#1e1e1e', color:'#fff', borderWidth:1, borderColor:'#2a2a2a', borderRadius:10, padding:10, minHeight:44, textAlignVertical:'top' },

  submitBtn:{ flex:1, backgroundColor:'#fffb00ff', paddingVertical:12, borderRadius:12, alignItems:'center' },
  submitTxt:{ color:'#000', fontWeight:'900' },

  muted:{ color:'#8c8c8c', fontStyle:'italic' },

  modalRoot:{ flex:1, backgroundColor:'#0b0b0b', padding:14 },

  ckWrap:{ width:26, height:26, alignItems:'center', justifyContent:'center', marginRight:6 },
  ckTxt:{ color:'#e5e5e5' },

  // Members table
  memberHeader:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:8, paddingVertical:6, backgroundColor:'#101010', borderRadius:8, borderWidth:1, borderColor:'#242424' },
  memberHeadTxt:{ color:'#bdbdbd', fontWeight:'800', fontSize:12 },
  memberRow:{ flexDirection:'row', alignItems:'center', paddingVertical:10, paddingHorizontal:8 },
  memberCell:{ color:'#e5e5e5', fontWeight:'700' },
});
