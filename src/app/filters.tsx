import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FilterScreen } from '@/features/filters/FilterScreen';

export default function FiltersRoute() {
  return (
    <ErrorBoundary feature="filters">
      <FilterScreen />
    </ErrorBoundary>
  );
}
