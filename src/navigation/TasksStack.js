import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import TasksScreen from '../User/Screen/Task/TasksScreen';
import TaskDetailScreen from '../User/Screen/Task/TaskDetailScreen';
import TaskBucketScreen from '../User/Screen/Task/TaskBucketScreen';
const Stack = createNativeStackNavigator();

export default function TasksStack(){
  return (
    <Stack.Navigator screenOptions={{ headerShown:false }}>
      <Stack.Screen name="TasksMain" component={TasksScreen}/>
      <Stack.Screen name="TaskBucket" component={TaskBucketScreen} />
      <Stack.Screen name="TaskDetail" component={TaskDetailScreen}/>
    </Stack.Navigator>
  );
}
