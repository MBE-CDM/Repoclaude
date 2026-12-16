import { View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

/** Courbe simple d'une série de cours. `support` trace une ligne horizontale pédagogique. */
export function Sparkline({ data, width, height, color, support, supportColor = '#8A97AB', label }: {
  data: number[]; width: number; height: number; color: string; support?: number; supportColor?: string; label: string;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data, support ?? Infinity);
  const max = Math.max(...data, support ?? -Infinity);
  const span = max - min || 1;
  const x = (i: number) => (i / (data.length - 1)) * width;
  const y = (v: number) => height - 6 - ((v - min) / span) * (height - 12);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height }}>
    <Svg width={width} height={height}>
      {support !== undefined && (
        <>
          <Line x1={0} x2={width} y1={y(support)} y2={y(support)} stroke={supportColor} strokeDasharray="5 4" />
          <SvgText x={4} y={y(support) - 4} fontSize={10} fontFamily="Inter_500Medium, Inter, sans-serif" fill={supportColor}>Support {support.toFixed(0)}</SvgText>
        </>
      )}
      <Path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
    </Svg>
    </View>
  );
}
