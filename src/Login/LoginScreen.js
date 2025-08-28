import React, { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StatusBar } from "react-native";
import { saveCredentials, getCredentials } from "../utils/secureStore";
import { authLogin } from "../services/Services";
import { useUserTaskContext } from "../Context/UserTaskContext";

export default function LoginScreen({ navigation }) {
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errText, setErrText] = useState("");
  const [savedOk, setSavedOk] = useState(false);
  const { refreshPendingCount } = useUserTaskContext();
  useEffect(() => {
    (async () => {
      const creds = await getCredentials();
      if (creds?.account) setAccount(creds.account);
      if (creds?.password) setPassword(creds.password);
      setSavedOk(!!(creds?.account && creds?.password));
    })();
  }, []);

  const routeByAccess = (row) => {
    const access = String(row?.ACCESS || row?.access || "").trim().toUpperCase();
    const isAdmin = ['ADMIN','MANAGER','LEAD','QA'].includes(access);
    navigation.reset({ index: 0, routes: [{ name: isAdmin ? 'AdminTabs' : 'MainTabs' }] });
  };

  const onLogin = async () => {
    setErrText("");
    const acc = account.trim();
    const pass = password.trim();
    if (!acc || !pass) { setErrText("Vui lòng nhập đầy đủ tài khoản và mật khẩu."); return; }

    setLoading(true);
    try {
      const row = await authLogin(acc, pass);
      if (!row) { setErrText("Sai tài khoản hoặc mật khẩu."); setSavedOk(false); return; }
      await saveCredentials({ account: acc, password: pass });
      routeByAccess(row);
    } catch (err) {
      setErrText(err?.message || "Không thể kết nối máy chủ.");
      setSavedOk(false);
    } finally { setLoading(false); }
  };

  const goMain = async () => {
    try {
      setLoading(true);
      const row = await authLogin(account.trim(), password.trim());
      if (!row) { Alert.alert("Phiên đã hết hạn", "Vui lòng đăng nhập lại."); return; }
      
      routeByAccess(row);
    } catch (e) { Alert.alert("Lỗi", e?.message || "Không thể xác thực."); }
    finally { setLoading(false); }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerBox}>
            <Text style={styles.appName}>RAITEK</Text>
            <Text style={styles.hintTitle}>Đăng nhập tài khoản nhân viên</Text>
            <Text style={styles.hintText}>Nhập tài khoản và mật khẩu của bạn</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Tài khoản</Text>
            <TextInput placeholder="VD: Hphuc@Raitek" placeholderTextColor="#8e8e8e"
              value={account} onChangeText={setAccount} autoCapitalize="none" autoCorrect={false}
              enterKeyHint="next" returnKeyType="next" style={styles.input} editable={!loading}
            />

            <Text style={[styles.label, { marginTop: 14 }]}>Mật khẩu</Text>
            <View style={styles.passRow}>
              <TextInput placeholder="VD: 1234" placeholderTextColor="#8e8e8e"
                value={password} onChangeText={setPassword} secureTextEntry={!showPass}
                autoCapitalize="none" autoCorrect={false} enterKeyHint="done" returnKeyType="done"
                onSubmitEditing={onLogin} style={[styles.input, { flex: 1, marginRight: 10 }]} editable={!loading}
              />
              <TouchableOpacity onPress={() => setShowPass(v => !v)} activeOpacity={0.7} style={styles.ghostBtn} disabled={loading}>
                <Text style={styles.ghostBtnText}>{showPass ? "Ẩn" : "Hiện"}</Text>
              </TouchableOpacity>
            </View>

            {!!errText && <Text style={styles.errorText}>{errText}</Text>}

            <TouchableOpacity onPress={onLogin} activeOpacity={0.8} style={[styles.loginBtn, loading && { opacity: 0.7 }]} disabled={loading}>
              {loading ? <ActivityIndicator /> : <Text style={styles.loginText}>Đăng nhập</Text>}
            </TouchableOpacity>

            {savedOk && (
              <TouchableOpacity onPress={goMain} activeOpacity={0.85} style={styles.altBtn}>
                <Text style={styles.altBtnText}>Tiếp tục vào ứng dụng</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.footerBox}>
            <Text style={styles.footerTitle}>Đội thiết kế ứng dụng: IoT Team</Text>
            <Text style={styles.footerText}>Số điện thoại hỗ trợ: 0908904895</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b0b" },
  scroll: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 30 },
  headerBox: { marginBottom: 18 },
  appName: { color: "#fffb00e0", fontSize: 22, fontWeight: "800", textAlign: "center", letterSpacing: 1, marginBottom: 6 },
  hintTitle: { color: "#e5e5e5", fontSize: 18, fontWeight: "700", marginBottom: 4 },
  hintText: { color: "#bdbdbd" },
  card: { backgroundColor: "#151515", borderRadius: 14, padding: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 },
  label: { color: "#e5e5e5", marginBottom: 8, fontSize: 14, fontWeight: "600" },
  input: { backgroundColor: "#1e1e1e", color: "#fff", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, borderWidth: 1, borderColor: "#2a2a2a" },
  passRow: { flexDirection: "row", alignItems: "center" },
  ghostBtn: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#2f2f2f", backgroundColor: "#232323" },
  ghostBtnText: { color: "#fff", fontWeight: "700" },
  errorText: { color: "#ff4d4d", marginTop: 10, fontSize: 13 },
  loginBtn: { marginTop: 18, backgroundColor: "#fffb00ff", paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  loginText: { color: "#000000ff", fontWeight: "800", fontSize: 16, letterSpacing: 0.5 },
  altBtn: { marginTop: 12, backgroundColor: "#2b6cb0", paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  altBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  footerBox: { marginTop: 28, alignItems: "center" },
  footerTitle: { color: "#bdbdbd", fontSize: 13, marginBottom: 4 },
  footerText: { color: "#8c8c8c", fontSize: 13 },
});
