'use client';
import { InputHTMLAttributes, useState } from 'react';
import { Field, Icon, ICONS } from './kit';

export default function PasswordField(props: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      {...props}
      icon="lock"
      type={shown ? 'text' : 'password'}
      trailing={
        <button type="button" className="c-icon-btn" style={{ width: 32, height: 32 }} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(v => !v)}>
          <Icon paths={shown ? ICONS.eyeOff : ICONS.eye} size={18} />
        </button>
      }
    />
  );
}
