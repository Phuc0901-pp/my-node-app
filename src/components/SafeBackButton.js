import React from "react";
import { TouchableOpacity, Text } from "react-native";
import { goBackSafe } from "../navigation/navHelpers";  

export default function SafeBackButton({ navigation, fallback }) {
  return (
    <TouchableOpacity onPress={() => goBackSafe(navigation, fallback)}>
      <Text style ={{ color: '#fffb00', fontWeight: '900'}}>Back</Text>
    </TouchableOpacity>
  );
}
