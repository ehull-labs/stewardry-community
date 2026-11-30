import {
  FormGroup,
  InputGroup,
  InputGroupProps,
  Intent,
} from '@blueprintjs/core';
import { Form, useField, useFormikContext } from 'formik';
import { InputHTMLAttributes, ReactNode, useEffect, useRef } from 'react';

/** Field labels and errors stay connected for keyboard and screen-reader users. */
export function AuthField({
  name,
  label,
  ...props
}: InputGroupProps &
  Pick<
    InputHTMLAttributes<HTMLInputElement>,
    'autoComplete' | 'autoCapitalize' | 'autoFocus' | 'inputMode' | 'spellCheck'
  > & { name: string; label: ReactNode }) {
  const [field, meta] = useField<string>(name);
  const error = meta.touched && meta.error;
  const id = `auth-${name}`;
  return (
    <FormGroup
      label={label}
      labelFor={id}
      intent={error ? Intent.DANGER : undefined}
      helperText={
        error ? (
          <span id={`${id}-error`} role="alert">
            {meta.error}
          </span>
        ) : undefined
      }
    >
      <InputGroup
        {...field}
        {...props}
        id={id}
        large
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    </FormGroup>
  );
}

export function AuthForm({ children }: { children: ReactNode }) {
  const { submitCount, isSubmitting, isValidating } = useFormikContext();
  const form = useRef<HTMLFormElement>(null);
  const focusedSubmission = useRef(0);
  useEffect(() => {
    if (
      submitCount > focusedSubmission.current &&
      !isSubmitting &&
      !isValidating
    ) {
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
      focusedSubmission.current = submitCount;
    }
  }, [submitCount, isSubmitting, isValidating]);
  return (
    <Form ref={form} noValidate>
      {children}
    </Form>
  );
}
