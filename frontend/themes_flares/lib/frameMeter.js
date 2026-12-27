// Rolling mean of the last `size` frame times in milliseconds (Req 9.9).
export function createFrameMeter(size = 60) {
  const capacity = Number.isInteger(size) && size > 0 ? size : 60;
  const samples = new Array(capacity).fill(0);
  let next = 0;
  let count = 0;
  let sum = 0;

  return {
    push(dtMs) {
      // Ignore samples that would poison the mean.
      if (!Number.isFinite(dtMs) || dtMs < 0) return;
      if (count === capacity) sum -= samples[next];
      else count += 1;
      samples[next] = dtMs;
      sum += dtMs;
      next = (next + 1) % capacity;
    },
    mean() {
      return count === 0 ? 0 : sum / count;
    },
    full() {
      return count === capacity;
    },
  };
}
