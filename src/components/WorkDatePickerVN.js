// src/components/CalendarPopup.js
import React, {useMemo, useState} from 'react';
import {Modal, View, Text, TouchableOpacity, StyleSheet, Dimensions} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import isoWeek from 'dayjs/plugin/isoWeek';
import weekday from 'dayjs/plugin/weekday';

dayjs.extend(isoWeek);
dayjs.extend(weekday);
dayjs.locale('vi');

export default function CalendarPopup({visible, value, onPick, onClose, onClear}) {
  const [cursor, setCursor] = useState(value ? dayjs(value, 'DD/MM/YYYY') : dayjs());

  const days = useMemo(() => {
    const start = cursor.startOf('month').startOf('isoWeek'); // Thứ 2
    return Array.from({length: 42}).map((_, i) => start.add(i, 'day'));
  }, [cursor]);

  const isSameDMY = (val, d) => !!val && dayjs(val, 'DD/MM/YYYY').isSame(d, 'day');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={onClose} />
      <View style={s.sheet}>
        {/* Header: tháng/năm + mũi tên */}
        <View style={s.header}>
          <TouchableOpacity onPress={()=>setCursor(c=>c.subtract(1,'month'))} style={s.hbtn}>
            <Ionicons name="chevron-back" size={16} color="#fff"/>
          </TouchableOpacity>
          <Text style={s.hTitle}>{cursor.format('[Tháng] MMMM YYYY')}</Text>
          <TouchableOpacity onPress={()=>setCursor(c=>c.add(1,'month'))} style={s.hbtn}>
            <Ionicons name="chevron-forward" size={16} color="#fff"/>
          </TouchableOpacity>
          <View style={{width:8}}/>
          <TouchableOpacity onPress={()=>setCursor(c=>c.add(1,'year'))} style={s.hbtn}>
            <Ionicons name="chevron-up" size={16} color="#fff"/>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>setCursor(c=>c.subtract(1,'year'))} style={s.hbtn}>
            <Ionicons name="chevron-down" size={16} color="#fff"/>
          </TouchableOpacity>
        </View>

        {/* DOW */}
        <View style={s.dowRow}>
          {['T2','T3','T4','T5','T6','T7','CN'].map((d,i)=><Text key={i} style={s.dow}>{d}</Text>)}
        </View>

        {/* Grid ngày */}
        <View style={s.grid}>
          {days.map((d,idx)=>{
            const inMonth = d.month()===cursor.month();
            const sel = isSameDMY(value, d);
            return (
              <TouchableOpacity key={idx}
                style={[s.cell, sel && s.cellSel, !inMonth && {opacity:0.35}]}
                onPress={()=>onPick(d.format('DD/MM/YYYY'))}
              >
                <Text style={[s.cellTxt, sel && s.cellTxtSel]}>{d.date()}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Footer */}
        <View style={s.footer}>
          <TouchableOpacity onPress={onClear} style={[s.fbtn, {backgroundColor:'#2a2a2a'}]}>
            <Text style={s.fbtnTxt}>Xóa</Text>
          </TouchableOpacity>
          <View style={{flex:1}}/>
          <TouchableOpacity onPress={()=>onPick(dayjs().format('DD/MM/YYYY'))} style={[s.fbtn, {backgroundColor:'#fffb00'}]}>
            <Text style={[s.fbtnTxt,{color:'#000'}]}>Hôm nay</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const W = Dimensions.get('window').width;
const s = StyleSheet.create({
  overlay:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(0,0,0,0.35)'},
  sheet:{position:'absolute',left:12,right:12,top:'15%',backgroundColor:'#111318',borderRadius:16,borderWidth:1,borderColor:'#23262c',padding:12},
  header:{flexDirection:'row',alignItems:'center',gap:6,marginBottom:8},
  hTitle:{color:'#fff',fontWeight:'900',flex:1,textAlign:'center'},
  hbtn:{width:28,height:28,borderRadius:8,backgroundColor:'#1a1a1a',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#2a2a2a'},
  dowRow:{flexDirection:'row',justifyContent:'space-between',paddingHorizontal:4,marginBottom:4},
  dow:{color:'#9aa0a6', width: W/7 - 10, textAlign:'center'},
  grid:{flexDirection:'row', flexWrap:'wrap'},
  cell:{ width: W/7 - 10, height:40, alignItems:'center', justifyContent:'center', margin:3, borderRadius:10, backgroundColor:'#151922', borderWidth:1, borderColor:'#23262c' },
  cellSel:{ backgroundColor:'#fffb00', borderColor:'#fffb00' },
  cellTxt:{ color:'#e5e5e5', fontWeight:'800' },
  cellTxtSel:{ color:'#000' },
  footer:{flexDirection:'row',alignItems:'center',marginTop:8},
  fbtn:{paddingVertical:8,paddingHorizontal:14,borderRadius:10},
  fbtnTxt:{color:'#fff',fontWeight:'800'},
});
