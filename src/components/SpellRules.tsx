import React from 'react'
import { Modal } from 'react-bootstrap'
import { ALL_SPELLS } from '../appConstants'

// A spell's or ability's rules, opened by tapping it on the list screen (and,
// later, in use mode). The list's own frequency and range are passed in, since
// archetypes change them.

export type OpenSpell = { id: number; frequency?: string; range?: string } | null

type SpellData = {
  id: number
  name: string
  type?: string
  school?: string | null
  range?: string | null
  materials?: string | null
  incantation?: string | null
  effect?: string | null
  limitation?: string | null
  note?: string | null
}

export const spellData = (id: number): SpellData | undefined => ALL_SPELLS.find((spell: SpellData) => spell.id === id)

/** Incantation lines as the list shows them: italic, with ">>" lines indented. */
export const IncantationLines = ({ text }: { text: string }) => (
  <>
    {text.split('\n').map((line, idx) => {
      const isIndented = line.startsWith('>>')
      return (
        <span key={idx} style={{ display: 'block', lineHeight: 1.3, marginLeft: isIndented ? 15 : 0, marginBottom: 2, fontStyle: 'italic' }}>
          {isIndented ? line.replace(/^>>/, '') : line}
        </span>
      )
    })}
  </>
)

/** Effect, limitation and note, laid out as on the edit screens. */
export const SpellRulesText = ({ spell }: { spell: SpellData }) => {
  if (!spell.effect && !spell.limitation && !spell.note) return <p className="mb-0">This spell has no additional details.</p>
  return (
    <>
      {spell.effect && (
        <div className="mb-2">
          {spell.effect.split('\n').map((line, idx) => {
            const isIndented = line.startsWith('>>')
            return idx === 0 ? (
              <span key={idx}>
                <strong>Effect: </strong>
                {line}
              </span>
            ) : (
              <span key={idx} style={{ display: 'block', lineHeight: 1.3, marginLeft: isIndented ? 15 : 0, marginTop: 10 }}>
                {isIndented ? line.replace(/^>>/, '') : line}
              </span>
            )
          })}
        </div>
      )}
      {spell.limitation && (
        <p className="mb-2">
          <strong>Limitation: </strong>
          {spell.limitation}
        </p>
      )}
      {spell.note && (
        <p className="mb-0">
          <strong>Note: </strong>
          {spell.note}
        </p>
      )}
    </>
  )
}

export const SpellRulesModal = ({ open, onClose }: { open: OpenSpell; onClose: () => void }) => {
  const spell = open ? spellData(open.id) : undefined
  const range = open?.range ?? spell?.range ?? ''
  return (
    <Modal show={!!spell} onHide={onClose} centered className="p-2" aria-labelledby="spellRulesTitle">
      {spell && (
        <>
          <Modal.Header className="pb-2 pt-2 align-items-start" closeButton>
            <div>
              <Modal.Title as="h2" id="spellRulesTitle" className="h4 mb-1 lh-sm">
                {spell.name}
              </Modal.Title>
              <div className="text-secondary">
                {spell.type}
                {spell.school && `, ${spell.school}`}
                {range && ` ( ${range} )`}
              </div>
            </div>
          </Modal.Header>
          <Modal.Body className="p-3">
            {open?.frequency && (
              <p className="mb-2">
                <strong>Frequency: </strong>
                {open.frequency}
              </p>
            )}
            {spell.incantation && (
              <div className="mb-2">
                <IncantationLines text={spell.incantation} />
              </div>
            )}
            {spell.materials && <p className="mb-2">( {spell.materials} )</p>}
            <SpellRulesText spell={spell} />
          </Modal.Body>
        </>
      )}
    </Modal>
  )
}

/**
 * Props that make a spell's block on the list open its rules: a tap anywhere
 * on the block, or Enter or Space on its name.
 */
export function opensRules(open: (spell: OpenSpell) => void, spell: NonNullable<OpenSpell>) {
  return {
    block: {
      onClick: () => open(spell),
      style: { cursor: 'pointer' } as React.CSSProperties,
    },
    name: {
      role: 'button',
      tabIndex: 0,
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open(spell)
        }
      },
    },
  }
}
