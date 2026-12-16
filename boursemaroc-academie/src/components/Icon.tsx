import { Platform } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'next' | 'book' | 'chart' | 'search' | 'user' | 'back' | 'close' | 'download' | 'check' | 'flame' | 'star'
  | 'lock' | 'play' | 'medal' | 'plus' | 'minus' | 'bell' | 'shield' | 'trophy' | 'logout' | 'settings' | 'edit' | 'trash';

/** Icône décorative, ignorée par les lecteurs d'écran (props natives sur mobile, aria-hidden sur le web). */
const hidden = Platform.OS === 'web' ? ({ 'aria-hidden': true } as object) : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Icônes au trait, dessinées en SVG (pas d'emoji). */
export function Icon({ name, size = 22, color = '#0F1B2D', strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<IconName, React.ReactNode> = {
    book: <Path {...p} d="M4 19V6a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2zM8 8h6" />,
    chart: <Path {...p} d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
    search: (<><Circle {...p} cx={11} cy={11} r={7} /><Path {...p} d="M21 21l-4-4" /></>),
    user: (<><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>),
    back: <Path {...p} d="M15 18l-6-6 6-6" />,
    next: <Path {...p} d="M9 6l6 6-6 6" />,
    close: <Path {...p} d="M6 6l12 12M18 6L6 18" />,
    download: <Path {...p} d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
    check: <Path {...p} d="M5 12l5 5 9-10" />,
    flame: <Path {...p} d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5" />,
    star: <Path {...p} d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />,
    lock: (<><Rect {...p} x={5} y={11} width={14} height={10} rx={2} /><Path {...p} d="M8 11V7a4 4 0 0 1 8 0v4" /></>),
    play: <Path d="M8 5v14l11-7z" fill={color} />,
    medal: (<><Circle {...p} cx={12} cy={9} r={6} /><Path {...p} d="M8 14l-2 8 6-3 6 3-2-8" /></>),
    plus: <Path {...p} d="M12 5v14M5 12h14" />,
    minus: <Path {...p} d="M5 12h14" />,
    bell: <Path {...p} d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />,
    shield: <Path {...p} d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
    trophy: <Path {...p} d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6" />,
    logout: <Path {...p} d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
    settings: (<><Circle {...p} cx={12} cy={12} r={3} /><Path {...p} d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>),
    edit: <Path {...p} d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
    trash: <Path {...p} d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...hidden}>
      {paths[name]}
    </Svg>
  );
}
