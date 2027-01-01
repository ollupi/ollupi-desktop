import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from './cn'

// A field is a soft well with no outline (DESIGN.md §0, stone and moss),
// tinted from the ink so it reads on the sheet and on a stone card alike;
// focus rings it in moss. Inside an invalid Field the ring is the
// danger's.
const field =
  'w-full rounded-lg border-0 bg-selected px-3.5 text-ui text-fg placeholder:text-fg-muted transition-shadow duration-100 ease-standard ' +
  'focus:ring-3 focus:ring-focus focus:outline-none disabled:opacity-50 ' +
  'group-data-invalid/field:ring-2 group-data-invalid/field:ring-danger'

/** md beside other controls; lg in dialogs, matching their lg buttons. */
type FieldSize = 'md' | 'lg'
const heights: Record<FieldSize, string> = { md: 'h-8', lg: 'h-10' }

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: FieldSize
  ref?: Ref<HTMLInputElement>
}

export function Input({ size = 'md', className, ...rest }: InputProps) {
  return <input className={cn(field, heights[size], className)} {...rest} />
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: FieldSize
}

export function Select({ size = 'md', className, children, ...rest }: SelectProps) {
  return (
    <select className={cn(field, heights[size], 'pr-8', className)} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, 'field-sizing-content min-h-[3.5lh] rounded-2xl py-2.5', className)} {...rest} />
}

export interface AutoTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  maxRows?: number
  ref?: Ref<HTMLTextAreaElement>
}

/** A borderless textarea that grows with its content up to maxRows
 * (CSS field-sizing, so there is no measuring). */
export function AutoTextarea({ maxRows = 12, className, style, ...rest }: AutoTextareaProps) {
  return (
    <textarea
      rows={1}
      style={{ maxHeight: `${maxRows}lh`, ...style }}
      className={cn(
        'field-sizing-content w-full resize-none bg-transparent text-body text-fg placeholder:text-fg-subtle focus:outline-none',
        className,
      )}
      {...rest}
    />
  )
}

export interface FieldProps {
  label: string
  hint?: ReactNode
  /** Replaces the hint and marks the control invalid. */
  error?: ReactNode
  children: ReactNode
}

export function Field({ label, hint, error, children }: FieldProps) {
  return (
    <label className="group/field flex flex-col gap-1.5" data-invalid={error ? '' : undefined}>
      <span className="text-ui font-medium text-fg">{label}</span>
      <span className="flex flex-col gap-1">
        {children}
        {error ? <span className="text-small text-danger">{error}</span> : hint && <span className="text-small text-fg-subtle">{hint}</span>}
      </span>
    </label>
  )
}

export interface SwitchProps {
  checked: boolean
  onChange(checked: boolean): void
  label: string
  disabled?: boolean
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'wolf-switch inline-flex h-6 w-11 shrink-0 overflow-hidden rounded-full transition-colors duration-160 ease-standard motion-reduce:transition-none disabled:opacity-50',
        'focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
        // On is moss, the action's colour; the ochre signal is only for what needs the person.
        checked ? 'bg-ink' : 'bg-line-strong',
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 44 24" className="pointer-events-none size-full">
        <g className="switch-companion">
          <circle cx="12" cy="12" r="10" className="fill-knob" />
          {/* A small-scale version of the Dock icon, with the same left and right eyes. */}
          <g transform="rotate(8 12 12)" fill="#1B172C">
            <path d="M5.5 18.8C6.9 15 4.1 14 5 10C5.5 8 5.1 4.8 6.6 4.6C8.3 4.3 9.4 7.3 11.5 7.3S15 4.3 16.7 4.5C18.4 4.7 17.8 8.8 18.6 11.2Q19.8 15 16 18Z" />
            <WolfEye side="left" />
            <WolfEye side="right" />
            <ellipse cx="12.4" cy="14" rx="1" ry=".72" fill="#E7C3B2" />
          </g>
          <g transform="rotate(-5 12 12)" fill="#29223E">
            <path d="M3.34 17H20.66A10 10 0 0 1 3.34 17" fill="#FFDAB1" />
            <rect x="5" y="15.5" width="4.6" height="4" rx="1.8" />
            <rect x="14.4" y="15.5" width="4.6" height="4" rx="1.8" />
          </g>
        </g>
        <g className="switch-quilt">
          <path d="M17 0Q13.5 12 17 24H44V0Z" fill="color-mix(in srgb, var(--ol-knob) 75%, currentColor)" />
          <path d="M20 0Q16 12 20 24H44V0Z" fill="currentColor" />
        </g>
      </svg>
    </button>
  )
}

function WolfEye({ side }: { side: 'left' | 'right' }) {
  const left = side === 'left'
  return (
    <g
      className={left ? 'switch-peek' : undefined}
      transform={`translate(${left ? 9.3 : 14.7} 11.4)`}
      color={left ? '#F2C06B' : '#72C5FF'}
    >
      <path className="switch-lid" d="M-1.6 0Q0 1.6 1.6 0" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" fill="none" />
      <g className="switch-eye">
        <circle r="2.1" fill="currentColor" />
        <circle cx=".25" cy="-.2" r="1.1" />
        <circle cx=".65" cy="-.7" r=".36" fill="white" />
      </g>
    </g>
  )
}

export interface CheckboxProps {
  checked: boolean
  onChange(checked: boolean): void
  /** Beside the box; a click on it toggles too. */
  children: ReactNode
  disabled?: boolean
  className?: string
}

/** For a form saved as a whole; a setting that applies at once is a Switch. */
export function Checkbox({ checked, onChange, children, disabled, className }: CheckboxProps) {
  return (
    <label className={cn('flex min-w-0 items-center gap-2 text-ui text-fg has-disabled:opacity-50', className)}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-3.5 shrink-0 accent-ink focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      />
      {children}
    </label>
  )
}
