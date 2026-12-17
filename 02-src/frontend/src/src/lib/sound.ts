// Compare 50 ms windows. Levels are relative to digital full scale, never physical dB.
export function measureSound(samples: Float32Array, rate: number) {
  const seconds = samples.length / rate;
  if (seconds < 1 || seconds > 30.1) throw Error("Choose a clip between 1 and 30 seconds.");
  const size = Math.round(rate / 20);
  const levels: number[] = [];
  let clipped = 0;
  const bands = [63, 125, 250, 500, 1000, 2000, 4000];
  const power = bands.map(() => 0);
  for (let start = 0; start + size <= samples.length; start += size) {
    let energy = 0;
    for (let i = 0; i < size; i++) {
      const x = samples[start + i];
      energy += x * x;
      if (Math.abs(x) >= .99) clipped++;
    }
    levels.push(Math.sqrt(energy / size));
    // Goertzel filters sampled at three points per octave.
    bands.forEach((center, b) => {
      for (const ratio of [.8, 1, 1.25]) {
        const c = 2 * Math.cos(2 * Math.PI * center * ratio / rate);
        let prev = 0, older = 0;
        for (let i = 0; i < size; i++) {
          const next = samples[start + i] + c * prev - older;
          older = prev;
          prev = next;
        }
        power[b] += prev * prev + older * older - c * prev * older;
      }
    });
  }
  const sorted = [...levels].sort((a,b) => a-b);
  const peak = Math.max(...levels);
  if (!(peak > .002)) throw Error("Too quiet to measure. Try a clearer clip.");
  const median = sorted[Math.floor(sorted.length / 2)];
  const strongest = bands[power.indexOf(Math.max(...power))];
  const bursts = levels.filter((v,i) => v > peak * .6 && (!i || levels[i-1] <= peak * .6)).length;
  return `${seconds.toFixed(1)} s clip · strongest sampled band near ${strongest} Hz · ${bursts} loud intervals above 60% of peak window level · median level ${Math.round(100*median/peak)}% of peak${clipped > samples.length * .005 ? " · possible clipping" : ""}`;
}

export async function readSound(file: File) {
  if (!file.size || file.size > 5 * 1024 ** 2) throw Error("Choose a nonempty audio file under 5 MB.");
  const context = new OfflineAudioContext(1, 1, 16000);
  const decoded = await context.decodeAudioData(await file.arrayBuffer());
  return measureSound(decoded.getChannelData(0), decoded.sampleRate);
}
