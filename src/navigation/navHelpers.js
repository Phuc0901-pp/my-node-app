export function goBackSafe(navigation, fallback = { name: 'MainTabs', params: {} }) {
  try {
    if (navigation?.canGoBack && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    // Nếu không back được, thử parent (hữu ích khi đang ở Stack trong Tab)
    const parent = navigation?.getParent?.();
    if (parent?.canGoBack?.() && parent.canGoBack()) {
      parent.goBack();
      return;
    }
    // Không có history -> điều hướng tới fallback
    if (fallback?.tab) {
      // chuyển tab nếu có chỉ định
      parent?.navigate?.(fallback.tab);
      return;
    }
    if (fallback?.name) {
      navigation?.navigate?.(fallback.name, fallback.params || {});
      return;
    }
  } catch (e) {
    // Nuốt lỗi trong dev để không vỡ flow
  }
}
