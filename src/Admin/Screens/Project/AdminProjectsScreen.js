// src/Admin/Screens/Project/AdminProjectScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions,
  Alert, Modal, TextInput, Linking,
} from 'react-native';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import weekOfYear from 'dayjs/plugin/weekOfYear';
import weekday from 'dayjs/plugin/weekday';
import Svg, { Circle } from 'react-native-svg';
import Ionicons from 'react-native-vector-icons/Ionicons';

import { listAllTasks, listProjects, listProjectMembers } from '../../../services/Services';

dayjs.extend(isoWeek);
dayjs.extend(weekOfYear);
dayjs.extend(weekday);

const R = 64;
const STROKE = 16;
const CIRC = 2 * Math.PI * R;
const W = Dimensions.get('window').width;

const STATUS_COLOR = {
  PENDING: '#a1a1aa',
  ACCEPTED: '#facc15',
  IN_PROGRESS: '#60a5fa',
  DONE: '#22c55e',
};
const REPORT_COLOR = {
  PENDING_REVIEW: '#f59e0b',
  APPROVED: '#22c55e',
  REJECTED: '#ef4444',
};

// ---- Helpers ----
const getStart = (t) => t?.start || t?.startIso || t?.['START TIME'] || t?.START || t?.START_DATE;
const getEnd   = (t) => t?.end   || t?.endIso   || t?.['END TIME']   || t?.END   || t?.END_DATE;
const dmax = (a, b) => (!a ? b : !b ? a : (a.isAfter(b) ? a : b));
const dmin = (a, b) => (!a ? b : !b ? a : (a.isBefore(b) ? a : b));

export default function AdminProjectScreen() {
  const [all, setAll] = useState([]);
  const [projects, setProjects] = useState([]);           // CHỈ chứa dự án có công việc
  const [projectMap, setProjectMap] = useState({});
  const [projectCounts, setProjectCounts] = useState({}); // {projectId: số task}
  const [activeProject, setActiveProject] = useState('');

  const [mode, setMode] = useState('month'); // month | week | day
  const [cursor, setCursor] = useState(dayjs());

  // day sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetDate, setSheetDate] = useState(null);

  // members
  const [members, setMembers] = useState([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  // ===== Load tasks + projects (chỉ hiển thị dự án có công việc) =====
  const load = useCallback(async () => {
    try {
      const [rows, proj] = await Promise.all([
        listAllTasks(),
        listProjects().catch(() => []),
      ]);
      const tasks = rows || [];
      setAll(tasks);

      // Đếm số task theo project
      const counts = {};
      tasks.forEach(t => {
        const id = String(t.projectId || '').trim();
        if (id) counts[id] = (counts[id] || 0) + 1;
      });
      setProjectCounts(counts);

      // Nếu có API projects -> lọc chỉ những project có task
      let projList = [];
      if (Array.isArray(proj) && proj.length) {
        projList = proj.filter(p => counts[String(p.id)]);
      } else {
        // Không có API projects thì build từ dữ liệu tasks
        const ids = Object.keys(counts);
        projList = ids.map(id => ({ id, name: id }));
      }

      // Sắp xếp dự án theo số task giảm dần cho dễ nhìn
      projList.sort((a,b) => (counts[String(b.id)]||0) - (counts[String(a.id)]||0));
      setProjects(projList);

      // map id->name
      const map = {};
      projList.forEach(p => { map[String(p.id)] = String(p.name || p.id); });
      setProjectMap(map);

      // chọn active default: dự án có nhiều việc nhất
      setActiveProject(prev => prev && counts[String(prev)]
        ? prev
        : (projList[0]?.id || '')
      );
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không tải được dữ liệu');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // load members by project
  const loadMembers = useCallback(async (pid) => {
    if (!pid) return setMembers([]);
    try {
      const m = await listProjectMembers(pid).catch(() => []);
      setMembers(m || []);
    } catch { setMembers([]); }
  }, []);
  useEffect(() => { loadMembers(activeProject); }, [activeProject, loadMembers]);

  // rows of active project
  const rows = useMemo(
    () => all.filter(x => String(x.projectId || '') === String(activeProject || '')),
    [all, activeProject]
  );

  // project date range (min start -> max end)
  const projectRange = useMemo(() => {
    if (!rows.length) return { start: null, end: null };
    let s = null, e = null;
    rows.forEach(t => {
      const ts = dayjs(getStart(t));
      const te = dayjs(getEnd(t) || getStart(t));
      if (ts.isValid()) s = !s ? ts : (ts.isBefore(s) ? ts : s);
      if (te.isValid()) e = !e ? te : (te.isAfter(e)  ? te : e);
    });
    if (s && e && e.isBefore(s)) e = s;
    return { start: s, end: e };
  }, [rows]);

  // stats
  const stats = useMemo(() => {
    const total = rows.length || 0;
    const approved = rows.filter(x => String(x.reportStatus).toUpperCase() === 'APPROVED').length;
    const inprogress = rows.filter(x => String(x.status).toUpperCase() === 'IN_PROGRESS').length;
    const accepted = rows.filter(x => String(x.status).toUpperCase() === 'ACCEPTED').length;
    const pending = rows.filter(x => !String(x.status)).length;
    const percent = total ? Math.round((approved / total) * 100) : 0;
    return { total, approved, inprogress, accepted, pending, percent };
  }, [rows]);

  // calendar helpers
  const startOfWeek = (d) => d.startOf('isoWeek');
  const weekDays = useMemo(() => {
    const s = startOfWeek(cursor);
    return Array.from({ length: 7 }).map((_, i) => s.add(i, 'day'));
  }, [cursor]);
  const monthDays = useMemo(() => {
    const start = cursor.startOf('month').startOf('isoWeek');
    return Array.from({ length: 42 }).map((_, i) => start.add(i, 'day'));
  }, [cursor]);

  // events by day
  const eventsByDay = useMemo(() => {
    const m = {};
    if (!rows.length) return m;

    let daysSpan = [];
    if (projectRange.start && projectRange.end) {
      let d = projectRange.start.startOf('day');
      const last = projectRange.end.startOf('day');
      while (d.isBefore(last) || d.isSame(last)) { daysSpan.push(d); d = d.add(1, 'day'); }
    } else {
      const uniq = new Set();
      rows.forEach(t => {
        const s = dayjs(getStart(t));
        const e = dayjs(getEnd(t) || getStart(t) || s);
        if (!s.isValid()) return;
        let d = s.startOf('day');
        const last = e.startOf('day');
        while (d.isBefore(last) || d.isSame(last)) { uniq.add(d.format('YYYY-MM-DD')); d = d.add(1, 'day'); }
      });
      daysSpan = [...uniq].map(x => dayjs(x));
    }

    const colorFromDay = (list) => {
      const anyApproved = list.some(t => String(t.reportStatus||'').toUpperCase()==='APPROVED');
      const anyPendingReview = list.some(t => String(t.reportStatus||'').toUpperCase()==='PENDING_REVIEW');
      const anyRejected = list.some(t => String(t.reportStatus||'').toUpperCase()==='REJECTED');
      const stSet = new Set(list.map(t => String(t.status||'').toUpperCase()));
      if (anyApproved) return REPORT_COLOR.APPROVED;
      if (anyRejected) return REPORT_COLOR.REJECTED;
      if (anyPendingReview) return REPORT_COLOR.PENDING_REVIEW;
      if (stSet.has('IN_PROGRESS')) return STATUS_COLOR.IN_PROGRESS;
      if (stSet.has('ACCEPTED'))    return STATUS_COLOR.ACCEPTED;
      if (list.length)               return STATUS_COLOR.PENDING;
      return '#64748b';
    };

    daysSpan.forEach(d => {
      const key = d.format('YYYY-MM-DD');
      const list = rows.filter(t => {
        const s = dayjs(getStart(t));
        const e = dayjs(getEnd(t) || getStart(t) || s);
        if (!s.isValid()) return false;
        const dayStart = d.startOf('day');
        const dayEnd = d.endOf('day');
        return (s.isBefore(dayEnd) || s.isSame(dayEnd)) && (e.isAfter(dayStart) || e.isSame(dayStart));
      });

      const counts = {
        pending: 0, accepted: 0, inProgress: 0, done: 0,
        reportApproved: 0, reportPending: 0, reportRejected: 0
      };
      list.forEach(x => {
        const st = String(x.status||'').toUpperCase();
        if (!st || st==='PENDING') counts.pending++;
        if (st==='ACCEPTED')       counts.accepted++;
        if (st==='IN_PROGRESS')    counts.inProgress++;
        if (st==='DONE')           counts.done++;
        const rs = String(x.reportStatus||'').toUpperCase();
        if (rs === 'APPROVED')       counts.reportApproved++;
        if (rs === 'PENDING_REVIEW') counts.reportPending++;
        if (rs === 'REJECTED')       counts.reportRejected++;
      });

      const times = list
        .map(x => ({ s: dayjs(getStart(x)), e: dayjs(getEnd(x) || getStart(x)) }))
        .filter(t => t.s.isValid())
        .map(t => ({
          s: dmax(t.s, d.startOf('day')),
          e: dmin(t.e, d.endOf('day')),
        }));
      const minTime = times.length ? times.reduce((a,b)=>a.s.isBefore(b.s)?a:b).s : null;
      const maxTime = times.length ? times.reduce((a,b)=>a.e.isAfter(b.e)?a:b).e : null;

      m[key] = { total: list.length, counts, color: colorFromDay(list), minTime, maxTime };
    });

    return m;
  }, [rows, projectRange]);

  const daySummary = useMemo(() => {
    if (!sheetDate) return null;
    const key = sheetDate.format('YYYY-MM-DD');
    return eventsByDay[key] || null;
  }, [sheetDate, eventsByDay]);

  const openDaySheet = useCallback((d) => {
    setSheetDate(dayjs(d));
    setSheetOpen(true);
  }, []);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(m => {
      const line = [
        m.staff, m.account, m.phone, m['ID CODE'], m.IDCODE, m.idCode
      ].map(x => String(x||'').toLowerCase()).join(' ');
      return line.includes(q);
    });
  }, [members, memberSearch]);

  // ===== UI =====

  function Donut({ percent }) {
    const p = Math.max(0, Math.min(100, percent));
    const dash = (p / 100) * CIRC;
    return (
      <View style={s.donutWrap}>
        <Svg width={(R + STROKE) * 2} height={((R + STROKE) * 2)}>
          <Circle cx={R + STROKE} cy={R + STROKE} r={R} stroke="#1f2937" strokeWidth={STROKE} fill="none" />
          <Circle
            cx={R + STROKE}
            cy={R + STROKE}
            r={R}
            stroke="#22c55e"
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${dash},${CIRC}`}
            strokeLinecap="round"
            rotation="-90"
            originX={R + STROKE}
            originY={R + STROKE}
          />
        </Svg>
        <View style={s.donutCenter}>
          <Text style={s.donutValue}>{p}%</Text>
          <Text style={s.donutLabel}>Hoàn thành</Text>
        </View>
      </View>
    );
  }

  const ModeSwitch = () => (
    <View style={s.modeRow}>
      {['month','week','day'].map(m => (
        <TouchableOpacity key={m} onPress={()=>setMode(m)} style={[s.modeBtn, mode===m && s.modeBtnActive]}>
          <Ionicons
            name={m==='month'?'calendar-outline': m==='week'?'calendar-number-outline':'today-outline'}
            size={16}
            color={mode===m ? '#000' : '#ddd'}
            style={{marginRight:6}}
          />
          <Text style={[s.modeTxt, mode===m && s.modeTxtActive]}>
            {m==='month'?'Tháng': m==='week'?'Tuần':'Ngày'}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={s.peopleBtn} onPress={()=>setMembersOpen(true)}>
        <Ionicons name="people-outline" size={16} color="#000" />
        <Text style={s.peopleTxt}>Nhân sự</Text>
      </TouchableOpacity>
    </View>
  );

  const ProjectChips = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:8}}>
      {projects.map(p => {
        const id = String(p.id);
        const count = projectCounts[id] || 0;
        const active = activeProject===id;
        return (
          <TouchableOpacity
            key={id}
            onPress={()=>setActiveProject(id)}
            onLongPress={()=>setMembersOpen(true)}
            style={[s.chip, active && s.chipActive]}
          >
            <Text style={[s.chipTxt, active && s.chipTxtActive]}>
              {p.name || id}
            </Text>
            <View style={s.badge}>
              <Text style={s.badgeTxt}>{count}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
      {!projects.length && (
        <View style={[s.chip, {opacity:0.6}]}>
          <Text style={s.chipTxt}>Chưa có dự án nào có công việc</Text>
        </View>
      )}
    </ScrollView>
  );

  const Cell = ({ day }) => {
    const key = day.format('YYYY-MM-DD');
    const prevKey = day.subtract(1,'day').format('YYYY-MM-DD');
    const nextKey = day.add(1,'day').format('YYYY-MM-DD');

    const today = dayjs().isSame(day, 'day');
    const inMonth = day.month() === cursor.month();
    const info = eventsByDay[key];
    const prevOn = !!eventsByDay[prevKey]?.total;
    const nextOn = !!eventsByDay[nextKey]?.total;

    return (
      <TouchableOpacity onPress={() => openDaySheet(day)}>
        <View style={[s.cell, !inMonth && {opacity:0.35}]}>
          <Text style={[s.cellDate, today && {color:'#fffb00', fontWeight:'900'}]}>
            {String(day.date()).padStart(2,'0')}
          </Text>

          {!!info && info.total>0 && (
            <View style={{marginTop:8}}>
              <View
                style={[
                  s.miniBar,
                  {
                    backgroundColor: info.color,
                    borderTopLeftRadius: prevOn ? 6 : 14,
                    borderBottomLeftRadius: prevOn ? 6 : 14,
                    borderTopRightRadius: nextOn ? 6 : 14,
                    borderBottomRightRadius: nextOn ? 6 : 14,
                    marginHorizontal: prevOn || nextOn ? -4 : 0,
                  }
                ]}
              >
                <Text numberOfLines={1} style={s.miniBarTxt}>
                  {info.total} việc • A:{info.counts.accepted} / I:{info.counts.inProgress} / Apv:{info.counts.reportApproved}
                </Text>
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const DayTimeline = () => {
    const d = cursor;
    const key = d.format('YYYY-MM-DD');
    const info = eventsByDay[key];
    const start = info?.minTime?.isValid?.() ? info.minTime : d.hour(8).minute(0);
    const end   = info?.maxTime?.isValid?.() ? info.maxTime : d.hour(17).minute(0);

    const startMin = start.hour()*60 + start.minute();
    const endMin = end.hour()*60 + end.minute();
    const top = (startMin/60) * 56;
    const height = Math.max(44, ((endMin-startMin)/60) * 56);
    const bg = info?.color || '#374151';

    return (
      <View style={s.timelineWrap}>
        <View style={s.hourCol}>
          {Array.from({length:24}).map((_,h)=>(
            <View key={h} style={s.hourRow}>
              <Text style={s.hourLabel}>{String(h).padStart(2,'0')}:00</Text>
            </View>
          ))}
        </View>

        <View style={s.gridCol}>
          {Array.from({length:24}).map((_,h)=><View key={h} style={s.gridRow}/>)}

          {!!info && info.total>0 && (
            <TouchableOpacity
              style={[s.eventCard, {top, height, backgroundColor:bg}]}
              onPress={()=>openDaySheet(cursor)}
            >
              <View style={{flexDirection:'row', alignItems:'center', gap:6}}>
                <View style={s.dot}/>
                <Text numberOfLines={2} style={s.eventTxt}>
                  {projectMap[activeProject] || activeProject} • {info.total} việc
                </Text>
              </View>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={s.listBtn} onPress={() => openDaySheet(cursor)}>
            <Text style={s.listBtnTxt}>Tổng hợp ngày</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const activeProjectName = projectMap[activeProject] || activeProject || '—';

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={{padding:16, paddingBottom:32}}>
        <View style={s.header}>
          <Donut percent={stats.percent} />
          <View style={{flex:1, gap:8}}>
            <Text style={s.h1}>Tổng quan dự án</Text>
            <Text style={s.h2}>{activeProjectName}</Text>
            <View style={s.kpis}>
              <Kpi title="Tiến độ" value={`${stats.percent}%`} />
              <Kpi title="Tổng task" value={String(stats.total)} />
              <Kpi title="Approved" value={String(stats.approved)} />
            </View>
            <Legend />
          </View>
        </View>

        {/* CHỈ hiển thị dự án có công việc */}
        <ProjectChips />
        <ModeSwitch />

        <View style={s.navRow}>
          <TouchableOpacity
            onPress={()=>setCursor(prev => prev.add(-1, mode==='month'?'month':mode==='week'?'week':'day'))}
            style={s.navBtn}
          >
            <Text style={s.navTxt}>‹</Text>
          </TouchableOpacity>
          <Text style={s.navTitle}>
            {mode==='month' && cursor.format('[Tháng] MM YYYY')}
            {mode==='week'  && `Tuần ${cursor.isoWeek()} • ${cursor.startOf('isoWeek').format('DD/MM')} - ${cursor.endOf('isoWeek').format('DD/MM')}`}
            {mode==='day'   && cursor.format('DD/MM/YYYY')}
          </Text>
          <TouchableOpacity
            onPress={()=>setCursor(prev => prev.add(1, mode==='month'?'month':mode==='week'?'week':'day'))}
            style={s.navBtn}
          >
            <Text style={s.navTxt}>›</Text>
          </TouchableOpacity>
        </View>

        {mode !== 'day' ? (
          <View>
            <View style={s.dowRow}>
              {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=><Text key={i} style={s.dow}>{d}</Text>)}
            </View>
            <View style={s.grid}>
              {(mode==='month'? monthDays : weekDays).map((d,idx)=> <Cell key={idx} day={d} />)}
            </View>
          </View>
        ) : (
          <DayTimeline />
        )}
      </ScrollView>

      {/* Bottom sheet: day summary */}
      <Modal visible={sheetOpen} transparent animationType="slide" onRequestClose={()=>setSheetOpen(false)}>
        <TouchableOpacity style={s.sheetOverlay} activeOpacity={1} onPress={()=>setSheetOpen(false)} />
        <View style={s.sheet}>
          <View style={s.sheetHeader}>
            <Text style={s.sheetTitle}>
              {sheetDate ? `Tổng hợp dự án • ${sheetDate.format('DD/MM/YYYY')}` : 'Tổng hợp dự án'}
            </Text>
            <TouchableOpacity onPress={()=>setSheetOpen(false)} style={s.sheetClose}>
              <Text style={{color:'#000', fontWeight:'900'}}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{maxHeight:'100%'}} contentContainerStyle={{paddingBottom:10}}>
            {!daySummary || daySummary.total===0 ? (
              <Text style={{color:'#9aa0a6'}}>Không có công việc trong ngày.</Text>
            ) : (
              <View style={s.rowCard}>
                <Text style={s.rowTitle}>
                  {activeProjectName} • {daySummary.total} công việc
                </Text>
                <Text style={s.rowSub}>
                  A:{daySummary.counts.accepted}  •  I:{daySummary.counts.inProgress}  •  Done:{daySummary.counts.done}{'\n'}
                  Approved:{daySummary.counts.reportApproved}  •  Pending:{daySummary.counts.reportPending}  •  Rejected:{daySummary.counts.reportRejected}
                </Text>
                <View style={{flexDirection:'row', gap:8, marginTop:6}}>
                  <Chip label="Theo dự án" />
                  <Chip label={`Màu: ${daySummary.color}`} />
                </View>

                <TouchableOpacity onPress={()=>setMembersOpen(true)} style={s.staffQuickBtn}>
                  <Ionicons name="people-outline" size={16} color="#000" />
                  <Text style={s.staffQuickTxt}>Nhân sự phụ trách</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Modal members */}
      <Modal visible={membersOpen} transparent animationType="fade" onRequestClose={()=>setMembersOpen(false)}>
        <TouchableOpacity style={s.sheetOverlay} activeOpacity={1} onPress={()=>setMembersOpen(false)} />
        <View style={s.membersSheet}>
          <View style={s.sheetHeader}>
            <Text style={s.sheetTitle}>Nhân sự • {activeProjectName}</Text>
            <TouchableOpacity onPress={()=>setMembersOpen(false)} style={s.sheetClose}>
              <Text style={{color:'#000', fontWeight:'900'}}>×</Text>
            </TouchableOpacity>
          </View>

          <View style={s.searchRow}>
            <Ionicons name="search" size={16} color="#9aa0a6" />
            <TextInput
              style={s.searchInput}
              placeholder="Tìm theo tên, account, số ĐT, ID CODE…"
              placeholderTextColor="#8a8f98"
              value={memberSearch}
              onChangeText={setMemberSearch}
            />
          </View>

          <ScrollView style={{maxHeight:'80%'}} contentContainerStyle={{paddingBottom:10}}>
            {filteredMembers.length === 0 ? (
              <Text style={{color:'#9aa0a6'}}>Không có nhân sự.</Text>
            ) : filteredMembers.map((m, idx) => {
              const name = m.staff || m.name || m.account || '—';
              const phone = m.phone || m['PHONE'] || '';
              const code = m['ID CODE'] || m.IDCODE || m.idCode || '';
              const initials = String(name).split(' ').map(w=>w[0]).slice(-2).join('').toUpperCase();
              return (
                <View key={idx} style={s.memberCard}>
                  <View style={s.avatar}><Text style={s.avatarTxt}>{initials||'U'}</Text></View>
                  <View style={{flex:1}}>
                    <Text style={s.memberName}>{name}</Text>
                    <Text style={s.memberMeta}>ID CODE: {code || '—'}</Text>
                    <Text style={s.memberMeta}>SĐT: {phone || '—'}</Text>
                  </View>
                  {!!phone && (
                    <TouchableOpacity onPress={()=>Linking.openURL(`tel:${phone}`)} style={s.callBtn}>
                      <Ionicons name="call-outline" size={16} color="#000" />
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function Chip({ label }) {
  return <View style={s.chip2}><Text style={s.chip2Txt}>{label}</Text></View>;
}
function Kpi({ title, value }) {
  return (
    <View style={s.kpi}>
      <Text style={s.kpiV}>{value}</Text>
      <Text style={s.kpiT}>{title}</Text>
    </View>
  );
}
function Legend(){
  return (
    <View style={{flexDirection:'row', flexWrap:'wrap', gap:10}}>
      <LegendItem color={STATUS_COLOR.ACCEPTED} label="Accepted" />
      <LegendItem color={STATUS_COLOR.IN_PROGRESS} label="In progress" />
      <LegendItem color={REPORT_COLOR.APPROVED} label="Approved" />
      <LegendItem color={REPORT_COLOR.PENDING_REVIEW} label="Pending review" />
    </View>
  );
}
const LegendItem = ({ color, label }) => (
  <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
    <View style={{width:12, height:12, borderRadius:6, backgroundColor:color}} />
    <Text style={{color:'#bdbdbd'}}>{label}</Text>
  </View>
);

const s = StyleSheet.create({
  root:{ flex:1, backgroundColor:'#0b0b0b' },

  header:{ flexDirection:'row', gap:12, alignItems:'center', marginBottom:12 },
  h1:{ color:'#fffb00', fontSize:20, textAlign:"center",fontWeight:'900' },
  h2:{ color:'#ffffffff', fontSize:13, textAlign:"center", fontWeight:'800' },

  donutWrap:{ width:(R+STROKE)*2, height:(R+STROKE)*2, alignItems:'center', justifyContent:'center' },
  donutCenter:{ position:'absolute', alignItems:'center', justifyContent:'center' },
  donutValue:{ color:'#fff', fontSize:22, fontWeight:'900' },
  donutLabel:{ color:'#9aa0a6', fontSize:12 },

  kpis:{ flexDirection:'row', gap:10 },
  kpi:{ backgroundColor:'#16181d', borderWidth:1, borderColor:'#23262c', borderRadius:12, paddingVertical:10, paddingHorizontal:12, minWidth:90, alignItems:'center' },
  kpiV:{ color:'#22c55e', fontWeight:'900', fontSize:16 },
  kpiT:{ color:'#c7c7c7', fontSize:12 },

  chip:{ paddingVertical:8, paddingHorizontal:12, borderRadius:999, borderWidth:1, borderColor:'#2a2a2a', marginRight:8, backgroundColor:'#111', flexDirection:'row', alignItems:'center', gap:8 },
  chipActive:{ backgroundColor:'#223659', borderColor:'#223659' },
  chipTxt:{ color:'#ddd', fontWeight:'700' },
  chipTxtActive:{ color:'#fff' },
  badge:{ minWidth:22, height:22, paddingHorizontal:6, borderRadius:11, backgroundColor:'#fffb00', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:'#111' },
  badgeTxt:{ color:'#000', fontWeight:'900', fontSize:12 },

  modeRow:{ flexDirection:'row', gap:8, marginBottom:8, alignItems:'center', flexWrap:'wrap' },
  modeBtn:{ flexDirection:'row', alignItems:'center', gap:6, paddingVertical:8, paddingHorizontal:12, borderRadius:10, borderWidth:1, borderColor:'#2a2a2a', backgroundColor:'#121212' },
  modeBtnActive:{ backgroundColor:'#fffb00', borderColor:'#fffb00' },
  modeTxt:{ color:'#ddd', fontWeight:'800' },
  modeTxtActive:{ color:'#000' },

  peopleBtn:{ flexDirection:'row', alignItems:'center', gap:6, paddingVertical:8, paddingHorizontal:12, borderRadius:10, backgroundColor:'#fffb00', marginLeft:'auto' },
  peopleTxt:{ color:'#000', fontWeight:'900' },

  navRow:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:8 },
  navBtn:{ width:36, height:36, borderRadius:10, backgroundColor:'#151515', borderWidth:1, borderColor:'#262626', alignItems:'center', justifyContent:'center' },
  navTxt:{ color:'#fff', fontSize:18, fontWeight:'900' },
  navTitle:{ color:'#fff', fontWeight:'900', fontSize:16 },

  dowRow:{ flexDirection:'row', justifyContent:'space-between', paddingHorizontal:4, marginBottom:4 },
  dow:{ color:'#9aa0a6', width: W/7 - 6, textAlign:'center' },

  grid:{ flexDirection:'row', flexWrap:'wrap' },
  cell:{ width: W/7 - 6, height: 96, margin:3, backgroundColor:'#111318', borderRadius:12, borderWidth:1, borderColor:'#22262b', padding:8 },
  cellDate:{ color:'#fff', fontWeight:'800', fontSize:12 },
  miniBar:{ borderRadius:14, paddingVertical:6, paddingHorizontal:8, borderWidth:1, borderColor:'#111' },
  miniBarTxt:{ color:'#0b0b0b', fontSize:11, fontWeight:'900' },

  timelineWrap:{ flexDirection:'row', height: 24*56, borderWidth:1, borderColor:'#23262c', borderRadius:16, overflow:'hidden' },
  hourCol:{ width:64, backgroundColor:'#0f1116' },
  hourRow:{ height:56, borderBottomWidth:1, borderBottomColor:'#1f2330', justifyContent:'center', paddingLeft:8 },
  hourLabel:{ color:'#98a2b3', fontSize:12 },

  gridCol:{ flex:1, position:'relative', backgroundColor:'#0f1116' },
  gridRow:{ height:56, borderBottomWidth:1, borderBottomColor:'#1f2330' },

  eventCard:{ position:'absolute', left:72, right:8, borderRadius:12, paddingVertical:8, paddingHorizontal:10 },
  eventTxt:{ color:'#0b0b0b', fontWeight:'900' },
  dot:{ width:8, height:8, borderRadius:4, backgroundColor:'#fffb00' },

  listBtn:{ position:'absolute', right:10, top:10, paddingVertical:6, paddingHorizontal:10, borderRadius:10, backgroundColor:'#fffb00' },
  listBtnTxt:{ color:'#000', fontWeight:'900' },

  sheetOverlay:{ position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:'rgba(0,0,0,0.45)' },
  sheet:{ position:'absolute', left:0, right:0, bottom:0, backgroundColor:'#111318', borderTopLeftRadius:18, borderTopRightRadius:18, padding:16, maxHeight:'70%' },
  sheetHeader:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:8 },
  sheetTitle:{ color:'#fff', fontWeight:'900', fontSize:16 },
  sheetClose:{ width:28, height:28, borderRadius:8, backgroundColor:'#fffb00', alignItems:'center', justifyContent:'center' },

  rowCard:{ backgroundColor:'#151922', borderRadius:16, borderWidth:1, borderColor:'#23262c', padding:14, marginBottom:10,
    shadowColor:'#000', shadowOpacity:0.25, shadowRadius:12, shadowOffset:{width:0,height:6} },
  rowTitle:{ color:'#fff', fontWeight:'900', fontSize:16 },
  rowSub:{ color:'#b8c0cc', marginTop:6, lineHeight:18 },

  chip2:{ backgroundColor:'#212734', paddingVertical:4, paddingHorizontal:8, borderRadius:999, borderWidth:1, borderColor:'#2b3242' },
  chip2Txt:{ color:'#dbe0ea', fontWeight:'800', fontSize:12 },

  staffQuickBtn:{ flexDirection:'row', gap:8, alignSelf:'flex-start', marginTop:10, backgroundColor:'#fffb00', borderRadius:10, paddingVertical:8, paddingHorizontal:10 },
  staffQuickTxt:{ color:'#000', fontWeight:'900' },

  membersSheet:{ position:'absolute', left:12, right:12, top:'14%', bottom:'14%',
    backgroundColor:'#0f1219', borderRadius:18, borderWidth:1, borderColor:'#2b3242', padding:14 },

  searchRow:{ flexDirection:'row', alignItems:'center', gap:8, backgroundColor:'#121622', borderWidth:1, borderColor:'#2b3242',
    borderRadius:12, paddingHorizontal:10, paddingVertical:8, marginBottom:10 },
  searchInput:{ color:'#fff', flex:1 },

  memberCard:{ flexDirection:'row', alignItems:'center', gap:12, backgroundColor:'#141927', borderWidth:1, borderColor:'#26324a',
    padding:12, borderRadius:14, marginBottom:10 },
  avatar:{ width:42, height:42, borderRadius:21, backgroundColor:'#fffb00', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:'#111' },
  avatarTxt:{ color:'#000', fontWeight:'900' },
  memberName:{ color:'#fff', fontWeight:'900' },
  memberMeta:{ color:'#b8c0cc', marginTop:2, fontSize:12 },
  callBtn:{ backgroundColor:'#fffb00', borderRadius:10, padding:10, borderWidth:1, borderColor:'#111' },
});
