import { useLocalSearchParams } from 'expo-router';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { BreedDetailScreen } from '@/features/detail/BreedDetailScreen';

export default function BreedRoute() {
  const { id } = useLocalSearchParams<'/breed/[id]'>();
  const breedId = typeof id === 'string' ? id : '';
  return (
    <ErrorBoundary feature="this breed" resetKeys={[breedId]}>
      <BreedDetailScreen id={breedId} />
    </ErrorBoundary>
  );
}
