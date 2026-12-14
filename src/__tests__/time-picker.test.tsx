import React, { useState } from 'react';
import { Platform, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import DateTimePicker from '../datetime-picker';
import type { Numerals, PickerOption } from '../types';
import 'dayjs/locale/ja';

// Hour, minute and (12-hour only) period wheels, in render order.
const findWheels = () =>
  screen.UNSAFE_root.findAll(
    (node) =>
      typeof node.type !== 'string' &&
      Array.isArray(node.props.options) &&
      typeof node.props.onChange === 'function',
    { deep: false }
  );

// Renders the time view and returns its wheels (hour, minute, optional period).
const renderTimePicker = (
  date: Date,
  use12Hours: boolean,
  numerals?: Numerals
) => {
  const onChange = jest.fn();
  render(
    <DateTimePicker
      mode="single"
      date={date}
      timePicker
      initialView="time"
      use12Hours={use12Hours}
      numerals={numerals}
      onChange={onChange}
    />
  );
  const wheels = findWheels();
  const [hourWheel, , periodWheel] = wheels;
  const lastHour = () => onChange.mock.calls.at(-1)[0].date.getHours();
  return { wheels, hourWheel: hourWheel!, periodWheel, onChange, lastHour };
};

const values = (wheel: ReactTestInstance) =>
  wheel.props.options.map((o: PickerOption) => o.value);

// Labels the wheel passes to its items, in list order.
const labels = (wheel: ReactTestInstance) =>
  wheel.props.options.map((o: PickerOption) => o.text);

// Labels actually rendered on screen. The wheel is a virtualized FlatList, so
// only a window around the selected item is rendered; blank padding rows are
// dropped.
const renderedLabels = (wheel: ReactTestInstance) =>
  wheel
    .findAllByType(Text)
    .map((t) => t.props.children)
    .filter((c) => c != null);

// Fixed day: 19 March 2024, local time, so no time-zone dependence.
const at = (hour: number, minute = 30) => new Date(2024, 2, 19, hour, minute);

// Selects `picked` on the hour wheel and returns the date passed to onChange.
const pickHour = (start: Date, use12Hours: boolean, picked: number) => {
  const { hourWheel, onChange } = renderTimePicker(start, use12Hours);
  act(() => hourWheel.props.onChange(picked));
  expect(onChange).toHaveBeenCalledTimes(1);
  return onChange.mock.calls[0][0].date as Date;
};

const HOURS_12 = [
  '12',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
];
const HOURS_24 = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, '0')
);

describe('ISSUE #217 REGRESSION', () => {
  test('TEST 1 - 12-hour wheel lists hours as 12, 01, 02 ... 11', () => {
    // Midnight puts the hour wheel at the top of its list.
    const { hourWheel } = renderTimePicker(at(0), true);
    expect(values(hourWheel)).toEqual([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(labels(hourWheel)).toEqual(HOURS_12);
    const shown = renderedLabels(hourWheel);
    expect(shown.length).toBeGreaterThanOrEqual(3);
    expect(shown).toEqual(HOURS_12.slice(0, shown.length));
  });

  test('TEST 2 - 12 AM: selecting 12 while AM gives hour 0', () => {
    const date = pickHour(at(9), true, 12);
    expect(date.getHours()).toBe(0);
    expect(date.getMinutes()).toBe(30);
    expect(date.getDate()).toBe(19);
  });

  test('TEST 3 - 12 PM: selecting 12 while PM gives hour 12', () => {
    const date = pickHour(at(15), true, 12);
    expect(date.getHours()).toBe(12);
    expect(date.getMinutes()).toBe(30);
    expect(date.getDate()).toBe(19);
  });

  test('TEST 4 - 1 PM: selecting 1 while PM gives hour 13', () => {
    const date = pickHour(at(15), true, 1);
    expect(date.getHours()).toBe(13);
    expect(date.getMinutes()).toBe(30);
    expect(date.getDate()).toBe(19);
  });

  test('TEST 5 - 11 PM: selecting 11 while PM gives hour 23', () => {
    const date = pickHour(at(15), true, 11);
    expect(date.getHours()).toBe(23);
    expect(date.getMinutes()).toBe(30);
    expect(date.getDate()).toBe(19);
  });

  test('TEST 6 - 24-hour wheel lists 00 ... 23 and keeps picked hours', () => {
    const { wheels, hourWheel } = renderTimePicker(at(0), false);
    expect(values(hourWheel)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    expect(labels(hourWheel)).toEqual(HOURS_24);
    const shown = renderedLabels(hourWheel);
    expect(shown.length).toBeGreaterThanOrEqual(3);
    expect(shown).toEqual(HOURS_24.slice(0, shown.length));
    expect(wheels).toHaveLength(2); // hour + minute, no AM/PM wheel

    // Start in the afternoon: no 12-hour offset may be applied.
    const picks = [0, 1, 11, 12, 13, 23];
    const afternoon = renderTimePicker(at(15), false);
    picks.forEach((h) => act(() => afternoon.hourWheel.props.onChange(h)));
    const dates: Date[] = afternoon.onChange.mock.calls.map((c) => c[0].date);
    expect(dates.map((d) => d.getHours())).toEqual(picks);
    expect(dates.map((d) => d.getMinutes())).toEqual(picks.map(() => 30));
  });
});

describe('TIME PICKER (12-hour)', () => {
  test('keeps localized numerals with 12 first', () => {
    const { hourWheel } = renderTimePicker(
      new Date(2024, 2, 19, 9, 30),
      true,
      'arab'
    );
    expect(values(hourWheel)[0]).toBe(12);
    expect(hourWheel.props.options[0].text).toBe('١٢');
    expect(hourWheel.props.options[1].text).toBe('٠١');
  });

  test.each([
    [0, 'AM'], // midnight
    [12, 'PM'], // noon
  ])('shows hour %i as 12 %s', (hour, period) => {
    const { hourWheel, periodWheel } = renderTimePicker(
      new Date(2024, 2, 19, hour, 30),
      true
    );
    expect(hourWheel.props.value).toBe(12);
    expect(periodWheel!.props.value).toBe(period);
  });

  test('controlled: chained period and hour changes stay consistent', () => {
    const hours: number[] = [];
    const Controlled = () => {
      const [date, setDate] = useState(new Date(2024, 2, 19, 9, 30));
      return (
        <DateTimePicker
          mode="single"
          date={date}
          timePicker
          initialView="time"
          use12Hours
          onChange={({ date: d }) => {
            hours.push((d as Date).getHours());
            setDate(d as Date);
          }}
        />
      );
    };
    render(<Controlled />);
    const wheel = (i: number) => findWheels()[i]!;
    act(() => wheel(2).props.onChange('PM')); // 9 AM -> 9 PM
    act(() => wheel(0).props.onChange(12)); // -> 12 PM
    act(() => wheel(2).props.onChange('AM')); // -> 12 AM
    act(() => wheel(0).props.onChange(1)); // -> 1 AM
    expect(hours).toEqual([21, 12, 0, 1]);
    expect(wheel(0).props.value).toBe(1);
    expect(wheel(2).props.value).toBe('AM');
  });

  test.each([
    [1, 1],
    [11, 11],
  ])('AM: selecting %i gives hour %i', (picked, expected) => {
    const { hourWheel, onChange, lastHour } = renderTimePicker(
      new Date(2024, 2, 19, 9, 30),
      true
    );
    act(() => hourWheel.props.onChange(picked));
    expect(lastHour()).toBe(expected);
    expect(onChange.mock.calls.at(-1)[0].date.getMinutes()).toBe(30);
  });

  test.each([
    [0, 'PM', 12], // 12 AM -> 12 PM
    [12, 'AM', 0], // 12 PM -> 12 AM
    [9, 'PM', 21],
    [21, 'AM', 9],
  ])('switching hour %i to %s gives hour %i', (start, period, expected) => {
    const { periodWheel, lastHour } = renderTimePicker(
      new Date(2024, 2, 19, start, 30),
      true
    );
    act(() => periodWheel!.props.onChange(period));
    expect(lastHour()).toBe(expected);
  });
});

describe('TIME PICKER (localized AM/PM, web)', () => {
  const nativeOS = Platform.OS;
  const setOS = (os: string) =>
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

  // The web wheels don't use WheelPicker, so they don't hit the separate crash
  // that localized AM/PM strings cause on native.
  beforeEach(() => setOS('web'));
  afterEach(() => setOS(nativeOS));

  test.each([
    [9, 12, 0], // 午前 12 -> 00
    [15, 12, 12], // 午後 12 -> 12
    [15, 1, 13], // 午後 1 -> 13
  ])(
    'ja: starting at %i:30, selecting %i gives hour %i',
    (start, picked, want) => {
      const onChange = jest.fn();
      render(
        <DateTimePicker
          mode="single"
          locale="ja"
          date={at(start)}
          timePicker
          initialView="time"
          use12Hours
          onChange={onChange}
        />
      );
      // Web wheels: hour, minute; their props are `items` and `setValue`.
      const [hourWheel] = screen.UNSAFE_root.findAll(
        (node) =>
          typeof node.type !== 'string' &&
          Array.isArray(node.props.items) &&
          typeof node.props.setValue === 'function',
        { deep: false }
      );
      act(() => hourWheel!.props.setValue(picked));
      const date: Date = onChange.mock.calls.at(-1)[0].date;
      expect(date.getHours()).toBe(want);
      expect(date.getMinutes()).toBe(30);
    }
  );
});

describe('TIME PICKER (scroll events)', () => {
  // shortcut: assumes the 44px row height wheel-native.tsx passes to
  // WheelPicker; update ROW if that changes.
  const ROW = 44;

  // The hour wheel's scroll view, where the scroll events are delivered.
  const hourScroll = () =>
    findWheels()[0]!.findAll(
      (node) =>
        typeof node.type === 'string' &&
        typeof node.props.onMomentumScrollEnd === 'function'
    )[0]!;

  const scrollEvent = (index: number) => ({
    nativeEvent: { contentOffset: { y: index * ROW } },
  });

  test('flick to the first entry (12) while AM gives hour 0', () => {
    const { onChange } = renderTimePicker(at(9), true);
    act(() => fireEvent(hourScroll(), 'momentumScrollEnd', scrollEvent(0)));
    const date: Date = onChange.mock.calls.at(-1)[0].date;
    expect(date.getHours()).toBe(0);
    expect(date.getMinutes()).toBe(30);
  });

  test('flick to the last entry (11) while PM gives hour 23', () => {
    const { onChange } = renderTimePicker(at(15), true);
    act(() => fireEvent(hourScroll(), 'momentumScrollEnd', scrollEvent(11)));
    const date: Date = onChange.mock.calls.at(-1)[0].date;
    expect(date.getHours()).toBe(23);
    expect(date.getMinutes()).toBe(30);
  });

  test('slow drag to the first entry (12) while PM gives hour 12', () => {
    jest.useFakeTimers();
    try {
      const { onChange } = renderTimePicker(at(15), true);
      // A slow drag has no momentum: the wheel commits after a 50ms timer.
      act(() => {
        fireEvent(hourScroll(), 'scrollEndDrag', scrollEvent(0));
        jest.advanceTimersByTime(60);
      });
      expect(onChange).toHaveBeenCalledTimes(1);
      const date: Date = onChange.mock.calls[0][0].date;
      expect(date.getHours()).toBe(12);
      expect(date.getMinutes()).toBe(30);
    } finally {
      jest.useRealTimers();
    }
  });
});
