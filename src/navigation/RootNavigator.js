import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Auth / Splash
import LoginScreen  from '../Login/LoginScreen';
import SplashScreen from '../Demo/SplashScreen';

// Tabs
import MainTabs  from './MainTabs';
import AdminTabs from './AdminTabs';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown:false }}>
      <Stack.Screen name="Splash"    component={SplashScreen} />
      <Stack.Screen name="Login"     component={LoginScreen} />
      <Stack.Screen name="MainTabs"  component={MainTabs} />
      <Stack.Screen name="AdminTabs" component={AdminTabs} />
    </Stack.Navigator>
  );
}
