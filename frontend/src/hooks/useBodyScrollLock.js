// ===================================================================
// hooks/useBodyScrollLock.js
// Locks the main body scroll whenever a modal is open.
// Uses overflow:hidden only — no position:fixed which would cause
// the background page to visually shift/reflow.
// ===================================================================
import { useEffect } from 'react'

/**
 * Call this inside any modal component.
 * @param {boolean} isOpen - Lock body scroll when true, restore when false.
 */
export function useBodyScrollLock(isOpen) {
  useEffect(() => {
    if (!isOpen) return

    // Simply hide overflow — this stops scroll without any layout shift
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = original
    }
  }, [isOpen])
}
