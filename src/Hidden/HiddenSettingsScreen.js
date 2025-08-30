import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useTheme } from '../theme/ThemeProvider';
import Slider from '@react-native-community/slider';

/** Utils hex <-> rgb */
function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return { r: 0, g: 0, b: 0 };
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}
function rgbToHex({ r, g, b }) {
  const c = (n) => Math.max(0, Math.min(255, n|0)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function ColorRow({ title, value, onChange }) {
  const rgb = useMemo(() => hexToRgb(value), [value]);
  const [r, setR] = useState(rgb.r);
  const [g, setG] = useState(rgb.g);
  const [b, setB] = useState(rgb.b);

  const hex = useMemo(() => rgbToHex({ r, g, b }), [r, g, b]);
  const commit = () => onChange(hex);

  return (
    <View style={s.block}>
      <View style={s.blockHeader}>
        <Text style={s.blockTitle}>{title}</Text>
        <View style={[s.swatch, { backgroundColor: hex }]} />
        <Text style={s.hex}>{hex.toUpperCase()}</Text>
      </View>

      <View style={s.sliderRow}>
        <Text style={s.sliderLabel}>R {r}</Text>
        <Slider value={r} minimumValue={0} maximumValue={255}
          onValueChange={(v)=>setR(Math.round(v))}
          onSlidingComplete={commit}
          step={1} style={s.slider} />
      </View>
      <View style={s.sliderRow}>
        <Text style={s.sliderLabel}>G {g}</Text>
        <Slider value={g} minimumValue={0} maximumValue={255}
          onValueChange={(v)=>setG(Math.round(v))}
          onSlidingComplete={commit}
          step={1} style={s.slider} />
      </View>
      <View style={s.sliderRow}>
        <Text style={s.sliderLabel}>B {b}</Text>
        <Slider value={b} minimumValue={0} maximumValue={255}
          onValueChange={(v)=>setB(Math.round(v))}
          onSlidingComplete={commit}
          step={1} style={s.slider} />
      </View>
    </View>
  );
}

export default function HiddenSettingsScreen() {
  const { theme, setTheme, resetTheme } = useTheme();

  const [primary, setPrimary] = useState(theme.primary);
  const [bg, setBg]           = useState(theme.bg);
  const [text, setText]       = useState(theme.text);

  const save = async () => {
    try {
      await setTheme({ primary, bg, text });
      Alert.alert('OK', 'Đã lưu màu giao diện.');
    } catch (e) {
      Alert.alert('Lỗi', e?.message || 'Không lưu được theme');
    }
  };

  return (
    <View style={[s.root, { backgroundColor: bg }]}>
      <Text style={[s.title, { color: text }]}>Hidden Settings (Color Sliders)</Text>

      <ColorRow title="Primary"    value={primary} onChange={setPrimary} />
      <ColorRow title="Background" value={bg}      onChange={setBg} />
      <ColorRow title="Text"       value={text}    onChange={setText} />

      <View style={s.previewBox}>
        <Text style={{ color: text, fontWeight: '800', marginBottom: 8 }}>Preview</Text>
        <View style={{ height: 40, width: 140, borderRadius: 10, backgroundColor: primary }} />
      </View>

      {/* Nút hàng ngang vẫn giữ nếu bạn muốn */}
      <View style={s.actions}>
        <TouchableOpacity onPress={save} style={[s.btn, { backgroundColor: primary }]}>
          <Text style={s.btnTxt}>Lưu</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={resetTheme} style={[s.btn, { backgroundColor: '#9ca3af' }]}>
          <Text style={s.btnTxt}>Mặc định</Text>
        </TouchableOpacity>
      </View>

      {/* FAB: Lưu màu ở góc phải dưới */}
      <TouchableOpacity onPress={save} style={[s.fab, { backgroundColor: primary }]}>
        <Ionicons name="checkmark" size={18} color="#000" />
        <Text style={s.fabTxt}>Lưu màu</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, padding: 16 },
  title: { fontSize: 18, fontWeight: '900', marginBottom: 12 },

  block: { borderWidth: 1, borderColor: '#333', borderRadius: 12, padding: 12, marginBottom: 14, backgroundColor: '#111' },
  blockHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  blockTitle: { color: '#fff', fontWeight: '900', fontSize: 14 },
  swatch: { height: 20, width: 36, borderRadius: 6, borderWidth: 1, borderColor: '#000' },
  hex: { color: '#cfcfcf', marginLeft: 'auto', fontVariant: ['tabular-nums'] },

  sliderRow: { marginTop: 6 },
  sliderLabel: { color: '#cfcfcf', marginBottom: 4 },
  slider: { width: '100%', height: 36 },

  previewBox: { marginTop: 6, borderWidth: 1, borderColor: '#333', borderRadius: 12, padding: 12, backgroundColor: '#151515' },

  actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
  btnTxt: { color: '#fff', fontWeight: '900' },

  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  fabTxt: { color: '#000', fontWeight: '900' },
});
