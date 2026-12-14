import React, { useEffect, useMemo, useState } from 'react'
import { Button, Container } from 'react-bootstrap'
import { useParams } from 'react-router-dom'
import { shareLink } from '../shareLists.ts'
import { encodeQr, qrSvgPath } from '../qrCode.ts'
import { canShareText, shareText } from '../device.ts'

// Share one list: a QR code to scan and a link to send. The list is inside the
// link (src/shareLists.ts), so nothing is uploaded.

const readList = (id: number): any => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return (Array.isArray(lists) && lists.find((list: any) => list && list.id === id)) || null
  } catch {
    return null
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers: copy from a hidden text box.
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(box)
    box.select()
    const copied = document.execCommand('copy')
    box.remove()
    return copied
  }
}

const ShareList = () => {
  const { id: idParam } = useParams()
  const list = useMemo(() => readList(parseInt(idParam || '0')), [idParam])
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (list) shareLink(list).then(setLink)
  }, [list])
  const qr = useMemo(() => (link ? qrSvgPath(encodeQr(link, 'M')) : null), [link])
  if (!list) return null

  const copy = async () => {
    setCopied(await copyText(link))
    setTimeout(() => setCopied(false), 3000)
  }
  const canSend = canShareText()

  return (
    <Container className="p-3 pb-5" style={{ maxWidth: 600 }}>
      <h4 className="mb-1">Share</h4>
      <p className="text-body-secondary mb-3">{list.name}</p>
      <p>
        Scan this with another phone's camera, or send the link. It opens the list in the Swiftgard app, or on swiftgard.com without the app, and
        asks before adding it.
      </p>
      {qr && (
        <svg
          role="img"
          aria-label={`QR code with the link to ${list.name}`}
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          shapeRendering="crispEdges"
          className="d-block mx-auto mb-3"
          style={{ width: '100%', maxWidth: 320, background: '#fff' }}
          data-link={link}
        >
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.path} fill="#000" />
        </svg>
      )}
      <div className="d-flex gap-2 flex-wrap justify-content-center mb-3">
        {canSend && (
          <Button disabled={!link} onClick={() => shareText(link, 'Share list', `Swiftgard: ${list.name}`)}>
            Send link
          </Button>
        )}
        <Button variant={canSend ? 'outline-primary' : 'primary'} disabled={!link} onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      <p className="text-body-secondary small text-center">The list is inside the link itself. Nothing is uploaded.</p>
    </Container>
  )
}

export default ShareList
