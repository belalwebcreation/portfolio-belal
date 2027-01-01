import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

// Focus management for modal dialogs: focus first control on open, keep Tab
// inside, Escape closes, and focus returns to the opener on unmount.
export function useDialogFocus(onClose, active = true) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!active) return undefined
    const node = ref.current
    if (!node) return undefined
    const previouslyFocused = document.activeElement
    const focusables = () => [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement)
    const first = focusables()[0]
    ;(first || node).focus?.()
    const onKey = (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); closeRef.current?.(); return }
      if (event.key !== 'Tab') return
      const items = focusables()
      if (!items.length) { event.preventDefault(); return }
      const firstEl = items[0]; const lastEl = items[items.length - 1]
      if (event.shiftKey && document.activeElement === firstEl) { event.preventDefault(); lastEl.focus() }
      else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); firstEl.focus() }
    }
    node.addEventListener('keydown', onKey)
    return () => {
      node.removeEventListener('keydown', onKey)
      if (previouslyFocused?.focus) previouslyFocused.focus()
    }
  }, [active])
  return ref
}
