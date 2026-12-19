import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';


import { AppColors } from '@/constants/theme';

type PickerMode = 'day' | 'month' | 'year';


interface BirthDateModalProps {
  visible: boolean;
  value: string; // DD/MM/YYYY
  title?: string;
  defaultToToday?: boolean;
  onClose: () => void;
  onConfirm: (formattedDate: string) => void;
}


const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];


function parseInitialDate(
  value: string,
  defaultToToday = false,
): { day: number; month: number; year: number } {
  const parts = value.split('/');
  if (parts.length === 3) {
    const d = Number(parts[0]);
    const m = Number(parts[1]);
    const y = Number(parts[2]);
    if (
      Number.isInteger(d) &&
      Number.isInteger(m) &&
      Number.isInteger(y) &&
      m >= 1 &&
      m <= 12 &&
      y >= 1900
    ) {
      return { day: d, month: m, year: y };
    }
  }
  if (defaultToToday) {
    const now = new Date();
    return {
      day: now.getDate(),
      month: now.getMonth() + 1,
      year: now.getFullYear(),
    };
  }
  return { day: 1, month: 12, year: 1996 };
}


function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}


function getFirstWeekdayOffset(year: number, month: number): number {
  // JS getDay(): 0 = Sunday, 1 = Monday ... 6 = Saturday -> convert to Monday-first (0..6)
  const jsDay = new Date(year, month - 1, 1).getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

/**
 * Interactive Vietnamese birth date picker bottom sheet with day, month, and year views.
 */

export function BirthDateModal({
  visible,
  value,
  title = 'Chọn ngày sinh',
  defaultToToday = false,
  onClose,
  onConfirm,
}: BirthDateModalProps) {
  const initial = useMemo(
    () => parseInitialDate(value, defaultToToday),
    [defaultToToday, value],
  );
  const [selectedDay, setSelectedDay] = useState(initial.day);
  const [selectedMonth, setSelectedMonth] = useState(initial.month);
  const [selectedYear, setSelectedYear] = useState(initial.year);
  const [mode, setMode] = useState<PickerMode>('day');

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYear; y >= 1940; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);

  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
  const safeDay = Math.min(selectedDay, daysInMonth);
  const leadingBlanks = getFirstWeekdayOffset(selectedYear, selectedMonth);

  const calendarCells = useMemo(() => {
    const cells: (number | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    return cells;
  }, [leadingBlanks, daysInMonth]);

  const handleConfirm = () => {
    const dd = String(safeDay).padStart(2, '0');
    const mm = String(selectedMonth).padStart(2, '0');
    onConfirm(`${dd}/${mm}/${selectedYear}`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.dragHandle} />

          <View style={styles.header}>
            <View style={styles.headerSpacer} />
            <Text style={styles.title}>{title}</Text>
            <Pressable
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
              onPress={onClose}
              hitSlop={8}>
              <Ionicons name="close" size={20} color={AppColors.brandBlue} />
            </Pressable>
          </View>

          <View style={styles.card}>
            {/* Month & Year switcher row */}
            <View style={styles.selectorRow}>
              <Pressable
                style={[styles.selectorPill, mode === 'month' && styles.selectorPillActive]}
                onPress={() => setMode((prev) => (prev === 'month' ? 'day' : 'month'))}>
                <Text
                  style={[
                    styles.selectorText,
                    mode === 'month' && styles.selectorTextActive,
                  ]}>
                  Tháng {selectedMonth}
                </Text>
                <Ionicons
                  name={mode === 'month' ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={mode === 'month' ? AppColors.brandBlue : AppColors.textDark}
                />
              </Pressable>

              <Pressable
                style={[styles.selectorPill, mode === 'year' && styles.selectorPillActive]}
                onPress={() => setMode((prev) => (prev === 'year' ? 'day' : 'year'))}>
                <Text
                  style={[
                    styles.selectorText,
                    mode === 'year' && styles.selectorTextActive,
                  ]}>
                  {selectedYear}
                </Text>
                <Ionicons
                  name={mode === 'year' ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={mode === 'year' ? AppColors.brandBlue : AppColors.textDark}
                />
              </Pressable>
            </View>

            {mode === 'year' && (
              <ScrollView
                style={styles.gridScroll}
                showsVerticalScrollIndicator={false}>
                <View style={styles.threeColGrid}>
                  {years.map((year) => {
                    const active = year === selectedYear;
                    return (
                      <Pressable
                        key={year}
                        style={[styles.gridItem, active && styles.gridItemActive]}
                        onPress={() => {
                          setSelectedYear(year);
                          setMode('day');
                        }}>
                        <Text
                          style={[
                            styles.gridItemText,
                            active && styles.gridItemTextActive,
                          ]}>
                          {year}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            {mode === 'month' && (
              <View style={styles.threeColGrid}>
                {months.map((month) => {
                  const active = month === selectedMonth;
                  return (
                    <Pressable
                      key={month}
                      style={[styles.gridItem, active && styles.gridItemActive]}
                      onPress={() => {
                        setSelectedMonth(month);
                        setMode('day');
                      }}>
                      <Text
                        style={[
                          styles.gridItemText,
                          active && styles.gridItemTextActive,
                        ]}>
                        Tháng {month}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {mode === 'day' && (
              <>
                <View style={styles.weekdaysRow}>
                  {WEEKDAYS.map((wd) => (
                    <Text key={wd} style={styles.weekdayLabel}>
                      {wd}
                    </Text>
                  ))}
                </View>

                <View style={styles.daysGrid}>
                  {calendarCells.map((day, idx) => {
                    if (day === null) {
                      return <View key={`blank-${idx}`} style={styles.dayCell} />;
                    }
                    const active = day === safeDay;
                    return (
                      <Pressable
                        key={day}
                        style={styles.dayCell}
                        onPress={() => setSelectedDay(day)}>
                        <View
                          style={[styles.dayCircle, active && styles.dayCircleActive]}>
                          <Text
                            style={[
                              styles.dayText,
                              active && styles.dayTextActive,
                            ]}>
                            {day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </View>

          <SafeAreaView edges={['bottom']} style={styles.footer}>
            <Pressable
              style={({ pressed }) => [styles.confirmBtn, pressed && styles.pressed]}
              onPress={handleConfirm}>
              <Text style={styles.confirmText}>Xác nhận</Text>
            </Pressable>
          </SafeAreaView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}


const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  android: {
    elevation: 2,
  },
  web: {
    boxShadow: '0px 2px 10px rgba(15, 23, 42, 0.05)',
  },
});


const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: AppColors.screenBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9CA3AF',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerSpacer: {
    width: 36,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.textDark,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 14,
  },
  selectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  selectorPillActive: {
    backgroundColor: '#E5F1FB',
  },
  selectorText: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.textDark,
  },
  selectorTextActive: {
    color: AppColors.brandBlue,
  },
  gridScroll: {
    maxHeight: 270,
  },
  threeColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItem: {
    width: '33.3333%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    marginVertical: 2,
  },
  gridItemActive: {
    backgroundColor: AppColors.brandBlue,
  },
  gridItemText: {
    fontSize: 16,
    fontWeight: '500',
    color: AppColors.textDark,
  },
  gridItemTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  weekdaysRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.textMuted,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: {
    backgroundColor: AppColors.brandBlue,
  },
  dayText: {
    fontSize: 15,
    fontWeight: '500',
    color: AppColors.textDark,
  },
  dayTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footer: {
    paddingBottom: 4,
  },
  confirmBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: AppColors.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
});
