import type { ReactNode } from 'react';
import { Chip } from '@heroui/react';

interface LabeledInputProps {
  label?: ReactNode;
  value: string | number;
  onValueChange?: (value: string) => void;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  className?: string;
  description?: ReactNode;
  isInvalid?: boolean;
  errorMessage?: ReactNode;
  maxLength?: number;
  onBlur?: () => void;
  endContent?: ReactNode;
  'aria-label'?: string;
  inputClassName?: string;
}
export function LabeledInput({ label, value, onValueChange, isDisabled, isReadOnly, size = 'md', type = 'text', min, max, step, placeholder, className, description, isInvalid, errorMessage, maxLength, onBlur, endContent, 'aria-label': ariaLabel, inputClassName }: LabeledInputProps) {
  return <label className={`flex min-w-0 flex-1 flex-col gap-1 text-xs ${className ?? ''}`}>
    {label && <span>{label}</span>}
    <span className="flex items-center gap-1"><input className={`min-w-0 w-full rounded-lg border border-border bg-surface text-sm focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 ${size === 'sm' ? 'px-2 py-1.5' : size === 'lg' ? 'px-3 py-3' : 'px-3 py-2'} ${inputClassName ?? ""}`} type={type}
      value={value} onChange={event => onValueChange?.(event.target.value)} disabled={isDisabled}
      readOnly={isReadOnly} min={min} max={max} step={step} placeholder={placeholder} aria-invalid={isInvalid} aria-label={ariaLabel} maxLength={maxLength} onBlur={onBlur} />{endContent}</span>
    {description && <span className="text-muted">{description}</span>}
    {errorMessage && <span className="text-danger">{errorMessage}</span>}
  </label>;
}
export function ToggleField({ isSelected, onValueChange, isDisabled, children, 'aria-label': ariaLabel }: { isSelected: boolean; onValueChange: (value: boolean) => void; isDisabled?: boolean; size?: 'sm' | 'md' | 'lg'; children?: ReactNode; 'aria-label'?: string }) {
  return <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" role="switch" checked={isSelected} onChange={event => onValueChange(event.target.checked)} disabled={isDisabled} aria-label={ariaLabel} />{children}</label>;
}
export function StatusChip({ children, color = 'default' }: { children: ReactNode; color?: 'success' | 'warning' | 'danger' | 'default'; size?: 'sm' | 'md' | 'lg'; variant?: string }) {
  return <Chip size="sm" variant="soft" color={color}><Chip.Label>{children}</Chip.Label></Chip>;
}
