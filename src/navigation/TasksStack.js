import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
//import TasksScreen from '../User/Screen/Task/TasksScreen';
//import TaskDetailScreen from '../User/Screen/Task/TaskDetailScreen';
//import TaskBucketScreen from '../User/Screen/Task/TaskBucketScreen';
//import SubTaskWorkScreen from '../User/Screen/Task/SubTabsWorkScreen';   // ✅ sửa import
import ProjectDetailScreen from '../User/Screen/Task/ProjectDetailScreen';
import ProjectListScreen from '../User/Screen/Task/ProjectListScreen';
import CheckinScreen from '../User/Screen/Task/CheckinScreen';
import WorkScreen from '../User/Screen/Task/WorkScreen';
import SubTaskWorkScreen from '../User/Screen/Task/SubTaskWorkScreen';
import ReportScreen from '../User/Screen/Task/ReportScreen';
import CheckoutScreen from '../User/Screen/Task/CheckoutScreen';
const Stack = createNativeStackNavigator();

export default function TasksStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProjectList" component={ProjectListScreen} />
      <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} />
      <Stack.Screen name="CheckinScreen" component={CheckinScreen} />
      <Stack.Screen name="WorkScreen" component={WorkScreen} />
      <Stack.Screen name="SubTaskWork" component={SubTaskWorkScreen} />
      <Stack.Screen name="ReportScreen" component={ReportScreen}/>
      <Stack.Screen name="CheckoutScreen" component={CheckoutScreen}/>
    </Stack.Navigator>
  );
}
