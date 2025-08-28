import React, { useState } from "react";
import { View, Button, Image, StyleSheet, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";

export default function CameraButton() {
  const [image, setImage] = useState(null);

  const openCamera = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert("Lỗi", "Bạn cần cấp quyền sử dụng camera");
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const onUpload = async () => {
    if (!image) return Alert.alert("Chưa có ảnh để upload");
    // TODO: Gọi API upload MinIO/backend ở đây (form-data)
    Alert.alert("Demo", "Sẽ upload ảnh này lên server / MinIO");
  };

  return (
    <View style={styles.wrapper}>
      <Button title="Mở Camera" onPress={openCamera} />
      {image && <Image source={{ uri: image }} style={styles.image} />}
      {image && <Button title="Upload ảnh (demo)" onPress={onUpload} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: "center", marginTop: 12 },
  image: { width: 220, height: 220, marginVertical: 12, borderRadius: 10 },
});
