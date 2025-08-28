// src/Tool/Camera.js
import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  View, Text, StyleSheet, Dimensions, TouchableOpacity, Image,
  Modal, Pressable, Alert, Animated, PanResponder, UIManager, findNodeHandle,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import * as MediaLibrary from "expo-media-library";
import * as Location from "expo-location";
import { captureRef } from "react-native-view-shot";

import { getEngineerStaffByAccount } from "../services/Services";
import { getCredentials } from "../utils/secureStore";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const mm = (n) => (n * 160) / 25.4;

const PLACES = [{ name: "Văn phòng chính", lat: 10.77653, lng: 106.700981, radius: 50 }];

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const zoomToLabel = (z) => `${Math.round((1 + z * 7) * 10) / 10}x`;
const labelToZoom = (x) => {
  const n = parseFloat(x);
  if (!isFinite(n)) return 0;
  return Math.max(0, Math.min(1, (n - 1) / 7));
};

export default function CameraTool() {
  const navigation = useNavigation();
  const camRef = useRef(null);

  // Quyền
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const hasCam = !!camPerm?.granted;
  const hasMic = !!micPerm?.granted;

  // Camera state
  const [active, setActive] = useState(true);
  const [facing, setFacing] = useState("back");
  const [flash, setFlash] = useState("off");
  const [zoom, setZoom] = useState(0);
  const [mode, setMode] = useState("photo");
  const [cameraKey, setCameraKey] = useState(0);
  const switchingRef = useRef(false);

  // Video
  const [recording, setRecording] = useState(false);
  const [recMs, setRecMs] = useState(0);
  const recTimerRef = useRef(null);

  // Preview
  const [lastUri, setLastUri] = useState(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [isVideoPreview, setIsVideoPreview] = useState(false);

  // Info overlay
  const [timeStr, setTimeStr] = useState("");
  const [dateStr, setDateStr] = useState("");
  const [placeStr, setPlaceStr] = useState("Đang xác định vị trí…");
  const [hqName, setHqName] = useState("Văn phòng chính");
  const [engineerName, setEngineerName] = useState("—");

  // Kích thước vùng camera (để compositor đúng tỉ lệ)
  const [camAreaWH, setCamAreaWH] = useState({ w: SCREEN_W - 20, h: SCREEN_H * 0.58 });

  // ===== CLOCK
  useEffect(() => {
    const tick = () => {
      const d = new Date(), pad = (n) => (n < 10 ? `0${n}` : `${n}`);
      setTimeStr(`${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`);
      setDateStr(`${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // ===== Load staff
  useEffect(() => {
    (async () => {
      try {
        const creds = await getCredentials();
        const acc = creds?.account?.trim();
        if (acc) {
          const staff = await getEngineerStaffByAccount(acc);
          if (staff) setEngineerName(staff);
        }
      } catch {}
    })();
  }, []);

  // ===== GPS + reverse geocode
  useFocusEffect(
    useCallback(() => {
      let locationSub = null;
      (async () => {
        if (!hasCam) await requestCamPerm();
        await MediaLibrary.requestPermissionsAsync();

        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setPlaceStr("Chưa cấp quyền vị trí");
          return;
        }

        locationSub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2500, distanceInterval: 2 },
          async ({ coords }) => {
            const { latitude, longitude } = coords;
            try {
              const res = await Location.reverseGeocodeAsync({ latitude, longitude });
              let label = "";
              if (res && res[0]) {
                const r = res[0];
                const parts = [
                  r.street || r.name || "",
                  r.subregion || r.district || "",
                  r.region || r.city || "",
                ].filter(Boolean);
                label = parts.join(", ");
              }
              for (const p of PLACES) {
                const dist = haversine(latitude, longitude, p.lat, p.lng);
                if (dist <= p.radius) {
                  label = label ? `${p.name} • ${label}` : p.name;
                  setHqName(p.name);
                  break;
                }
              }
              setPlaceStr(label || `(${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
            } catch {
              setPlaceStr(`(${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
            }
          }
        );
      })();

      setActive(true);
      setPreviewVisible(false);
      setRecording(false);

      return () => {
        setActive(false);
        if (locationSub?.remove) locationSub.remove();
        if (recTimerRef.current) {
          clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
      };
    }, [hasCam, requestCamPerm])
  );

  // ===== SAFE REMOUNT (đổi camera/mode)
  const remountCamera = (mutate) => {
    if (recording || switchingRef.current) return;
    switchingRef.current = true;
    setActive(false);
    setTimeout(() => {
      try { mutate && mutate(); } catch {}
      setCameraKey((k) => k + 1);
      setActive(true);
    }, 180);
    setTimeout(() => { switchingRef.current = false; }, 320);
  };

  const guardCam = async () => {
    if (!hasCam) {
      const p = await requestCamPerm();
      if (!p.granted) {
        Alert.alert("Thiếu quyền", "Cần quyền Camera.");
        return false;
      }
    }
    return true;
  };
  const guardMic = async () => {
    if (!hasMic) {
      const p = await requestMicPerm();
      if (!p.granted) {
        Alert.alert("Thiếu quyền", "Cần quyền Micro để quay video.");
        return false;
      }
    }
    return true;
  };

  const cycleFlash = async () => {
    if (!(await guardCam())) return;
    setFlash((f) => (f === "off" ? "on" : f === "on" ? "torch" : f === "torch" ? "auto" : "off"));
  };
  const toggleFacing = async () => {
    if (!(await guardCam())) return;
    remountCamera(() => setFacing((f) => (f === "back" ? "front" : "back")));
  };
  const switchToPhoto = async () => {
    if (!(await guardCam())) return;
    if (mode === "photo") return;
    remountCamera(() => setMode("photo"));
  };
  const switchToVideo = async () => {
    if (!(await guardCam())) return;
    const okMic = await guardMic();
    if (!okMic) return;
    if (mode === "video") return;
    remountCamera(() => setMode("video"));
  };

  // ===== ZOOM UI
  const trackRef = useRef(null);
  const trackTopRef = useRef(0);
  const trackHRef = useRef(1);
  const rafRef = useRef(null);
  const EPS = 0.02, STEP = 0.02;

  const zoomOpacity = useRef(new Animated.Value(0)).current;
  const zoomUITimerRef = useRef(null);
  const showZoomUI = () => {
    Animated.timing(zoomOpacity, { toValue: 1, duration: 80, useNativeDriver: true }).start();
    if (zoomUITimerRef.current) clearTimeout(zoomUITimerRef.current);
    zoomUITimerRef.current = setTimeout(
      () => Animated.timing(zoomOpacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(),
      900
    );
  };

  const pageYToZoom = (pageY) => {
    const top = trackTopRef.current;
    const H = Math.max(1, trackHRef.current);
    let v = 1 - (pageY - top) / H;
    if (v < 0) v = 0; else if (v > 1) v = 1;
    if (v > 1 - EPS) v = 1; if (v < EPS) v = 0;
    v = Math.round(v / STEP) * STEP;
    return Math.max(0, Math.min(1, v));
  };

  const applyZoomFromPageY = (pageY) => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setZoom(pageYToZoom(pageY));
    });
  };

  const panZoom = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => { showZoomUI(); applyZoomFromPageY(evt.nativeEvent.pageY); },
      onPanResponderMove:  (evt) => { showZoomUI(); applyZoomFromPageY(evt.nativeEvent.pageY); },
      onPanResponderRelease: () => {},
      onPanResponderTerminationRequest: () => true,
    })
  ).current;

  // ===== COMPOSITOR ẨN (dán watermark)
  const compositorRef = useRef(null);
  const [rawPhotoUri, setRawPhotoUri] = useState(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  // ===== Capture photo
  const takePhoto = async () => {
    if (!(await guardCam())) return;
    try {
      if (!camRef.current) return;

      const photo = await camRef.current.takePictureAsync({ quality: 1, skipProcessing: true });
      if (!photo?.uri) return;

      setRawPhotoUri(photo.uri);
      setImgLoaded(false);

      // chờ Image load trong compositor
      await new Promise((resolve) => {
        let safety = setTimeout(resolve, 1500);
        const poll = setInterval(() => {
          if (imgLoaded) { clearInterval(poll); clearTimeout(safety); resolve(); }
        }, 30);
      });

      await new Promise((r) => requestAnimationFrame(r));

      // render view -> ảnh có watermark
      const composedUri = await captureRef(compositorRef, { format: "jpg", quality: 0.92, result: "tmpfile" });

      // Lưu vào thư viện
      try {
        const perm = await MediaLibrary.requestPermissionsAsync();
        if (perm.status !== "granted") {
          Alert.alert("Thiếu quyền", "Ứng dụng cần quyền Ảnh/Thư viện để lưu ảnh.");
        } else {
          await MediaLibrary.saveToLibraryAsync(composedUri);
        }
      } catch (e) {
        console.log("Media save error:", e);
        Alert.alert("Lỗi lưu ảnh", e?.message ?? "Không thể lưu ảnh vào thư viện.");
      }

      setLastUri(composedUri);
      setIsVideoPreview(false);
      setPreviewVisible(true);
      setActive(false);
    } catch (e) {
      Alert.alert("Lỗi chụp ảnh", e?.message || "Không thể chụp ảnh.");
    }
  };

  // ===== Video
  const startRecord = async () => {
    if (!(await guardCam())) return;
    if (!(await guardMic())) return;
    try {
      if (!camRef.current) return;
      setRecording(true);
      setRecMs(0);
      recTimerRef.current = setInterval(() => setRecMs((ms) => ms + 1000), 1000);
      const video = await camRef.current.recordAsync({ quality: "1080p", maxDuration: 300, mute: false });
      if (recTimerRef.current) { clearInterval(recTimerRef.current); recTimerRef.current = null; }
      setRecording(false);

      if (video?.uri) {
        try {
          const perm = await MediaLibrary.requestPermissionsAsync();
          if (perm.status === "granted") {
            const asset = await MediaLibrary.createAssetAsync(video.uri);
            await MediaLibrary.createAlbumAsync("Check-in", asset, false);
          }
        } catch {}
        setLastUri(video.uri);
        setIsVideoPreview(true);
        setPreviewVisible(true);
        setActive(false);
      }
    } catch (e) {
      if (recTimerRef.current) { clearInterval(recTimerRef.current); recTimerRef.current = null; }
      setRecording(false);
      Alert.alert("Lỗi quay video", e?.message || "Không thể quay.");
    }
  };
  const stopRecord = async () => { if (recording && camRef.current?.stopRecording) camRef.current.stopRecording(); };
  const onShutterPress = () => { mode === "photo" ? takePhoto() : (recording ? stopRecord() : startRecord()); };
  const fmtTime = (ms) => { const s = Math.floor(ms / 1000), m = Math.floor(s / 60), ss = s % 60; return `${String(m).padStart(2,"0")}:${String(ss).padStart(2,"0")}`; };

  return (
    <View style={styles.root}>
      <View
        style={styles.camWrap}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          const w = width - 0;
          const h = Math.max(240, height - (mm(8) + mm(2) + 120));
          setCamAreaWH({ w, h });
        }}
      >
        <View style={styles.camArea}>
          {hasCam ? (
            <CameraView
              key={`${cameraKey}-${facing}-${flash}-${mode}`}
              ref={camRef}
              active={active}
              style={StyleSheet.absoluteFill}
              facing={facing}
              flash={flash}
              zoom={zoom}
              mode={mode === "photo" ? "picture" : "video"}
              enableZoomGesture={false}
            />
          ) : (
            <View style={styles.noCam}><Text style={{ color: "#bbb", fontSize: 12 }}>Đang chờ quyền camera…</Text></View>
          )}
        </View>

        {/* ZOOM UI */}
        <Animated.View style={[styles.zoomBarWrap, { opacity: zoomOpacity }]} pointerEvents="box-none">
          <View
            ref={trackRef}
            style={styles.zoomTrack}
            onLayout={() => {
              const node = findNodeHandle(trackRef.current);
              if (node) UIManager.measureInWindow(node, (_x, y, _w, h) => { trackTopRef.current = y; trackHRef.current = h || 1; });
            }}
            {...panZoom.panHandlers}
          >
            <View style={[styles.zoomFill, { height: Math.max(8, trackHRef.current * zoom) }]} />
            <View style={[styles.zoomThumb, { bottom: Math.min(trackHRef.current - 8, Math.max(0, trackHRef.current * zoom - 8)) }]} />
          </View>
          <Text style={styles.zoomBadge}>{zoomToLabel(zoom)}</Text>
        </Animated.View>

        <View style={styles.zoomPresets}>
          {["10", "2", "1"].map((lab) => (
            <TouchableOpacity key={lab} style={styles.presetBtn} onPress={() => { showZoomUI(); setZoom(labelToZoom(lab)); }}>
              <Text style={styles.presetTxt}>{lab}{lab === "1" ? "x" : ""}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.infoPanel}>
          <Text style={styles.infoLine}>{timeStr}</Text>
          <Text style={styles.infoLine}>{dateStr}</Text>
          <Text style={styles.infoLine} numberOfLines={1}>Địa điểm: {placeStr}</Text>
          <Text style={styles.infoLine}>Trụ sở: {hqName}</Text>
          <Text style={styles.infoLine}>Kỹ sư: {engineerName}</Text>
        </View>

        <View style={styles.bottomControls}>
          <View style={styles.leftControls}>
            <TouchableOpacity style={[styles.pill, mode === "photo" && styles.pillActive]} onPress={switchToPhoto}>
              <Text style={[styles.pillTxt, mode === "photo" && styles.pillTxtActive]}>Ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.pill, mode === "video" && styles.pillActive]} onPress={switchToVideo}>
              <Text style={[styles.pillTxt, mode === "video" && styles.pillTxtActive]}>Video</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.shutterArea}>
            {mode === "video" && recording ? (<Text style={styles.recordTimer}>● {fmtTime(recMs)}</Text>) : null}
            <TouchableOpacity style={[styles.shutter, mode === "video" && recording && styles.shutterRec]} onPress={onShutterPress} activeOpacity={0.85}>
              <View style={[styles.shutterInner, mode === "video" && recording && styles.shutterInnerRec]} />
            </TouchableOpacity>
          </View>

          <View style={styles.rightControls}>
            <TouchableOpacity style={styles.roundBtn} onPress={cycleFlash}><Text style={styles.roundTxt}>
              {flash === "off" ? "⚡︎" : flash === "on" ? "⚡" : flash === "torch" ? "🔦" : "A⚡"}
            </Text></TouchableOpacity>
            <TouchableOpacity style={styles.roundBtn} onPress={toggleFacing}><Text style={styles.roundTxt}>🔁</Text></TouchableOpacity>
          </View>
        </View>
      </View>

      {/* COMPOSITOR OFF-SCREEN */}
      {!!rawPhotoUri && (
        <View
          ref={compositorRef}
          collapsable={false}
          renderToHardwareTextureAndroid
          needsOffscreenAlphaCompositing
          style={{ position: "absolute", left: -9999, top: -9999, width: camAreaWH.w, height: camAreaWH.h, backgroundColor: "#000" }}
        >
          <Image source={{ uri: rawPhotoUri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" onLoadEnd={() => setImgLoaded(true)} />
          <View style={{ position: "absolute", left: 10, bottom: 10 }}>
            <Text style={styles.wmText}>Giờ: {timeStr}</Text>
            <Text style={styles.wmText}>Ngày: {dateStr}</Text>
            <Text style={styles.wmText} numberOfLines={1}>Địa điểm: {placeStr}</Text>
            <Text style={styles.wmText}>Trụ sở: {hqName}</Text>
            <Text style={styles.wmText}>Kỹ sư: {engineerName}</Text>
          </View>
        </View>
      )}

      {/* PREVIEW */}
      <Modal
        animationType="fade"
        visible={previewVisible}
        transparent
        onRequestClose={() => { setPreviewVisible(false); setActive(true); }}
      >
        <View style={styles.modalWrap}>
          <Pressable style={styles.modalBackdrop} onPress={() => { setPreviewVisible(false); setActive(true); }} />
          <View style={styles.modalCard}>
            {lastUri && !isVideoPreview ? (
              <Image source={{ uri: lastUri }} style={styles.previewImg} resizeMode="contain" />
            ) : (
              <View style={[styles.previewImg, { alignItems: "center", justifyContent: "center" }]}>
                <Text style={{ color: "#ddd" }}>Video đã lưu (có thể thêm player bằng expo-av).</Text>
              </View>
            )}
            <View style={styles.modalRow}>
              <TouchableOpacity style={styles.modalBtn} onPress={() => { setPreviewVisible(false); setActive(true); }}>
                <Text style={styles.modalBtnTxt}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalPrimary]}
                onPress={() => {
                  if (!lastUri || isVideoPreview) return;
                  // Trả ảnh về ProjectsMain
                  navigation.navigate({
                    name: "ProjectsMain",
                    params: { emergencyPhotoUri: lastUri },
                    merge: true,
                  });
                  setPreviewVisible(false);
                  setActive(false);
                  navigation.goBack();
                }}
              >
                <Text style={[styles.modalBtnTxt, { color: "#000" }]}>Dùng ảnh này</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const BG = "#0e0e10";
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  camWrap: { flex: 1, marginHorizontal: 10, borderRadius: 12, overflow: "hidden", backgroundColor: "#000", position: "relative" },
  camArea: { position: "absolute", left: 0, right: 0, top: mm(6), bottom: 118 + mm(2), marginHorizontal: 0, borderRadius: 12, overflow: "hidden", backgroundColor: "#000" },
  noCam: { flex: 1, alignItems: "center", justifyContent: "center" },

  zoomBarWrap: { position: "absolute", right: 8, top: "50%", marginTop: -110, width: 54, height: 220, paddingVertical: 12, paddingHorizontal: 10, backgroundColor: "transparent", borderRadius: 16, alignItems: "center", overflow: "hidden" },
  zoomTrack: { width: 22, height: 200, borderRadius: 12, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.10)", alignItems: "center", justifyContent: "flex-end" },
  zoomFill: { width: "100%", backgroundColor: "#eaff00" },
  zoomThumb: { position: "absolute", left: 3, width: 16, height: 16, borderRadius: 8, backgroundColor: "#fff" },
  zoomBadge: { color: "#fff", fontWeight: "800", fontSize: 12, marginTop: 6 },

  zoomPresets: { position: "absolute", right: 10, top: "50%", marginTop: -96, transform: [{ translateX: 64 }], gap: 12, alignItems: "center" },
  presetBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
  presetTxt: { color: "#fff", fontWeight: "800" },

  infoPanel: { position: "absolute", left: 12, right: 12, bottom: 118, borderRadius: 12, paddingVertical: 4, paddingHorizontal: 6, backgroundColor: "transparent" },
  infoLine: { color: "rgba(255,255,255,0.96)", fontSize: 14, fontWeight: "700", marginBottom: 2, textShadowColor: "rgba(0,0,0,0.8)", textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2 },

  bottomControls: { position: "absolute", left: 12, right: 12, bottom: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  leftControls: { flexDirection: "row", gap: 8, alignItems: "center" },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.14)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  pillActive: { backgroundColor: "#eaff00", borderColor: "#eaff00" },
  pillTxt: { color: "#e5e5e5", fontWeight: "800", fontSize: 12 },
  pillTxtActive: { color: "#000" },

  shutterArea: { alignItems: "center" },
  recordTimer: { color: "#ff4d4d", fontWeight: "800", marginBottom: 6, textAlign: "center" },
  shutter: { width: 78, height: 78, borderRadius: 39, backgroundColor: "#00000066", borderWidth: 2, borderColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#fff" },
  shutterRec: { borderColor: "#ff4d4d" },
  shutterInnerRec: { backgroundColor: "#ff4d4d" },

  rightControls: { flexDirection: "row", gap: 10, alignItems: "center" },
  roundBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  roundTxt: { color: "#fff", fontSize: 18 },

  modalWrap: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 12 },
  modalBackdrop: { ...StyleSheet.absoluteFillObject },
  modalCard: { width: "100%", maxWidth: 520, backgroundColor: "#121216", borderRadius: 14, padding: 10 },
  previewImg: { width: "100%", height: SCREEN_H * 0.42, backgroundColor: "#0d0d11", borderRadius: 10 },
  modalRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  modalBtn: { flex: 1, height: 40, borderRadius: 8, backgroundColor: "#25252e", alignItems: "center", justifyContent: "center" },
  modalBtnTxt: { color: "#fff", fontWeight: "700", fontSize: 13 },
  modalPrimary: { backgroundColor: "#eaff00" },

  wmText: { color: "#fff", fontSize: 12, fontWeight: "700", lineHeight: 16, textShadowColor: "rgba(0,0,0,0.9)", textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2 },
});
