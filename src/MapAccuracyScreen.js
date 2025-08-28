import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Linking, Platform } from "react-native";
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";

export default function MapAccuracyScreen() {
  const mapRef = useRef(null);
  const [pos, setPos] = useState(null);
  const [status, setStatus] = useState("Đang xin quyền…");

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") { setStatus("Chưa được cấp quyền vị trí"); return; }
      setStatus("Đang lấy vị trí…");

      try {
        const fix = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation, maximumAge: 0, timeout: 15000
        });
        setPos({ latitude: fix.coords.latitude, longitude: fix.coords.longitude, accuracy: fix.coords.accuracy ?? 999 });
      } catch {}

      await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1500, distanceInterval: 3 },
        (fix) => {
          const { latitude, longitude, accuracy } = fix.coords;
          setPos({ latitude, longitude, accuracy: accuracy ?? 999 });
          setStatus("Đã định vị");
          mapRef.current?.animateCamera({ center: { latitude, longitude }, zoom: 18 }, { duration: 600 });
        }
      );
    })();
  }, []);

  const openSettings = () => {
    if (Platform.OS === "android") Linking.openSettings();
    else Linking.openURL("App-Prefs:root=Privacy&path=LOCATION");
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        showsUserLocation
        showsMyLocationButton
        initialRegion={{
          latitude: pos?.latitude || 10.776889,
          longitude: pos?.longitude || 106.700806,
          latitudeDelta: 0.01, longitudeDelta: 0.01
        }}
      >
        {pos && (
          <>
            <Marker coordinate={{ latitude: pos.latitude, longitude: pos.longitude }} />
            <Circle
              center={{ latitude: pos.latitude, longitude: pos.longitude }}
              radius={Math.max(10, pos.accuracy || 25)}
              strokeColor="rgba(0,122,255,0.6)"
              fillColor="rgba(0,122,255,0.15)"
            />
          </>
        )}
      </MapView>

      <View style={styles.info}>
        <Text style={styles.title}>Độ chính xác GPS</Text>
        <Text style={styles.text}>Trạng thái: {status}</Text>
        {pos && (
          <>
            <Text style={styles.text}>Toạ độ: {pos.latitude.toFixed(6)}, {pos.longitude.toFixed(6)}</Text>
            <Text style={styles.text}>Accuracy ≈ {Math.round(pos.accuracy)} m</Text>
          </>
        )}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
          <TouchableOpacity style={styles.btn} onPress={openSettings}>
            <Text style={styles.btnTxt}>Bật chế độ chính xác cao</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={() => {
            if (pos) mapRef.current?.animateToRegion({ latitude: pos.latitude, longitude: pos.longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 600);
          }}>
            <Text style={styles.btnTxt}>Center</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { position: "absolute", left: 10, right: 10, top: 10, backgroundColor: "rgba(0,0,0,0.6)", padding: 12, borderRadius: 12 },
  title: { color: "#fff", fontWeight: "800", marginBottom: 6 },
  text: { color: "#eee" },
  btn: { backgroundColor: "#2563eb", paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  btnTxt: { color: "#fff", fontWeight: "700" },
});
