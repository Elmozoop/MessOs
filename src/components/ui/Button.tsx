import { motion } from 'framer-motion';
import { forwardRef } from 'react';

import { cn_local } from './Card';

interface ButtonProps {
  variant?: 'default' | 'outline' | 'ghost' | 'danger';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  'aria-label'?: string;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', children, ...props }, ref) => {
    const variants = {
      default: 'bg-[var(--color-action)] text-white font-bold hover:brightness-110',
      outline:
        'border border-[var(--color-field-border)] bg-[var(--color-field)] text-[var(--color-text-primary)] hover:border-[var(--color-sage)]',
      ghost: 'text-[var(--color-text-secondary)] hover:bg-[var(--color-hover)]',
      danger: 'bg-[var(--color-decline)] text-white font-bold hover:brightness-110',
    };

    const sizes = {
      default: 'h-11 px-6 py-2 rounded-[14px]',
      sm: 'h-9 px-4 text-sm rounded-[10px]',
      lg: 'h-14 px-8 text-lg font-bold rounded-2xl',
      icon: 'h-11 w-11 flex items-center justify-center rounded-[14px]',
    };

    const motionProps = {
      whileHover: { scale: 1.02 },
      whileTap: { scale: 0.95 },
    };

    return (
      <motion.button
        {...motionProps}
        ref={ref}
        className={cn_local(
          'inline-flex cursor-pointer items-center justify-center rounded-xl font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {children}
      </motion.button>
    );
  }
);
Button.displayName = 'Button';

export { Button };
