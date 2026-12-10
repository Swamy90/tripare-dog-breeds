import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

interface Props {
  feature: string;
  children: ReactNode;
  resetKeys?: readonly unknown[];
  compact?: boolean;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    if (__DEV__) console.warn(`[ErrorBoundary:${this.props.feature}]`, error, info.componentStack);
  }

  override componentDidUpdate(prev: Props) {
    if (!this.state.error) return;
    const a = prev.resetKeys ?? [];
    const b = this.props.resetKeys ?? [];
    if (a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))) this.setState({ error: null });
  }

  private reset = () => this.setState({ error: null });

  override render() {
    if (this.state.error) {
      return <Fallback feature={this.props.feature} onRetry={this.reset} compact={this.props.compact} />;
    }
    return this.props.children;
  }
}

function Fallback({ feature, onRetry, compact }: { feature: string; onRetry: () => void; compact?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.box, compact ? styles.compact : styles.full]} accessibilityRole="alert">
      <Text style={[styles.title, { color: t.text }]}>Something went wrong showing {feature}.</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => [styles.btn, { backgroundColor: t.primary, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={{ color: t.primaryText, fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  full: { flex: 1 },
  compact: { paddingVertical: 32 },
  title: { fontSize: 16, textAlign: 'center' },
  btn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 },
});
