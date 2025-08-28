import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "OM_RECORDS_V1"; // danh sách bản ghi: [{id, type, filename, idCode, stt, uri, ts, synced}]

export async function getRecords() {
  const t = await AsyncStorage.getItem(KEY);
  return t ? JSON.parse(t) : [];
}

export async function setRecords(list) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function addRecord(rec) {
  const list = await getRecords();
  list.unshift({
    id: rec.id || String(Date.now()),
    type: rec.type || "CHECKIN", // CHECKIN / CHECKOUT / REPORT
    filename: rec.filename || "",
    idCode: rec.idCode || "UNKNOWN",
    stt: rec.stt || 1,
    uri: rec.uri || null,
    ts: rec.ts || Date.now(),
    synced: !!rec.synced,
  });
  await setRecords(list);
}

export async function removeRecord(id) {
  const list = await getRecords();
  const next = list.filter((r) => r.id !== id);
  await setRecords(next);
}

export async function clearRecords() {
  await AsyncStorage.removeItem(KEY);
}
