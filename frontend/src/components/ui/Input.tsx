import { forwardRef, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', error, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={`sqlnb-input ${error ? 'error' : ''} ${className}`}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
export default Input;
