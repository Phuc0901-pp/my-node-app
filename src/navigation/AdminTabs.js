import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Ionicons from 'react-native-vector-icons/Ionicons';

// ADMIN screens
import AdminHomeScreen       from '../Admin/Screens/Home/AdminHomeScreen';
import AdminProjectsScreen   from '../Admin/Screens/Project/AdminProjectsScreen';
import AdminResourcesScreen  from '../Admin/Screens/Resources/AdminResourcesScreen';
import AdminTasksScreen      from '../Admin/Screens/Tasks/AdminTasksScreen';
import WorkManageScreen      from '../Admin/Screens/Report/WorkManageScreen';
import AccountScreen         from '../User/Screen/Account/AccountScreen';
// (Có thể tái dùng TaskDetailScreen nếu admin cần xem chi tiết task)
import TaskDetailScreen      from '../User/Screen/Task/TaskDetailScreen';

import { useAdminTaskContext } from '../Context/AdminTaskContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Stack riêng cho màn Tasks (admin)
function AdminTasksStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown:false }}>
      <Stack.Screen name="AdminTasksMain" component={AdminTasksScreen} />
      <Stack.Screen name="TaskDetail"     component={TaskDetailScreen} />
    </Stack.Navigator>
  );
}

export default function AdminTabs() {
  const { pendingApprovalCount } = useAdminTaskContext?.() || { pendingApprovalCount:0 };

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#fffb00',
        tabBarInactiveTintColor: '#8c8c8c',
        tabBarStyle: { backgroundColor: '#0b0b0b', borderTopColor: '#222', height: 60 },
        tabBarLabelStyle: { fontWeight: '800', fontSize: 12 },
        tabBarIcon: ({ focused, color }) => {
          let icon = 'home-outline';
          if (route.name === 'AHome')      icon = focused ? 'home'              : 'home-outline';
          if (route.name === 'AProjects')  icon = focused ? 'folder'            : 'folder-outline';
          if (route.name === 'AResources') icon = focused ? 'people'            : 'people-outline';
          if (route.name === 'ATasks')     icon = focused ? 'list'              : 'list-outline';
          if (route.name === 'AReport')    icon = focused ? 'document-text'     : 'document-text-outline';
          if (route.name === 'AUser')      icon = focused ? 'person'            : 'person-outline';
          return <Ionicons name={icon} size={focused ? 26 : 22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="AHome"      component={AdminHomeScreen}      options={{ title: 'Home' }} />
      <Tab.Screen name="AProjects"  component={AdminProjectsScreen}  options={{ title: 'Dự án' }} />
      <Tab.Screen name="AResources" component={AdminResourcesScreen} options={{ title: 'Resource' }} />
      <Tab.Screen name="ATasks"     component={AdminTasksStack}      options={{ title: 'Task' }} />
      <Tab.Screen
        name="AReport"
        component={WorkManageScreen}
        options={{
          title: 'Report',
          tabBarBadge: pendingApprovalCount > 0 ? pendingApprovalCount : undefined,
          tabBarBadgeStyle: { backgroundColor: '#ff3b30', color: '#fff', fontWeight: '800' },
        }}
      />
      <Tab.Screen name="AUser"      component={AccountScreen}        options={{ title: 'User' }} />
    </Tab.Navigator>
  );
}
