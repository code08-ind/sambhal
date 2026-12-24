import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { Button, CoverageBars, SegmentedControl, StatusChip, TabBar, Text } from '@/ui';

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  await act(async () => {
    usePrefs.setState({ uiMode: 'standard', theme: 'system' });
  });
});

const flat = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('Text', () => {
  it('uses DM Sans in English, Anek Devanagari for a Hindi title, with 4 more line height in Hindi', async () => {
    await render(<Text variant="body">Hello</Text>);
    expect(flat(screen.getByText('Hello'))).toMatchObject({
      fontFamily: 'DMSans_400Regular',
      fontSize: 14,
      lineHeight: 20,
    });

    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    await render(<Text variant="display">चीज़ें</Text>);
    expect(flat(screen.getByText('चीज़ें'))).toMatchObject({
      fontFamily: 'AnekDevanagari_600SemiBold',
      lineHeight: 36,
      letterSpacing: 0,
    });
  });

  it('scales text in Simple Mode and uses at least weight 500', async () => {
    await act(async () => {
      usePrefs.setState({ uiMode: 'simple' });
    });
    await render(<Text variant="body">Big</Text>);
    expect(flat(screen.getByText('Big'))).toMatchObject({
      fontSize: 17,
      lineHeight: 25,
      fontFamily: 'DMSans_500Medium',
    });
  });
});

describe('Button', () => {
  it('is a labelled button that calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does nothing while disabled or loading, and says so', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Off" disabled onPress={onPress} />
        <Button label="Busy" loading onPress={onPress} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Off' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Busy' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Off' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Busy' })).toBeBusy();
  });

  it('is at least 56 tall in Simple Mode', async () => {
    await act(async () => {
      usePrefs.setState({ uiMode: 'simple' });
    });
    await render(<Button label="Small" size="S" />);
    expect(flat(screen.getByRole('button', { name: 'Small' })).minHeight).toBe(56);
  });
});

describe('StatusChip', () => {
  it('always shows the status in words', async () => {
    await render(<StatusChip status="expiring" label="20 days left" />);
    expect(screen.getByText('20 days left')).toBeOnTheScreen();
  });
});

describe('CoverageBars', () => {
  it('fills bars for the share of time left and speaks a summary', async () => {
    const label = 'Warranty: 20 days left, until 25 December 2026, 5 percent remaining.';
    await render(
      <CoverageBars share={0.055} status="expiring" size="mini" accessibilityLabel={label} />,
    );
    expect(screen.getAllByTestId('bar-filled')).toHaveLength(1);
    expect(screen.getAllByTestId('bar-empty')).toHaveLength(9);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  });

  it('shows 20 bars on the detail screen', async () => {
    await render(<CoverageBars share={0.99} status="covered" accessibilityLabel="Warranty" />);
    expect(screen.getAllByTestId('bar-filled')).toHaveLength(20);
  });
});

describe('SegmentedControl', () => {
  it('reports the chosen option and marks it checked', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        label="Filter"
        value="all"
        onChange={onChange}
        options={[
          { value: 'all', label: 'All' },
          { value: 'expiring', label: 'Expiring' },
        ]}
      />,
    );
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Expiring' }));
    expect(onChange).toHaveBeenCalledWith('expiring');
  });
});

describe('TabBar', () => {
  const routes = ['home', 'items', 'calendar', 'family'].map((name) => ({
    key: `${name}-k`,
    name,
  }));

  it('labels every tab for screen readers and shows the label only on the active one', async () => {
    const navigateToTab = jest.fn();
    const onAdd = jest.fn();
    await render(
      <TabBar
        state={{ index: 0, routes }}
        navigateToTab={navigateToTab}
        emitter={{ emit: () => ({ defaultPrevented: false }) as never }}
        onAdd={onAdd}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
    expect(screen.getByText('Home')).toBeOnTheScreen();
    expect(screen.queryByText('Items')).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'Items' }));
    expect(navigateToTab).toHaveBeenCalledWith('items-k');
    await fireEvent.press(screen.getByRole('button', { name: 'Add new bill or warranty' }));
    expect(onAdd).toHaveBeenCalled();
  });
});
