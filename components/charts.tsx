import type { ReactNode } from 'react';
import { Circle, Svg } from 'react-native-svg';
import { Text, View } from 'react-native';
import { COLORS } from '../lib/constants';
import { Card, SmallText } from './ui';

export type ChartValue = { label: string; value: number; color?: string };

const SERIES_COLORS = ['#d64545', '#e69a36', '#f0ce60', '#25865b', '#78838d', '#4368b1'];
const ringCircumference = 2 * Math.PI * 48;

export function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <View style={{ gap: 3, borderBottomWidth: 1, borderBottomColor: COLORS.line, paddingBottom: 9 }}>
        <Text style={{ color: COLORS.ink, fontSize: 15, fontWeight: '800' }}>{title}</Text>
        {subtitle ? <SmallText>{subtitle}</SmallText> : null}
      </View>
      {children}
    </Card>
  );
}

export function DonutChart({ data, centerLabel }: { data: ChartValue[]; centerLabel: string }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const visible = data.filter((item) => item.value > 0);
  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <View style={{ width: 140, height: 140 }}>
        <Svg width={140} height={140} viewBox="0 0 140 140">
          {total === 0 ? (
            <Circle cx={70} cy={70} r={48} fill="none" stroke={COLORS.line} strokeWidth={20} />
          ) : visible.map((item, index) => {
            const length = ringCircumference * item.value / total;
            const segment = (
              <Circle
                key={`${item.label}-${index}`}
                cx={70}
                cy={70}
                r={48}
                fill="none"
                stroke={item.color || SERIES_COLORS[index % SERIES_COLORS.length]}
                strokeWidth={20}
                strokeDasharray={`${length} ${ringCircumference - length}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            );
            offset += length;
            return segment;
          })}
        </Svg>
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>{total}</Text>
          <Text style={{ color: COLORS.muted, fontSize: 11 }}>{centerLabel}</Text>
        </View>
      </View>
      {data.map((item, index) => (
        <View key={`${item.label}-${index}`} style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.color || SERIES_COLORS[index % SERIES_COLORS.length] }} />
          <Text style={{ flex: 1, color: COLORS.muted, fontSize: 12 }}>{item.label}</Text>
          <Text style={{ color: COLORS.ink, fontSize: 12, fontWeight: '800' }}>{item.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function BarChart({ data }: { data: ChartValue[] }) {
  const max = Math.max(...data.map((item) => item.value), 0);
  return (
    <View style={{ gap: 11 }}>
      {data.map((item, index) => (
        <View key={`${item.label}-${index}`} style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ flex: 1, color: COLORS.muted, fontSize: 12 }}>{item.label}</Text>
            <Text style={{ color: COLORS.ink, fontSize: 12, fontWeight: '800' }}>{item.value}</Text>
          </View>
          <View style={{ height: 9, overflow: 'hidden', borderRadius: 8, backgroundColor: COLORS.canvas }}>
            <View
              style={{
                height: '100%',
                width: max ? `${Math.max(1, item.value / max * 100)}%` : '0%',
                borderRadius: 8,
                backgroundColor: item.color || SERIES_COLORS[index % SERIES_COLORS.length],
              }}
            />
          </View>
        </View>
      ))}
      {!data.length ? <SmallText>No data recorded.</SmallText> : null}
    </View>
  );
}

export function StackedBars({
  rows,
  series,
}: {
  rows: { label: string; values: number[] }[];
  series: { label: string; color: string }[];
}) {
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row) => {
        const total = row.values.reduce((sum, value) => sum + value, 0);
        return (
          <View key={row.label} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: COLORS.ink, fontSize: 12, fontWeight: '700' }}>{row.label}</Text>
              <Text style={{ color: COLORS.muted, fontSize: 12 }}>{total} total</Text>
            </View>
            <View style={{ height: 12, flexDirection: 'row', overflow: 'hidden', borderRadius: 7, backgroundColor: COLORS.canvas }}>
              {row.values.map((value, index) => (
                <View
                  key={`${row.label}-${series[index].label}`}
                  style={{
                    height: '100%',
                    width: total ? `${value / total * 100}%` : '0%',
                    backgroundColor: series[index].color,
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {row.values.map((value, index) => (
                <Text key={`${row.label}-legend-${series[index].label}`} style={{ color: COLORS.muted, fontSize: 10 }}>
                  {series[index].label}: {value}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
