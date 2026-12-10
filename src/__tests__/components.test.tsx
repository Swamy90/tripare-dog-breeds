import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { SyncBanner, bannerModel, type BannerInput } from '@/components/SyncBanner';
import { formatRelativeTime } from '@/domain/format';
import { TraitScale } from '@/features/detail/TraitScale';

const HOUR = 3_600_000;
const base: BannerInput = {
  phase: 'success',
  isOnline: true,
  lastSyncedAt: 0,
  message: null,
  progress: null,
  hasData: true,
  isStale: false,
  now: 2 * HOUR,
};

describe('bannerModel', () => {
  it('is hidden when online and fresh', () => {
    expect(bannerModel(base)).toBeNull();
  });
  it('offline with cache shows data age', () => {
    expect(bannerModel({ ...base, isOnline: false })).toEqual({
      tone: 'warning',
      text: "You're offline · Showing cached data (synced 2 hours ago)",
    });
  });
  it('offline without cache is an error', () => {
    expect(bannerModel({ ...base, isOnline: false, hasData: false })?.tone).toBe('error');
  });
  it('shows sync progress', () => {
    expect(bannerModel({ ...base, phase: 'syncing', progress: { done: 3, total: 6 } })?.text).toBe(
      'Syncing breeds · page 3/6',
    );
  });
  it('partial failure offers retry', () => {
    expect(bannerModel({ ...base, phase: 'partial', message: 'x' })).toEqual({
      tone: 'warning',
      text: 'x',
      action: 'retry',
    });
  });
  it('error with cache shows cached-data banner', () => {
    expect(bannerModel({ ...base, phase: 'error' })?.text).toMatch(/Couldn't refresh · Showing cached data/);
  });
});

describe('formatRelativeTime', () => {
  it('formats minutes, hours and days', () => {
    expect(formatRelativeTime(0, 30_000)).toBe('just now');
    expect(formatRelativeTime(0, 5 * 60_000)).toBe('5 min ago');
    expect(formatRelativeTime(0, HOUR)).toBe('1 hour ago');
    expect(formatRelativeTime(0, 50 * HOUR)).toBe('2 days ago');
  });
});

describe('<SyncBanner />', () => {
  it('renders text and calls retry', async () => {
    const onRetry = jest.fn();
    await render(<SyncBanner model={{ tone: 'error', text: 'Boom', action: 'retry' }} onRetry={onRetry} />);
    expect(screen.getByText('Boom')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Retry sync'));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('<TraitScale />', () => {
  it('exposes the score to screen readers', async () => {
    await render(<TraitScale label="Energy" value={4} max={5} segments={5} />);
    const bar = screen.getByLabelText('Energy');
    expect(bar.props.accessibilityValue).toMatchObject({ min: 0, max: 5, now: 4 });
    expect(screen.getByText('4/5')).toBeTruthy();
  });
  it('shows "Not reported" for missing scores', async () => {
    await render(<TraitScale label="Energy" value={null} max={5} segments={5} />);
    expect(screen.getByText('Not reported')).toBeTruthy();
  });
});

describe('<ErrorBoundary />', () => {
  it('contains a crash and recovers on retry', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) throw new Error('bad record');
      return <Text>recovered</Text>;
    }
    await render(
      <ErrorBoundary feature="the list">
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong showing the list.')).toBeTruthy();
    shouldThrow = false;
    await fireEvent.press(screen.getByText('Try again'));
    expect(screen.getByText('recovered')).toBeTruthy();
  });
});
