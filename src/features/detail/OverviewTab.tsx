import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatRange } from '@/domain/derive';
import { KENNEL_CLUBS } from '@/domain/format';
import type { Breed } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';

function Row({ label, value }: { label: string; value: string | null }) {
  const t = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value ?? 'Not reported'}`}>
      <Text style={[styles.rowLabel, { color: t.textMuted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: value ? t.text : t.textMuted }]}>{value ?? 'Not reported'}</Text>
    </View>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
      <Text style={[styles.cardTitle, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

export function OverviewTab({ breed }: { breed: Breed }) {
  const t = useTheme();
  const origin = [breed.origin.country, breed.origin.region].filter(Boolean).join(', ') || null;
  return (
    <View style={styles.wrap}>
      <Text style={[styles.description, { color: t.text }]}>{breed.description ?? 'No description available.'}</Text>

      <Card title="Vital stats">
        <Row label="Life span" value={formatRange(breed.life, 'years')} />
        <Row label="Weight (male)" value={formatRange(breed.weight.male, 'kg')} />
        <Row label="Weight (female)" value={formatRange(breed.weight.female, 'kg')} />
        <Row label="Height (male)" value={formatRange(breed.height.male, 'cm')} />
        <Row label="Height (female)" value={formatRange(breed.height.female, 'cm')} />
        <Row
          label="Hypoallergenic"
          value={breed.hypoallergenic === null ? null : breed.hypoallergenic ? 'Yes' : 'No'}
        />
      </Card>

      <Card title="Origin">
        <Row label="Country / region" value={origin} />
        <Row label="Era" value={breed.origin.era} />
      </Card>

      <Card title="Coat">
        <Row label="Type" value={breed.coat.type ? capitalize(breed.coat.type) : null} />
        <Row label="Length" value={breed.coat.length ? capitalize(breed.coat.length) : null} />
        <Row label="Colors" value={breed.coat.colors.length ? breed.coat.colors.join(', ') : null} />
      </Card>

      <Card title="Also known as">
        <Text style={{ color: breed.otherNames.length ? t.text : t.textMuted }}>
          {breed.otherNames.length ? breed.otherNames.join(' · ') : 'No other names recorded.'}
        </Text>
      </Card>

      <Card title="Recognized by">
        {breed.recognizedBy.length ? (
          breed.recognizedBy.map((code) => (
            <Text key={code} style={{ color: t.text }}>
              <Text style={styles.bold}>{code}</Text>
              {KENNEL_CLUBS[code] ? ` — ${KENNEL_CLUBS[code]}` : ''}
            </Text>
          ))
        ) : (
          <Text style={{ color: t.textMuted }}>No kennel club recognition recorded.</Text>
        )}
      </Card>

      {breed.sources.length > 0 ? (
        <Card title="Sources">
          {breed.sources.map((s) => (
            <Pressable key={s.url} onPress={() => void Linking.openURL(s.url)} accessibilityRole="link">
              <Text style={[styles.link, { color: t.primary }]} numberOfLines={2}>
                {s.title}
              </Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  description: { fontSize: 15, lineHeight: 22 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { fontSize: 14 },
  rowValue: { fontSize: 14, fontWeight: '500', flexShrink: 1, textAlign: 'right' },
  bold: { fontWeight: '700' },
  link: { fontSize: 14, textDecorationLine: 'underline' },
});
