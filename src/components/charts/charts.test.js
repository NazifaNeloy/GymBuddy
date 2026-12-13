import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { OneRepMaxChart } from './OneRepMaxChart';
import { VolumeChart } from './VolumeChart';

// The chart library starts an animation timer on mount; keep it from outliving the test.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const weeks = [
  { weekStart: '2026-11-23', volumeKg: 1250.5, workoutCount: 2 },
  { weekStart: '2026-11-30', volumeKg: 0, workoutCount: 0 },
  { weekStart: '2026-12-07', volumeKg: 900, workoutCount: 1 },
];
const points = [
  { date: '2026-12-01', e1rmKg: 80 },
  { date: '2026-12-04', e1rmKg: 85 },
  { date: '2026-12-08', e1rmKg: 82.5 },
];

async function renderChart(element, testID) {
  await render(<ThemeProvider>{element}</ThemeProvider>);
  // Jest has no layout pass: give the plot its width, as the device would.
  await fireEvent(screen.getByTestId(`${testID}-plot`), 'layout', { nativeEvent: { layout: { width: 320 } } });
}

describe('VolumeChart', () => {
  it('reads out the current week, then the week whose bar is tapped', async () => {
    await renderChart(<VolumeChart data={weeks} />, 'volume-chart');
    expect(screen.getByTestId('volume-chart-value')).toHaveTextContent('900 kg');
    expect(screen.getByTestId('volume-chart-detail')).toHaveTextContent('This week · 1 workout');

    await fireEvent.press(screen.getByTestId('volume-chart-point-0'));
    expect(screen.getByTestId('volume-chart-value')).toHaveTextContent('1,251 kg');
    expect(screen.getByTestId('volume-chart-detail')).toHaveTextContent('Week of 23 Nov · 2 workouts');
  });

  it('lets an empty week be selected too, although it has no bar', async () => {
    await renderChart(<VolumeChart data={weeks} />, 'volume-chart');
    await fireEvent.press(screen.getByLabelText('Week of 30 Nov, 0 kg'));
    expect(screen.getByTestId('volume-chart-value')).toHaveTextContent('0 kg');
    expect(screen.getByTestId('volume-chart-detail')).toHaveTextContent('Week of 30 Nov · 0 workouts');
  });

  it('offers the same data as a table, newest first', async () => {
    await renderChart(<VolumeChart data={weeks} />, 'volume-chart');
    await fireEvent.press(screen.getByText('Show numbers'));
    const rows = within(screen.getByTestId('volume-chart-table'))
      .getAllByLabelText(/:/)
      .map((r) => r.props.accessibilityLabel);
    expect(rows).toEqual([
      'This week · 1 workout: 900 kg',
      'Week of 30 Nov · 0 workouts: 0 kg',
      'Week of 23 Nov · 2 workouts: 1,251 kg',
    ]);
  });

  it('describes the chart to screen readers', async () => {
    await renderChart(<VolumeChart data={weeks} />, 'volume-chart');
    expect(screen.getByTestId('volume-chart-image').props.accessibilityLabel).toMatch(/This week 900 kg\. Highest week 1,251 kg/);
  });
});

describe('OneRepMaxChart', () => {
  it('starts at the latest day and shows the change since the first', async () => {
    await renderChart(<OneRepMaxChart points={points} />, 'e1rm-chart');
    expect(screen.getByTestId('e1rm-chart-value')).toHaveTextContent('82.5 kg');
    expect(screen.getByTestId('e1rm-chart-detail')).toHaveTextContent('8 Dec 2026 · +2.5 kg since 1 Dec');

    await fireEvent.press(screen.getByTestId('e1rm-chart-point-0'));
    expect(screen.getByTestId('e1rm-chart-value')).toHaveTextContent('80 kg');
    expect(screen.getByTestId('e1rm-chart-detail')).toHaveTextContent('1 Dec 2026');
  });

  it('renders a single day without a trend', async () => {
    await renderChart(<OneRepMaxChart points={points.slice(0, 1)} />, 'e1rm-chart');
    expect(screen.getByTestId('e1rm-chart-detail')).toHaveTextContent('1 Dec 2026');
    expect(screen.getByText('Train this exercise again to see a trend')).toBeTruthy();
  });

  it('keeps only the latest 10 days', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, e1rmKg: 60 + i }));
    await renderChart(<OneRepMaxChart points={many} />, 'e1rm-chart');
    expect(screen.getByTestId('e1rm-chart-detail')).toHaveTextContent('20 Nov 2026 · +9 kg since 11 Nov');
  });
});
