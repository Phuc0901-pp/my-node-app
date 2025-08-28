import React, { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react';
import { getUserCounts } from '../services/Services';
import { getCredentials } from '../utils/secureStore';

const UserTaskCtx = createContext({});

export function UserTaskProvider({ children }) {
  const [account, setAccount] = useState('');
  const [counts, setCounts]   = useState({ pending:0, inProgress:0, done:0, accepted:0, report:{pending:0, approved:0} });
  const [loading, setLoading] = useState(false);

  const refreshUserCounts = useCallback(async () => {
    try {
      setLoading(true);
      const creds = await getCredentials().catch(()=>({}));
      const acc = (creds?.account || '').trim();
      setAccount(acc);
      const c = await getUserCounts(acc);
      setCounts(c);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refreshUserCounts(); }, [refreshUserCounts]);

  const value = useMemo(() => ({
    account,
    // tiện cho badge
    pendingCount: counts.pending,
    inProgressCount: counts.inProgress,
    doneCount: counts.done,
    reportCounts: counts.report,
    loading,
    refreshUserCounts,
  }), [account, counts, loading, refreshUserCounts]);

  return <UserTaskCtx.Provider value={value}>{children}</UserTaskCtx.Provider>;
}

export const useUserTaskContext = () => useContext(UserTaskCtx);
export default UserTaskCtx;
