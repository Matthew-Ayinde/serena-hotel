import { clsx } from 'clsx'

/** Joins class names. Lives outside 'use client' modules so server components can use it too. */
export const cn = (...v: Parameters<typeof clsx>) => clsx(v)
