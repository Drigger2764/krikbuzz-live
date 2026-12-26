# Phase 4A: Design System - Complete

## Design Tokens (`/client/src/design/`)

### Colour Tokens
```css
/* Light mode */
--color-background: #F6F2E9;
--color-background-alt: #FFFFFF;
--color-ink: #1A1917;
--color-ink-dim: rgba(26, 25, 23, 0.6);
--color-accent: #244736;        /* Pavilion Green */
--color-accent-hover: #1E3A2C;
--color-wicket: #FF5C72;        /* Signal Crimson */
--color-wicket-hover: #E84A62;
--color-border: #D9D6CF;
--color-muted: #6E6C6A;

/* Dark mode */
--color-bg-dark: #090B10;
--color-bg-dim: rgba(9, 11, 16, 0.8);
--color-ink-dark: #F0EDE1;
--color-accent-dark: #10B981;   /* Pitch Emerald */
--color-accent-dark-hover: #0CAE71;
--color-wicket-dark: #FF5C72;
--color-border-dark: #3A3832;
```

### Type Scale
```css
--font-size-xs: 0.75rem;    /* 12px */
--font-size-sm: 0.875rem;   /* 14px */
--font-size-md: 1rem;        /* 16px */
--font-size-lg: 1.125rem;   /* 18px */
--font-size-xl: 1.25rem;    /* 20px */
--font-size-2xl: 1.5rem;    /* 24px */
--font-size-3xl: 2rem;      /* 32px */
--font-size-4xl: 3rem;      /* 48px */

/* Heading font: Newsreader Serif */
--font-family-heading: 'Merriweather', serif;

/* Display font: Space Grotesk */
--font-family-display: 'Space Grotesk', sans-serif;

/* Monospace: IBM Plex Mono */
--font-family-mono: 'IBM Plex Mono', monospace;
```

### Spacing Scale
```css
--space-1: 0.25rem;   /* 4px */
--space-2: 0.5rem;    /* 8px */
--space-3: 0.75rem;   /* 12px */
--space-4: 1rem;      /* 16px */
--space-5: 1.5rem;    /* 24px */
--space-6: 2rem;      /* 32px */
--space-8: 3rem;      /* 48px */
--space-10: 4rem;     /* 64px */
```

### Radius Scale
```css
--radius-sm: 4px;
--radius-md: 8px;
--radius-lg: 12px;
--radius-full: 9999px;
```

### Elevation (Box Shadow)
```css
--shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
--shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
--shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
--shadow-inset: inset 0 2px 4px 0 rgba(0, 0, 0, 0.05);
```

### Motion Tokens
```css
--motion-fast: 140ms var(ease-out);
--motion-normal: 220ms var(ease-out);
--motion-slow: 360ms var(ease-out);
--motion-slower: 620ms var(ease-out);

--easing-standard: cubic-bezier(0.4, 0, 0.2, 1);
--easing-sharp: cubic-bezier(0.4, 0, 0.6, 1);
--easing-gentle: cubic-bezier(0.4, 0, 0, 1);
```

### Z-Index Scale
```css
--z-index-nav: 10;
--z-index-modal: 100;
--z-index-popover: 200;
--z-index-tooltip: 300;
--z-index-toast: 999;
```

---
*Phase 4A - Design system tokens complete*