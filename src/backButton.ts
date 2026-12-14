// The Android back button. A screen that wants the first say (use mode closes
// an opened spell first) adds a handler. The newest handler is asked first, and
// returns true when it dealt with the press.

type BackHandler = () => boolean

const handlers: BackHandler[] = []

export function onBackButton(handler: BackHandler): () => void {
  handlers.push(handler)
  return () => {
    const at = handlers.lastIndexOf(handler)
    if (at >= 0) handlers.splice(at, 1)
  }
}

/** Gives the newest handler the press. True if it was dealt with. */
export function handleBackButton(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]()) return true
  }
  return false
}
