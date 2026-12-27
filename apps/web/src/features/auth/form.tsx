import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '@/shared/api'

export type Fields = Record<string, string>
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const passwordError = (password: string) => password.length < 8 ? 'At least 8 characters' : password.length > 72 ? 'At most 72 characters' : null

interface FieldProps {
  label: string; name: string; type?: string; value: string; error?: string; hint?: ReactNode; autoComplete: string; autoFocus?: boolean
  onChange: (value: string) => void
}

export function Field({ label, name, type = 'text', value, error, hint, autoComplete, autoFocus, onChange }: FieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className={`auth-field ${error ? 'invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id} name={name} type={isPassword && visible ? 'text' : type} value={value} autoComplete={autoComplete} autoFocus={autoFocus}
          autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
          onChange={event => onChange(event.target.value)}
        />
        {isPassword && <button type="button" onClick={() => setVisible(current => !current)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
      </div>
      {error ? <small id={`${id}-error`}>{error}</small> : hint}
    </div>
  )
}

/** Shared submit flow: validate, send, then show field or form errors and focus the first bad field. */
export function useAuthForm(validate: () => Fields, send: () => Promise<void>) {
  const [errors, setErrors] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [rejections, setRejections] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)

  // Only after a rejected submit. Reacting to `errors` would steal focus while typing.
  useEffect(() => { if (rejections) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus() }, [rejections])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const found = validate()
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) { setRejections(count => count + 1); return }
    setBusy(true)
    try {
      await send()
      setBusy(false)
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {}
      setErrors(fields)
      if (!Object.keys(fields).length) setFormError(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.')
      setRejections(count => count + 1)
      setBusy(false)
    }
  }

  const clear = (name: string) => setErrors(current => { if (!current[name]) return current; const { [name]: _removed, ...rest } = current; return rest })
  return { errors, formError, busy, formRef, onSubmit, clear }
}

export function Submit({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return <button className="button primary full auth-submit" type="submit" aria-disabled={busy}>{busy ? <><LoaderCircle className="spinning" size={16} />{busyLabel}</> : <>{label}<ArrowRight size={16} /></>}</button>
}

export const FormError = ({ text }: { text: string }) => text ? <p className="auth-error" role="alert"><CircleAlert size={16} />{text}</p> : null
