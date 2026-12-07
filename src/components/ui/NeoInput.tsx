/**
 * MIGRATION SHIMS - temporary aliases over the new input components
 * (src/components/ui/inputs.tsx). Must be gone by the end of the overhaul.
 */

import React from 'react';

import { FieldLabel, TextField } from '@/components/ui/inputs';
import { Slider } from '@/components/ui/Slider';

export interface NeoInputProps extends Omit<React.ComponentProps<typeof TextField>, 'label'> {
  label?: string;
}

/** Old label-less input; renders without a visible label. */
export function NeoInput({ label, ...rest }: NeoInputProps) {
  return <TextField label={label ?? ''} {...rest} />;
}

/** Old field label. */
export function NeoFieldLabel({ text }: { text: string }) {
  return <FieldLabel text={text} />;
}

export interface NeoSliderProps {
  value: number;
  onChange: (value: number) => void;
  label: string;
  disabled?: boolean;
}

export function NeoSlider(props: NeoSliderProps) {
  return <Slider {...props} />;
}
