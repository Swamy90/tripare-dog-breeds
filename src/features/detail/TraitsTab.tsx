import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import type { Breed, TraitKey } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { TraitScale } from './TraitScale';

type ScoreKey = Exclude<TraitKey, 'exercise_minutes'>;

const GROUPS: { title: string; traits: { key: ScoreKey; label: string; ends: readonly [string, string] }[] }[] = [
  {
    title: 'Family & social',
    traits: [
      { key: 'good_with_children', label: 'Good with children', ends: ['Not recommended', 'Excellent'] },
      { key: 'good_with_dogs', label: 'Good with other dogs', ends: ['Not recommended', 'Excellent'] },
      { key: 'good_with_strangers', label: 'Good with strangers', ends: ['Reserved', 'Everyone’s friend'] },
    ],
  },
  {
    title: 'Lifestyle',
    traits: [
      { key: 'energy', label: 'Energy', ends: ['Couch potato', 'High energy'] },
      { key: 'trainability', label: 'Trainability', ends: ['Independent', 'Eager to please'] },
      { key: 'apartment_friendly', label: 'Apartment friendly', ends: ['Needs space', 'Great fit'] },
      { key: 'barking', label: 'Barking', ends: ['Quiet', 'Vocal'] },
    ],
  },
  {
    title: 'Care',
    traits: [
      { key: 'grooming', label: 'Grooming needs', ends: ['Minimal', 'Frequent'] },
      { key: 'shedding', label: 'Shedding', ends: ['Low', 'Heavy'] },
      { key: 'drooling', label: 'Drooling', ends: ['Dry', 'Drooly'] },
    ],
  },
];

const EXERCISE_SCALE_MAX = 120;

export function TraitsTab({ breed }: { breed: Breed }) {
  const t = useTheme();
  const exercise = breed.traits.exercise_minutes;
  return (
    <View style={styles.wrap}>
      {GROUPS.map((g) => (
        <View key={g.title} style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
            {g.title}
          </Text>
          {g.traits.map((tr) => (
            <TraitScale
              key={tr.key}
              label={tr.label}
              value={breed.traits[tr.key]}
              max={5}
              segments={5}
              ends={tr.ends}
            />
          ))}
          {g.title === 'Lifestyle' ? (
            <TraitScale
              label="Daily exercise"
              value={exercise}
              max={EXERCISE_SCALE_MAX}
              valueLabel={exercise !== null ? `${exercise} min/day` : undefined}
              ends={['0 min', `${EXERCISE_SCALE_MAX}+ min`]}
            />
          ) : null}
        </View>
      ))}
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          Temperament
        </Text>
        {breed.temperament.length > 0 ? (
          <View style={styles.chips}>
            {breed.temperament.map((tag) => (
              <Chip key={tag} label={tag} />
            ))}
          </View>
        ) : (
          <Text style={{ color: t.textMuted }}>Not reported for this breed.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 16 },
  title: { fontSize: 16, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
