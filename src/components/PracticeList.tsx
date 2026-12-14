import React, { useMemo, useState } from 'react'
import { Button, Container } from 'react-bootstrap'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PracticeCard, practiceDeck, shuffled } from '../practice.ts'

// Incantation practice (src/practice.ts): the ability's name, a tap for its
// incantation, then "Knew it" or "Not yet". A card marked "Not yet" comes back
// at the end of the round, so a round ends when every card is known.

const readList = (id: number): any => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return (Array.isArray(lists) && lists.find((list: any) => list && list.id === id)) || null
  } catch {
    return null
  }
}

type Round = { queue: PracticeCard[]; position: number; missed: string[]; size: number }
const newRound = (cards: PracticeCard[]): Round => ({ queue: shuffled(cards), position: 0, missed: [], size: cards.length })

const PracticeList = () => {
  const { id: idParam } = useParams()
  const id = parseInt(idParam || '0')
  const navigate = useNavigate()
  const fromList = !!(useLocation().state as any)?.fromList
  const list = useMemo(() => readList(id), [id])
  const deck = useMemo(() => (list ? practiceDeck(list) : []), [list])
  const [round, setRound] = useState<Round>(() => newRound(deck))
  const [shown, setShown] = useState(false)
  if (!list) return null

  const back = () => (fromList ? navigate(-1) : navigate(`/listDetails/${id}`, { replace: true }))
  const card = round.queue[round.position]
  const left = new Set(round.queue.slice(round.position).map(c => c.key)).size

  const answer = (knew: boolean) => {
    setShown(false)
    setRound(current => {
      const missed = !knew && !current.missed.includes(card.key) ? [...current.missed, card.key] : current.missed
      const queue = knew ? current.queue : [...current.queue, card]
      return { ...current, queue, missed, position: current.position + 1 }
    })
  }
  const start = (cards: PracticeCard[]) => {
    setShown(false)
    setRound(newRound(cards))
  }

  return (
    <Container className="p-3 pb-5" style={{ maxWidth: 600 }}>
      <h4 className="mb-1">Practice</h4>
      <p className="text-body-secondary mb-3">{list.name}</p>

      {deck.length === 0 ? (
        <>
          <p>This list has no incantations to practice.</p>
          <Button onClick={back}>Back to the list</Button>
        </>
      ) : !card ? (
        <>
          <p className="fs-5" role="status">
            Done. You knew {round.size - round.missed.length} of {round.size} the first time.
          </p>
          <div className="d-flex gap-2 flex-wrap">
            {round.missed.length > 0 && (
              <Button onClick={() => start(deck.filter(c => round.missed.includes(c.key)))}>
                Practice the {round.missed.length === 1 ? 'one' : round.missed.length} you missed
              </Button>
            )}
            <Button variant={round.missed.length > 0 ? 'outline-primary' : 'primary'} onClick={() => start(deck)}>
              Practice all again
            </Button>
            <Button variant="outline-secondary" onClick={back}>
              Back to the list
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-body-secondary small mb-2">{left === 1 ? '1 card left' : `${left} cards left`}</p>
          <button
            type="button"
            className="practice-card mb-3"
            aria-label={shown ? `${card.name}: ${card.lines.join(' ')}` : `${card.name}. Show the incantation`}
            onClick={() => setShown(true)}
          >
            <span className="practice-name">{card.name}</span>
            {card.detail && <span className="practice-detail">{card.detail}</span>}
            {shown ? (
              <span className="practice-incantation">
                {card.lines.map((line, i) => (
                  <span key={i} className="d-block">
                    {line}
                  </span>
                ))}
              </span>
            ) : (
              <span className="practice-hint">Tap to see the incantation</span>
            )}
          </button>
          {shown && (
            <div className="d-flex gap-2">
              <Button variant="outline-secondary" className="flex-fill py-2" onClick={() => answer(false)}>
                Not yet
              </Button>
              <Button className="flex-fill py-2" onClick={() => answer(true)}>
                Knew it
              </Button>
            </div>
          )}
        </>
      )}
    </Container>
  )
}

export default PracticeList
