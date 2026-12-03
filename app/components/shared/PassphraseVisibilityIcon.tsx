import React from 'react';
import Svg, {Circle, Path} from 'react-native-svg';

type Props = {
  visible: boolean;
  color: string;
};

export default function PassphraseVisibilityIcon({visible, color}: Props) {
  return <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false}>
    <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
      fill="none" stroke={color} strokeWidth={2} />
    <Circle cx={12} cy={12} r={3} fill="none" stroke={color} strokeWidth={2} />
    {visible && <Path d="m3 3 18 18" stroke={color} strokeWidth={2} />}
  </Svg>;
}
