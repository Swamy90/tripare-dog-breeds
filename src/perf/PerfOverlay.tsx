import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function PerfOverlay({ getExtra }: { getExtra?: () => string | null }) {
  const [fps, setFps] = useState(0);
  const [minFps, setMinFps] = useState<number | null>(null);
  const frames = useRef(0);
  const [extra, setExtra] = useState<string | null>(null);
  const getExtraRef = useRef(getExtra);
  useEffect(() => {
    getExtraRef.current = getExtra;
  }, [getExtra]);

  useEffect(() => {
    let raf = 0;
    let windowStart = Date.now();
    const loop = () => {
      frames.current++;
      const now = Date.now();
      if (now - windowStart >= 1000) {
        const value = Math.round((frames.current * 1000) / (now - windowStart));
        setFps(value);
        setMinFps((m) => (m === null ? value : Math.min(m, value)));
        setExtra(getExtraRef.current?.() ?? null);
        frames.current = 0;
        windowStart = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <View pointerEvents="none" style={styles.box}>
      <Text style={styles.text}>
        JS {fps} fps{minFps !== null ? ` (min ${minFps})` : ''}
      </Text>
      {extra ? <Text style={styles.text}>{extra}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    right: 8,
    bottom: 40,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 8,
    padding: 8,
    maxWidth: 260,
  },
  text: { color: '#7CFC9A', fontSize: 11, fontFamily: 'Menlo' },
});
