/** 只有用户主动下拉才显示刷新动画，后台自动上传不应占用刷新态。 */
export function refreshIndicator(pulling: boolean, _syncing: boolean): boolean {
  return Boolean(pulling)
}
