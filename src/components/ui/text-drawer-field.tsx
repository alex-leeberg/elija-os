import { SmartInput, SmartTextarea } from "@/components/ui/smart-input";

/**
 * TextDrawerField — thin compatibility wrapper over `SmartInput` /
 * `SmartTextarea`.
 *
 * Historically this rendered its own bottom-anchored Vaul drawer, which the
 * on-screen keyboard covered on iOS (a `bottom: 0` fixed element resolves
 * against the layout viewport, which never shrinks for the keyboard). Editing
 * now happens in `FocusModeEditor`, a fullscreen surface anchored to the visual
 * viewport, so occlusion is structurally impossible — and desktop gets a plain
 * inline field.
 *
 * The public props are unchanged so every existing call site keeps working.
 * See `mem://design/number-and-text-drawer-fields`.
 */
export type TextDrawerFieldProps = {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  placeholder?: string;
  title?: string;
  singleLine?: boolean;
  /** Wrap long names/sentences visually while keeping one-line stored text. */
  wrapPreview?: boolean;
  autoGrow?: boolean;
  id?: string;
  autoFocus?: boolean;
  onEnter?: (value: string) => void;
  maxLength?: number;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  /** Legacy z-index escape hatch — no longer needed (the overlay is topmost). */
  elevated?: boolean;
};

export function TextDrawerField({
  className,
  triggerClassName,
  elevated: _elevated,
  singleLine,
  ...rest
}: TextDrawerFieldProps) {
  const Field = singleLine ? SmartInput : SmartTextarea;
  return (
    <Field
      {...rest}
      singleLine={singleLine}
      className={className}
      triggerClassName={triggerClassName ?? className}
    />
  );
}
