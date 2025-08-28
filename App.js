// App.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import RootNavigator from './src/navigation/RootNavigator';
import { UserTaskProvider } from './src/Context/UserTaskContext';
import { AdminTaskProvider } from './src/Context/AdminTaskContext';

export default function App() {
  return (
    <NavigationContainer>
      <UserTaskProvider>
        <AdminTaskProvider>
          <RootNavigator />
        </AdminTaskProvider>
      </UserTaskProvider>
    </NavigationContainer>
  );
}
