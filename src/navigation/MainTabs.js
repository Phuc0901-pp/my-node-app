import React, { useCallback, useMemo } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';

import HomeScreen     from '../User/Screen/Home/HomeScreen';
import TasksStack     from './TasksStack';
import ReportScreen   from '../User/Screen/Report/ReportScreen';
import AccountScreen  from '../User/Screen/Account/AccountScreen';

import { useUserTaskContext } from '../Context/UserTaskContext';

const Tab = createBottomTabNavigator();

export default function MainTabs(){
  const { counts, refreshUserCounts } = useUserTaskContext?.() || { counts:null, refreshUserCounts:()=>{} };

  useFocusEffect(useCallback(() => { refreshUserCounts?.(); }, [refreshUserCounts]));

  const { tasksBadge, reportBadge } = useMemo(() => {
    const c = counts || { pending:0, accepted:0, inProgress:0, done:0, report:{ pending:0, approved:0 } };
    const tb = (c.pending || 0) + (c.accepted || 0);
    const rb = (c.report?.pending || 0);
    return { tasksBadge: tb > 0 ? tb : undefined, reportBadge: rb > 0 ? rb : undefined };
  }, [counts]);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown:false,
        tabBarActiveTintColor:'#fffb00',                      // icon + label vàng
        tabBarInactiveTintColor:'#8c8c8c',
        tabBarStyle:{ backgroundColor:'#0b0b0b', borderTopColor:'#222', height:65, paddingBottom:6 }, // bottom đen
        tabBarLabelStyle:{ fontWeight:'800', fontSize:12 },
        tabBarIcon: ({ focused, color }) => {
          const map = {
            Home:   focused ? 'home'      : 'home-outline',
            Tasks:  focused ? 'list'      : 'list-outline',
            Report: focused ? 'bar-chart' : 'bar-chart-outline',
            User:   focused ? 'person'    : 'person-outline',
          };
          return <Ionicons name={map[route.name]} size={focused?28:22} color={color} />;
        }
      })}
    >
      <Tab.Screen name="Home"   component={HomeScreen} options={{ title:'Home' }} />
      <Tab.Screen
        name="Tasks"
        component={TasksStack}
        options={{
          title:'Tasks',
          tabBarBadge: tasksBadge,
          tabBarBadgeStyle:{ backgroundColor:'#ff3b30', color:'#fff', fontWeight:'800' },
        }}
      />
      <Tab.Screen
        name="Report"
        component={ReportScreen}
        options={{
          title:'Report',
          tabBarBadge: reportBadge,
          tabBarBadgeStyle:{ backgroundColor:'#0ea5e9', color:'#fff', fontWeight:'800' },
        }}
      />
      <Tab.Screen name="User"   component={AccountScreen} options={{ title:'User' }} />
    </Tab.Navigator>
  );
}
