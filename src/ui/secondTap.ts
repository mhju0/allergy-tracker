// A page changes as soon as a Trial starts or ends (D-63), and the second half of a
// double tap then lands on the button that took the tapped one's place: a check-in
// where the start was, a new Trial where 안전으로 표시 was. Nobody reads a new label
// that fast, so that button does nothing yet. Times are stored in whole seconds:
// two of them last at least one.
export function isSecondTap(changedAt: Date | null | undefined): boolean {
  if (!changedAt) return false;
  const age = Date.now() - changedAt.getTime();
  return age >= 0 && age < 2000;
}
