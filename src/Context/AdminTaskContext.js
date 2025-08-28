import React, { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react';
import { getAdminCounts } from '../services/Services';

const AdminTaskCtx = createContext({});

export function AdminTaskProvider({ children }) {
  const [counts, setCounts] = useState({ pendingApproval:0, approved:0 });
  const [loading, setLoading] = useState(false);

  const refreshAdminCounts = useCallback(async () => {
    try {
      setLoading(true);
      const c = await getAdminCounts();
      setCounts(c);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refreshAdminCounts(); }, [refreshAdminCounts]);

  const value = useMemo(() => ({
    pendingApprovalCount: counts.pendingApproval,
    approvedCount: counts.approved,
    loading,
    refreshAdminCounts
  }), [counts, loading, refreshAdminCounts]);

  return <AdminTaskCtx.Provider value={value}>{children}</AdminTaskCtx.Provider>;
}

export const useAdminTaskContext = () => useContext(AdminTaskCtx);
export default AdminTaskCtx;
