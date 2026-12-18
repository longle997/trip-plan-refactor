import { cloneElement, useId } from 'react'
import { Field, FieldLabel } from './ui/field'

export function PilotField({ label, required, optional, children }) {
  const id = useId()
  return <Field className="field pilot-field">
    <FieldLabel htmlFor={id}>
      {label}
      {required ? <span className="field-required" aria-hidden="true"> *</span> : optional ? <span className="field-optional"> · tuỳ chọn</span> : null}
    </FieldLabel>
    {cloneElement(children, { id })}
  </Field>
}
