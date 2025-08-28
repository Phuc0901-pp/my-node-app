import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated, Easing } from "react-native";

export default function SplashScreen({ navigation }) {
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(30)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    let t;
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
    ]).start(() => { t = setTimeout(() => navigation.replace("Login"), 900); });
    return () => clearTimeout(t);
  }, [navigation]);

  return (
    <View style={styles.container}>
      <Animated.Image
        source={require("../../assets/LOGO.png")}
        style={[styles.logo, { opacity: fade, transform: [{ translateY: slide }, { scale }] }]}
        resizeMode="contain"
      />
      <Animated.Text style={[styles.title, { opacity: fade, transform: [{ translateY: slide }] }]}>
        RAITEK COMPANY
      </Animated.Text>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#2f12c2ff", justifyContent: "center", alignItems: "center" },
  logo: { width: 150, height: 150, marginBottom: 20, backgroundColor: "transparent" },
  title: { fontSize: 28, fontWeight: "bold", color: "#dae80eff", letterSpacing: 2 },
});
