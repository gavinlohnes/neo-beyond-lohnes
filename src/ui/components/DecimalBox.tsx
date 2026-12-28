import type { InputHTMLAttributes } from "react";

type BoxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange">;

/**
 * P-TIME's decimal box (sprint rule S6): FP-M4's amount box, shared. The phone's decimal pad, any number of decimals
 * (step "any"), never below 0 unless a screen says so, and a tap selects the number so typing replaces it. `value`
 * and `onChange` speak the text, as the number inputs did; each screen still checks the range it allows.
 */
export function DecimalBox({ value, onChange, className = "input", min = 0, step = "any", onFocus, ...rest }: BoxProps & {
  value: string | number;
  onChange: (text: string) => void;
}) {
  return <input {...rest} type="number" inputMode="decimal" min={min} step={step} className={className} value={value}
    onFocus={(event) => { event.currentTarget.select(); onFocus?.(event); }}
    onChange={(event) => onChange(event.target.value)} />;
}
