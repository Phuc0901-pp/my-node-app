// App.js
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import RootNavigator from './src/navigation/RootNavigator';
import { UserTaskProvider } from './src/Context/UserTaskContext';
import { AdminTaskProvider } from './src/Context/AdminTaskContext';

// +++ thêm
import { ThemeProvider } from './src/theme/ThemeProvider';

export default function App() {
  return (
    <ThemeProvider>
      <NavigationContainer>
        <UserTaskProvider>
          <AdminTaskProvider>
            <RootNavigator />
          </AdminTaskProvider>
        </UserTaskProvider>
      </NavigationContainer>
    </ThemeProvider>
  );
}
