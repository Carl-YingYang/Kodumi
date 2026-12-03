import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { CompanionId, SpriteState } from '@/types';
import { AnimatedSprite } from './AnimatedSprite';
import { PixelParticles } from './PixelParticles';

export interface CharacterStageProps {
  companion: CompanionId;
  state?: SpriteState;
  size?: 'md' | 'lg' | 'hero';
  /** Increment to fire a sparkle burst. */
  burstKey?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * A companion on stage: sprite plus optional sparkle particles layered on top.
 */
export function CharacterStage({
  companion,
  state = 'idle',
  size = 'md',
  burstKey = 0,
  onPress,
  style,
}: CharacterStageProps) {
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      <AnimatedSprite
        companion={companion}
        state={state}
        size={size}
        float={state === 'idle'}
        onPress={onPress}
      />
      <PixelParticles
        burst={burstKey}
        spread={size === 'hero' ? 120 : 76}
        size={size === 'hero' ? 26 : 18}
        count={size === 'hero' ? 12 : 8}
      />
    </View>
  );
}
