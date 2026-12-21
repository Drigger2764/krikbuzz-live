import { AnimatePresence, motion } from 'motion/react';
import { DURATION, EASE_OUT, useReducedMotionPref } from '../motion/tokens';

interface OdometerProps {
  value: string | number;
  className?: string;
}

/**
 * Odometer-style rolling number display.
 * Each character slot keys on its value so ONLY changed digits animate vertically.
 */
export function Odometer({ value, className }: OdometerProps) {
  const reduced = useReducedMotionPref();
  const str = String(value);
  const chars = str.split('');

  return (
    <span
      className={className}
      aria-label={str}
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {chars.map((ch, idx) => {
        // Key slot from the right so inserting a new hundreds digit doesn't re-roll ones/tens.
        const slotFromRight = chars.length - 1 - idx;
        const isDigit = /\d/.test(ch);
        if (!isDigit) {
          return (
            <span key={`sep-${slotFromRight}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        return (
          <span
            key={`slot-${slotFromRight}`}
            aria-hidden="true"
            style={{
              position: 'relative',
              display: 'inline-block',
              overflow: 'hidden',
              height: '1.02em',
              lineHeight: '1.02em',
              minWidth: '0.47em',
              textAlign: 'center',
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={ch}
                initial={reduced ? { opacity: 0 } : { y: '68%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { y: '-68%', opacity: 0 }}
                transition={{ duration: reduced ? DURATION.instant : DURATION.base, ease: EASE_OUT }}
                style={{ display: 'inline-block' }}
              >
                {ch}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}
