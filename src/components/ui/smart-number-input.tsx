/**
 * SmartNumberInput — adaptive numeric / time field.
 *
 * Mobile keeps the tactile wheel drawer (which never opens a keyboard);
 * desktop gets an inline typed input. Both share the `numericInput` helpers so
 * clamping is identical. `NumberDrawerField` is the same component under its
 * historical name, so existing call sites need no changes.
 */
export {
  NumberDrawerField as SmartNumberInput,
  NumberWheelField,
} from "@/components/ui/number-drawer-field";
export type { NumberFieldProps as SmartNumberInputProps } from "@/components/ui/number-field-types";
