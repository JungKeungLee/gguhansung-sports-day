export function secondsLeft(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function clockText(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function durationSeconds(value: string) {
  const seconds = Number(value);
  return /^\d+$/.test(value) && seconds >= 1 && seconds <= 5999 ? seconds : 0;
}
