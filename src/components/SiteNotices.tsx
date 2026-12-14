import React, { useEffect, useState } from 'react'
import { Alert, Button } from 'react-bootstrap'
import { useLocation } from 'react-router-dom'
import { UPDATE_READY, reloadIntoNewVersion, updateWaiting } from '../offlineSite.ts'
import { MOVED_NOTICE_KEY, MoveResult } from '../moveToHttps.ts'

// Two website-only notices: a new version is ready to load (src/offlineSite.ts),
// and, once, that the site moved to its https address with the player's lists
// (src/moveToHttps.ts). Use mode shows neither, so nothing covers its buttons.

const readMove = (): MoveResult => {
  try {
    return JSON.parse(localStorage.getItem(MOVED_NOTICE_KEY) || 'null')
  } catch {
    return null
  }
}

export const movedText = (move: NonNullable<MoveResult>) =>
  move.already > 0
    ? `Swiftgard moved to its secure address, swiftgard.com with https. ${move.added === 1 ? '1 list' : `${move.added} lists`} from the old address ${move.added === 1 ? 'was' : 'were'} added here. If you have a bookmark, update it to this address.`
    : 'Swiftgard moved to its secure address, swiftgard.com with https, and your lists came with it. If you have a bookmark, update it to this address.'

const SiteNotices = () => {
  const inUseMode = useLocation().pathname.startsWith('/use/')
  const [update, setUpdate] = useState(updateWaiting())
  const [move, setMove] = useState(readMove)

  useEffect(() => {
    const ready = () => setUpdate(true)
    window.addEventListener(UPDATE_READY, ready)
    return () => window.removeEventListener(UPDATE_READY, ready)
  }, [])

  const barShown = update && !inUseMode
  useEffect(() => {
    document.body.classList.toggle('has-update-bar', barShown)
    return () => document.body.classList.remove('has-update-bar')
  }, [barShown])

  if (inUseMode) return null
  const closeMove = () => {
    localStorage.removeItem(MOVED_NOTICE_KEY)
    setMove(null)
  }

  return (
    <>
      {move && (
        <Alert variant="info" dismissible onClose={closeMove} className="m-2" role="status">
          {movedText(move)}
        </Alert>
      )}
      {update && (
        <div className="site-update" role="status">
          <span>A new version of Swiftgard is ready.</span>
          <Button size="sm" variant="light" onClick={reloadIntoNewVersion}>
            Reload
          </Button>
        </div>
      )}
    </>
  )
}

export default SiteNotices
