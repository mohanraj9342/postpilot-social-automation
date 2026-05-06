// ===================================================================
// hooks/useBodyScrollLock.js
// Locks the main body scroll whenever a modal is open.
// This prevents the background page from scrolling under the modal,
// which is the #1 cause of scroll lag and "chaining" jank.
// ===================================================================
import { useEffect } from 'react'

/**
 * Call this inside any modal component.
 * @param {boolean} isOpen - Lock body scroll when true, restore when false.
 */
export function useBodyScrollLock(isOpen) {
  useEffect(() => {
    if (!isOpen) return

    // Save the current scroll position so we can restore it on close
    const scrollY = window.scrollY
    const originalOverflow = document.body.style.overflow
    const originalPosition = document.body.style.position

    // Lock the body — this prevents background scroll AND chaining
    document.body.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollY}px`
    document.body.style.width = '100%'

    return () => {
      // Restore body scroll and position when the modal closes
      document.body.style.overflow = originalOverflow
      document.body.style.position = originalPosition
      document.body.style.top = ''
      document.body.style.width = ''
      // Restore scroll position silently
      window.scrollTo(0, scrollY)
    }
  }, [isOpen])
}
