/**
 * MIGRATION SHIM - old NeoButton API over the new core Button.
 * Must be replaced by direct `Button` usage and deleted at the end.
 */

import { Button } from '@/components/ui/core';

export interface NeoButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "mint" | "lavender" | "yellow" | "coral";
  icon?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "sm" | "md" | "lg";
  style?: object;
}

type IoniconName = Parameters<typeof Button>[0] extends never ? never : any;

export function NeoButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled = false,
  fullWidth = false,
  size = "md",
  style,
}: NeoButtonProps) {
  const mapped: "primary" | "secondary" | "danger" =
    variant === "coral" ? "danger" : variant === "primary" ? "primary" : "secondary";
  return (
    <Button
      label={label}
      onPress={onPress}
      variant={mapped}
      icon={icon as IoniconName}
      disabled={disabled}
      fullWidth={fullWidth}
      size={size}
      style={style as never}
    />
  );
}
