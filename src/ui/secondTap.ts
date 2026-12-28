// The page changes as soon as a Trial starts or ends (D-63), so the second half of a
// double tap lands on whatever has come up there: the check-in on 오늘 after a start,
// 다시 관찰 after 안전으로 표시 or 관찰 중단. Nobody reads a new label that fast, so
// those buttons wait a moment. Times are stored in whole seconds: two of them last at
// least one.
export function isSecondTap(changedAt: Date | null): boolean {
  if (!changedAt) return false;
  const age = Date.now() - changedAt.getTime();
  return age >= 0 && age < 2000;
}
