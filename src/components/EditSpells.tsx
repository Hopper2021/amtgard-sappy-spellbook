import React, { useState, useEffect } from 'react'
import { Alert, Container, Row, Accordion, Button, CardHeader, Modal } from 'react-bootstrap'
import { ALL_SPELLS, DRUID_SPELLS, CURRENT_AMTGARD_VERSION } from '../appConstants'
import { adjustedSpellsFor, isWarlockForbidden } from '../casterRules.ts'
import { computePoints } from '../points.js'
import { useNavigate, useParams } from 'react-router-dom'
import { Toast, ToastContainer } from 'react-bootstrap'
import AlertTip from './AlertTip.tsx'

type VerbalSpell = {
  id: number
  name: string
  type: string
  school: string
  range: string | null
  materials: string | null
  incantation: string
  effect: string
  limitation: string | null
  note: string | null
}

type SelectedSpellType = {
  id: number
  name: string
  type: string
  school: string
  range: string | null
  materials: string | null
  incantation: string
  effect: string
  limitation: string | null
  note: string | null
} | null

interface Spell {
  id: number
  purchased: number
  experienced?: number
  rolledDown?: { [level: number]: number }
  frequency?: FrequencyByClass
}

interface SpellLevel {
  level: number
  points: number
  spells: any[]
}

interface SpellList {
  id: number
  version: string
  name: string
  class: string
  maxLevel: number
  lookThePart: boolean
  levels: SpellLevel[]
}

interface FrequencyByClass {
  amount: number
  per: string
  charge: null | string
}

interface SpellsByClass {
  id: number
  cost: number
  max: number
  frequency: FrequencyByClass
  restricted: false
}

interface LevelsByClass {
  level: number
  spells: Spell[]
}

const EditSpells = () => {
  const navigate = useNavigate()
  const [pressStartPos, setPressStartPos] = useState<{ x: number, y: number } | null>(null)
  const [pressCancelled, setPressCancelled] = useState(false)
  const [longPressTimeout, setLongPressTimeout] = useState<NodeJS.Timeout | null>(null)
  const [selectedSpell, setSelectedSpell] = useState<SelectedSpellType>(null)
  const [addOrRemoveSpells, setAddOrRemoveSpells] = useState('Add')
  const [toastMessage, setToastMessage] = useState('')
  const [showToast, setShowToast] = useState(false)
  const [showDisabledToast, setShowDisabledSpellToast] = useState(false)
  const [openModal, setOpenModal] = useState(false)
  const [openExperiencedModal, setOpenExperiencedModal] = useState(false)
  const { id } = useParams<{ id: string }>()
  const allSpellLists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
  const spellListToEdit = allSpellLists.find((list: SpellList) => list.id === parseInt(id || '0'))
  const [modifiedSpellList, setModifiedSpellList] = React.useState<SpellList>({
    id: parseInt(id || '0'),
    version: spellListToEdit?.version || CURRENT_AMTGARD_VERSION,
    name: spellListToEdit?.name || 'My SpellBook',
    class: spellListToEdit?.class || 'Bard',
    maxLevel: spellListToEdit?.maxLevel || 1,
    lookThePart: spellListToEdit?.lookThePart || false,
    levels: spellListToEdit?.levels || [],
  })
  const experiencedMax = ALL_SPELLS.find(s => s.name === "Experienced")?.max ?? 2
  const experiencedSpell = modifiedSpellList.levels
    .flatMap(level => level.spells)
    .find(spell => {
      const expSpell = ALL_SPELLS.find(s => s.name === "Experienced")
      return expSpell && spell.id === expSpell.id
    })

  const spellsByClass = adjustedSpellsFor(modifiedSpellList.class, modifiedSpellList)

  const isSpellTaken = (spellList: SpellList, spellId: number): boolean =>
    spellList.levels.some(level =>
      level.spells.some(spell => spell.id === spellId)
  )

  const buildFrequencyString = (masterSpell: any) => {
    const isNecromancer = isSpellTaken(modifiedSpellList, 104)

    const allSpell = ALL_SPELLS.find(s => Number(s.id) === Number(masterSpell?.id))
    let spell: (SpellsByClass | Spell) | null = null;
    
    if (Array.isArray(spellsByClass)) {
      for (const level of spellsByClass as LevelsByClass[]) {
        const match = level.spells.find(s => s.id === masterSpell?.id);
        if (match) {
          spell = match;
          break;
        }
      }
    }

    let frequency = ''
    const freq = spell?.frequency
    let amount = freq?.amount || 1
    let per = freq?.per
    let charge = freq?.charge

    if (freq && typeof freq === 'object') {
      if (amount != null && per) {
        frequency = `${amount}/${per}`
      } else if (per) {
        frequency = per
      }
      if (charge) {
        frequency += ` ${charge}`
      }
    } else if (typeof freq === 'string') {
      frequency = freq
    }

    if (
      isNecromancer &&
      allSpell &&
      allSpell.school &&
      allSpell.school.trim().toLowerCase() === 'death'
    ) {
      frequency += (frequency ? ' ' : '') + 'Charge x3'
    }

    return frequency
  }

  const spellFrequency = buildFrequencyString(selectedSpell)

    const getAllVerbals = (modifiedSpellList) => {
      const verbals: VerbalSpell[] = []
      modifiedSpellList.levels
        .filter((level: SpellLevel) => level.level <= 4)
        .forEach((level: SpellLevel) => {
          level.spells.forEach((spellObj: Spell) => {
          // Only include if experienced is 0 or undefined
          if (spellObj.experienced && spellObj.experienced !== 0) return
          const spellDetails = ALL_SPELLS.find(s => s.id === spellObj.id) as VerbalSpell | undefined
          const spellFrequency = buildFrequencyString(spellObj)
          if (spellDetails?.type === 'Verbal') {
            if (!spellFrequency.includes('Unlimited') && !spellFrequency.includes('Charge')) {
              verbals.push(spellDetails)
            }
          }
        })
      })
    return verbals
  }

  const modifiedSpellListVerbals = getAllVerbals(modifiedSpellList)

  // ---- Changing the list ----
  // Points are never adjusted by hand. After every change the remaining points
  // of each level are worked out again from what the list holds (src/points.js).

  const NOT_AFFORDABLE = 'You cannot afford this spell at this level.'
  const MAX_REACHED = 'Maximum spell purchase amount reached.'
  const NO_EXPERIENCED_TARGET = 'No valid spells to apply Experienced to.'
  const EXPERIENCED_ID = ALL_SPELLS.find(s => s.name === 'Experienced')?.id ?? 56

  const notify = (message: string) => {
    setToastMessage(message)
    setShowToast(true)
  }

  const priceTable = (list: SpellList) => adjustedSpellsFor(list.class, list) || []

  const priceOf = (table, spellId: number): number => {
    for (const level of table) {
      const match = level.spells.find(spell => spell.id === spellId)
      if (match) return typeof match.cost === 'number' ? match.cost : 0
    }
    return 0
  }

  /** Drops every spell that the list's archetypes forbid. */
  const withoutRestricted = (list: SpellList): SpellList => {
    const restricted = new Set<number>()
    priceTable(list).forEach(level => level.spells.forEach(spell => {
      if (spell.restricted) restricted.add(spell.id)
    }))
    if (!list.levels.some(level => level.spells.some(spell => restricted.has(spell.id)))) return list
    return {
      ...list,
      levels: list.levels.map(level => ({ ...level, spells: level.spells.filter(spell => !restricted.has(spell.id)) })),
    }
  }

  /** The list with forbidden spells dropped and every level's points worked out from what it holds. */
  const settle = (list: SpellList) => {
    const cleaned = withoutRestricted(list)
    return computePoints(cleaned, priceTable(cleaned))
  }

  // How many points of spells the list holds beyond what it can pay for. 0 for a legal list.
  const overBy = computePoints(modifiedSpellList, priceTable(modifiedSpellList)).shortfall

  /** Names of held spells that cost more in `after` than they did in `before`. */
  const pricedUp = (before: SpellList, after: SpellList): string[] => {
    const oldTable = priceTable(before)
    const newTable = priceTable(after)
    const names: string[] = []
    after.levels.forEach(level => level.spells.forEach(spell => {
      if (priceOf(newTable, spell.id) > priceOf(oldTable, spell.id)) names.push(getSpellName(spell.id) || '')
    }))
    return names
  }

  const commit = (list: SpellList) => {
    setModifiedSpellList(list)
    updateLocalStorage(list)
  }

  // A list saved by an older version can hold wrong point totals, or spells
  // that one of its archetypes forbids. Opening the editor puts both right.
  useEffect(() => {
    if (!spellListToEdit) return
    const { list } = settle(modifiedSpellList)
    if (JSON.stringify(list) !== JSON.stringify(modifiedSpellList)) commit(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modifiedSpellList])

  const getSpellName = (spellId: number) => {
    const spell = ALL_SPELLS.find(spell => spell.id === spellId)
    if (spell) {
      return spell.name
    }
    return null
  }

  const calculateLevelPointsAvailable = (level: number) => {
    const listLevel = modifiedSpellList.levels.find(listLevel => listLevel.level === level)
    if (listLevel) {
      return listLevel.points
    }
    return null
  }

  const calculateTrickleDownPointsAvailable = (level: number) => {
    const levelsToSum = modifiedSpellList.levels.filter((listLevel) => listLevel.level >= level)
    const totalPoints = levelsToSum.reduce((sum, listLevel) => sum + listLevel.points, 0)
    return totalPoints
  }

  const getAmountPurchased = (spellId: number): string => {
    for (const level of modifiedSpellList.levels) {
      const spell = level.spells.find((spell: { id: number; purchased: number }) => spell.id === spellId)
      if (spell) {
        return `x${spell.purchased}`
      }
    }
    return ''
  }

  const findSpellLevel = (spellId: number) => {
    return Array.isArray(spellsByClass)
      ? spellsByClass.find(level => level.spells.some(spell => spell.id === spellId))
      : undefined
  }

  const getSpellData = (spellLevel, spellId: number) => {
    return spellLevel?.spells.find(spell => spell.id === spellId)
  }

  const isMaxReached = (currentLevelObj, spellId: number, spellMax: number) => {
    const spellExists = currentLevelObj.spells.find((spell: Spell) => spell.id === spellId)
    return spellExists && spellExists.purchased >= spellMax
  }

  const withOneMore = (list: SpellList, levelNumber: number, spellId: number): SpellList => ({
    ...list,
    levels: list.levels.map(level => {
      if (level.level !== levelNumber) return level
      const held = level.spells.find((spell: Spell) => spell.id === spellId)
      return {
        ...level,
        spells: held
          ? level.spells.map((spell: Spell) => (spell.id === spellId ? { ...spell, purchased: spell.purchased + 1 } : spell))
          : [...level.spells, { id: spellId, purchased: 1, experienced: 0 }],
      }
    }),
  })

  const withOneLess = (list: SpellList, levelNumber: number, spellId: number): SpellList => ({
    ...list,
    levels: list.levels.map(level => {
      if (level.level !== levelNumber) return level
      const held = level.spells.find((spell: Spell) => spell.id === spellId)
      if (!held) return level
      return {
        ...level,
        spells: held.purchased <= 1
          ? level.spells.filter((spell: Spell) => spell.id !== spellId)
          : level.spells.map((spell: Spell) => (spell.id === spellId ? { ...spell, purchased: spell.purchased - 1 } : spell)),
      }
    }),
  })

  const addSpellToList = (spellId: number, targetSpellId?: number) => {
    const spellLevel = findSpellLevel(spellId)
    if (!spellLevel) return
    const currentLevelObj = modifiedSpellList.levels.find(level => level.level === spellLevel.level)
    if (!currentLevelObj) {
      notify(NOT_AFFORDABLE)
      return
    }

    let candidate: SpellList = modifiedSpellList
    if (spellId === EXPERIENCED_ID && typeof targetSpellId === 'number') {
      // Experienced marks one Verbal. The first one marked gets 1, the second gets 2.
      const oneIsMarked = modifiedSpellList.levels.some(level => level.spells.some(spell => spell.experienced === 1))
      candidate = {
        ...candidate,
        levels: candidate.levels.map(level => ({
          ...level,
          spells: level.spells.map(spell => (spell.id === targetSpellId ? { ...spell, experienced: oneIsMarked ? 2 : 1 } : spell)),
        })),
      }
    } else {
      const spellMax = getSpellData(spellLevel, spellId)?.max ?? Infinity
      if (isMaxReached(currentLevelObj, spellId, spellMax)) {
        notify(MAX_REACHED)
        return
      }
    }
    candidate = withOneMore(candidate, spellLevel.level, spellId)

    // An archetype can change prices and forbid spells. Both are applied before judging the cost.
    const { list, shortfall } = settle(candidate)
    if (shortfall > overBy) {
      const raised = pricedUp(modifiedSpellList, list)
      notify(raised.length
        ? `You cannot afford ${getSpellName(spellId)} with this list. It raises the cost of ${raised.join(', ')}. Remove some of them first.`
        : NOT_AFFORDABLE)
      return
    }
    setOpenExperiencedModal(false)
    commit(list)
  }

  const removeSpellFromList = (spellId: number) => {
    if (!Array.isArray(spellsByClass)) return
    const spellLevel = findSpellLevel(spellId)
    if (!spellLevel) return
    const currentLevelObj = modifiedSpellList.levels.find(level => level.level === spellLevel.level)
    const held = currentLevelObj?.spells.find((spell: Spell) => spell.id === spellId)
    if (!held) return

    const clearMark = (list: SpellList, isTarget: (spell: Spell) => boolean): SpellList => ({
      ...list,
      levels: list.levels.map(level => ({
        ...level,
        spells: level.spells.map(spell => (isTarget(spell) ? { ...spell, experienced: 0 } : spell)),
      })),
    })

    let candidate: SpellList = modifiedSpellList
    if (spellId === EXPERIENCED_ID) {
      // Removing Experienced itself clears the latest mark.
      let highest = 0
      candidate.levels.forEach(level => level.spells.forEach(spell => {
        if (typeof spell.experienced === 'number' && spell.experienced > highest) highest = spell.experienced
      }))
      let cleared = false
      if (highest > 0) {
        candidate = clearMark(candidate, spell => {
          if (cleared || spell.experienced !== highest) return false
          cleared = true
          return true
        })
      }
    } else if (held.experienced && held.experienced >= 1) {
      // Removing a marked spell also hands back its Experienced.
      const experiencedLevel = findSpellLevel(EXPERIENCED_ID)
      if (experiencedLevel) candidate = withOneLess(candidate, experiencedLevel.level, EXPERIENCED_ID)
      candidate = clearMark(candidate, spell => spell.id === spellId)
    }
    candidate = withOneLess(candidate, spellLevel.level, spellId)

    // Dropping an archetype can raise prices (Heal without Priest, Equipment without Ranger).
    const { list, shortfall } = settle(candidate)
    if (shortfall > overBy) {
      const raised = pricedUp(modifiedSpellList, list)
      notify(`You cannot remove ${getSpellName(spellId)} yet. Without it this list cannot pay for ${raised.join(', ') || 'its spells'}. Remove some of them first.`)
      return
    }
    commit(list)
  }

  const updateLocalStorage = (updatedList: SpellList) => {
    const updatedSpellLists = allSpellLists.map((list: SpellList) =>
      list.id === updatedList.id ? updatedList : list
    )
    localStorage.setItem('allSpellLists', JSON.stringify(updatedSpellLists))
  }

  const getSpellDetails = (spellId) => {
    const spell = ALL_SPELLS.find(spell => spell.id === spellId)
    if (spell) {
      setSelectedSpell(spell as SelectedSpellType)
      return spell
    }
    const timeout = setTimeout(() => {
      getSpellDetails(spellId)
      setOpenModal(true)
    }, 500)
    setLongPressTimeout(timeout)
  }

  const handleLongPressStart = (spellId, e) => {
    const x = e.touches ? e.touches[0].clientX : e.clientX
    const y = e.touches ? e.touches[0].clientY : e.clientY
    setPressStartPos({ x, y })
    setPressCancelled(false)
    const timeout = setTimeout(() => {
      if (!pressCancelled) {
        getSpellDetails(spellId)
        setOpenModal(true)
      }
    }, 500)
    setLongPressTimeout(timeout)
  }

  const handleLongPressMove = (e) => {
    if (!pressStartPos) return
    const x = e.touches ? e.touches[0].clientX : e.clientX
    const y = e.touches ? e.touches[0].clientY : e.clientY
    const dx = Math.abs(x - pressStartPos.x)
    const dy = Math.abs(y - pressStartPos.y)
    if (dx > 10 || dy > 10) { // 10px threshold
      setPressCancelled(true)
      if (longPressTimeout) clearTimeout(longPressTimeout)
    }
  }

  const handleLongPressEnd = () => {
    setPressStartPos(null)
    setPressCancelled(false)
    if (longPressTimeout) clearTimeout(longPressTimeout)
  }

  const handleClose = () => {
    setOpenExperiencedModal(false)
    setOpenModal(false)
    setSelectedSpell(null)
  }

  return (
    <Container fluid className="p-2">
      <Modal style={{ userSelect: 'none' }} className="p-2" show={openModal} onHide={handleClose} centered>
        <Modal.Header className="pb-2 pt-2" closeButton>
          <Modal.Title>
            <Row className="ps-3">{selectedSpell?.name}</Row>
            <Row className="text-secondary fs-6 ps-3 pt-0">
              {selectedSpell?.type}{selectedSpell?.school &&
                (`, ${selectedSpell?.school}`)}{selectedSpell?.range && (` ( ${selectedSpell?.range} )`)}
            </Row>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-3">
          {!selectedSpell?.effect && !selectedSpell?.limitation && !selectedSpell?.note && (
            <Modal.Body>
              <span>This spell has no additional details.</span>
            </Modal.Body>
          )}
          <Modal.Body className="modal-sm pb-1 p-0">
            <span>
              <strong>Base Frequency for {modifiedSpellList.class}: </strong>
              {spellFrequency ? spellFrequency : 'N/A'}
            </span>
          </Modal.Body>
          <Modal.Body className="modal-sm p-0 pt-2">
            {selectedSpell?.effect.split('\n').map((line, idx) => {
              const isIndented = line.startsWith('>>')
              const cleanLine = isIndented ? line.replace(/^>>/, '') : line

              return (idx === 0 ? (
                <span key={idx}>
                  <strong>Effect: </strong>{line}
                </span>
              ) : (
                <span
                  key={idx}
                  style={{
                    display: 'block',
                    lineHeight: '1.3',
                    marginLeft: isIndented ? 15 : 0,
                    marginBottom: '10px',
                  }}
                >
                  {cleanLine}
                </span>
              ))
            })}
          </Modal.Body>
          {selectedSpell?.limitation && (
            <Modal.Body className="modal-sm p-0 pt-2 pb-1">
              <span><strong>Limitation: </strong>{selectedSpell?.limitation}</span>
            </Modal.Body>
          )}
          {selectedSpell?.note && (
            <Modal.Body className="modal-sm p-0 pt-2 pb-1">
              <span><strong>Note: </strong>{selectedSpell?.note}</span>
            </Modal.Body>
          )}
        </Modal.Body>
      </Modal>

      <Modal className="p-2" show={openExperiencedModal} onHide={handleClose} centered>
        <Modal.Header className="pb-2 pt-2" closeButton>
          <Modal.Title>
            <Row className="ps-3">Apply Experience to:</Row>
            <Row className="text-secondary fs-6 ps-3 pt-0">( Showing spells with no charge. )</Row>
          </Modal.Title>
        </Modal.Header>
        {!selectedSpell?.effect && !selectedSpell?.limitation && !selectedSpell?.note && (
          <Modal.Body>
            {modifiedSpellListVerbals.map((spell: VerbalSpell, index) => (
              <div key={index} className="d-flex justify-content-center">
                <Button
                  key={index}
                  variant="primary"
                  className="pe-3 mb-3 w-100"
                  onClick={() => addSpellToList(56, spell.id)}
                >
                  {spell.name}
                  {' '}( {buildFrequencyString(spell)} )
                </Button>
              </div>
            ))}
          </Modal.Body>
        )}
      </Modal>

      <ToastContainer
        className="position-fixed bottom-0 start-50 translate-middle-x safe-mb-5"
        style={{ zIndex: 9999 }}
      >
        <Toast
          bg="info"
          show={showDisabledToast}
          onClose={() => setShowDisabledSpellToast(false)}
          autohide
          delay={3000}
        >
          <Toast.Body className="d-flex-end align-items-center">
            Unable to add spell due to{selectedSpell && (
              <span>
                <strong className="ms-1">
                  {(() => {
                    const spell = ALL_SPELLS.find(s => s.id === selectedSpell.id)
                    const archetypes: string[] = []

                    const priestArchetype = ALL_SPELLS.find(s => s.name === 'Priest')
                    const warderArchetype = ALL_SPELLS.find(s => s.name === 'Warder')
                    const necromancerArchetype = ALL_SPELLS.find(s => s.name === 'Necromancer')
                    const legendArchetype = ALL_SPELLS.find(s => s.name === 'Legend')
                    const evokerArchetype = ALL_SPELLS.find(s => s.name === 'Evoker')
                    const warlockArchetype = ALL_SPELLS.find(s => s.name === 'Warlock')
                    const battleMageArchetype = ALL_SPELLS.find(s => s.name === 'Battlemage')
                    const summonerArchetype = ALL_SPELLS.find(s => s.name === 'Summoner')

                    // Healer
                    if (
                      priestArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === priestArchetype.id)
                      ) &&
                      spell?.school === 'Death'
                    ) archetypes.push('Priest')
                    if (
                      warderArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === warderArchetype.id)
                      ) &&
                      ['Death', 'Command', 'Subdual'].includes(spell?.school || '')
                    ) archetypes.push('Warder')
                    if (
                      necromancerArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === necromancerArchetype.id)
                      ) &&
                      spell?.school === 'Protection'
                    ) archetypes.push('Necromancer')
                    // Wizard
                    if (
                      evokerArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === evokerArchetype.id)
                      ) &&
                      spell?.type === 'Verbal' &&
                      (spell?.range === "20'" || spell?.range === "50'")
                    ) archetypes.push('Evoker')
                    if (
                      warlockArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === warlockArchetype.id)
                      ) &&
                      spell && isWarlockForbidden(spell)
                    ) archetypes.push('Warlock')
                    if (
                      battleMageArchetype &&
                      modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === battleMageArchetype.id)
                      ) &&
                      (spell?.type === 'Enchantment' || spell?.type === 'Magic Ball')
                    ) archetypes.push('Battlemage')
                    // Druid
                    if (
                      summonerArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === summonerArchetype.id)
                      ) &&
                      spell?.type === 'Verbal' &&
                      (spell?.range === "20'" || spell?.range === "50'" || spell?.range === 'Other')
                    ) archetypes.push('Summoner')
                    if (
                      summonerArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === summonerArchetype.id)
                      ) &&
                      spell?.name?.includes('Equipment:') &&
                      (() => {
                        const spellInDruidList = DRUID_SPELLS.levels.find(level =>
                          level.spells.some(s => s.id === spell.id)
                        )
                        return spellInDruidList && spellInDruidList.level > 2
                      })()
                    ) archetypes.push('Summoner')
                    if (
                      legendArchetype && modifiedSpellList.levels.some(level =>
                        level.spells.some(s => s.id === legendArchetype.id)
                      ) &&
                      spell?.name?.includes('Swift')
                    ) archetypes.push('Legend')
                    if (archetypes.length > 0) {
                      return `${archetypes.join(',')}`
                    }
                    return null
                  })()}
                </strong> limitations.
              </span>
            )}
          </Toast.Body>
        </Toast>
      </ToastContainer>

      <ToastContainer
        className="position-fixed bottom-0 start-50 translate-middle-x safe-mb-5"
        style={{ zIndex: 9999 }}>
        <Toast
          className="bg-info text-white"
          show={showToast}
          onClose={() => setShowToast(false)}
          autohide delay={toastMessage.length > 60 ? 8000 : 3000}
        >
          <Toast.Body>
            <span>{toastMessage} </span>
          </Toast.Body>
        </Toast>
      </ToastContainer>

      <Container className="pt-2">
        <AlertTip message={'Long press on any spell below to view its effects and limitations.'} />
        {overBy > 0 && (
          <Alert variant="warning" className="mt-2">
            This list holds {overBy} more {overBy === 1 ? 'point' : 'points'} of spells than it can pay for.
            Remove spells until this message goes away.
          </Alert>
        )}
        <CardHeader className="d-flex justify-content-between align-items-center mt-2">
          <h6>{addOrRemoveSpells} {modifiedSpellList.class} Spells</h6>
          <div>
            <Button
              className="mb-3 rounded-end-0 border-0"
              style={
                addOrRemoveSpells === 'Add'
                  ? {
                    backgroundColor: '#007bff',
                    boxShadow: 'inset 2px 2px 6px darkblue, inset -2px -2px 6px #007bff',
                    border: '1px solid #ccc',
                  }
                  : {
                    background: 'linear-gradient(to bottom, #bdbdbd 0%, #888888 44%, #444444 100%)',
                    boxShadow: '4px 4px 5px 1px rgba(155, 155, 155, .5)',
                    border: '1px solid #bbb',
                  }
              }
              onClick={() => setAddOrRemoveSpells('Add')}>
              Add
            </Button>
            <Button
              className="mb-3 rounded-start-0 border-0"
              style={
                addOrRemoveSpells === 'Remove'
                  ? {
                    backgroundColor: '#007bff',
                    boxShadow: 'inset 2px 2px 6px darkblue, inset -2px -2px 6px #007bff',
                    border: '1px solid #ccc',
                  }
                  : {
                    background: 'linear-gradient(to bottom, #bdbdbd 0%, #888888 44%, #444444 100%)',
                    boxShadow: '4px 4px 5px 1px rgba(155, 155, 155, .5)',
                    border: '1px solid #bbb',
                  }
              }
              onClick={() => setAddOrRemoveSpells('Remove')}>
              Remove
            </Button>
          </div>
        </CardHeader>
        {Array.isArray(spellsByClass) && spellsByClass.slice(0, modifiedSpellList.levels.length).map((level, index) => {
          const levelPointsAvailable = calculateLevelPointsAvailable(level.level)
          const trickleDownPointsAvailable = calculateTrickleDownPointsAvailable(level.level)
          const currentLevelSpells = modifiedSpellList.levels.find(lvl => lvl.level === level.level)?.spells || []

          return (
            <Accordion key={index} defaultActiveKey="1" flush>
              <Accordion.Item eventKey="0" className="border-bottom">
                <Accordion.Header className="compact">
                  <span style={{ fontWeight: 500, fontSize: '1rem', paddingTop: 0, paddingBottom: 0 }}>
                    Level {level.level}  ({levelPointsAvailable}) available: {trickleDownPointsAvailable}
                  </span>
                </Accordion.Header>
                <Accordion.Body className="py-0">
                  {addOrRemoveSpells === 'Add' ? (
                    level.spells.map((spellsByLevel) => {
                      const spellName = getSpellName(spellsByLevel.id)
                      const amountPurchased = getAmountPurchased(spellsByLevel.id)
                      const spellCost = spellsByLevel.cost

                      return (
                        <Row
                          key={spellsByLevel.id}
                          className="d-flex justify-content-between"
                          onClick={() => spellsByLevel.restricted ? setShowDisabledSpellToast(true) : null}
                        >
                          <Button
                            style={
                              spellsByLevel.restricted
                                ? { backgroundColor: 'var(--sg-restricted-bg)', color: 'var(--sg-restricted-text)', border: 'none' }
                                : { padding: 7 }
                            }
                            variant={spellsByLevel.restricted ? "danger" : "unknown"}
                            className="text-start border-bottom"
                            onMouseDown={e => handleLongPressStart(spellsByLevel.id, e)}
                            onMouseMove={handleLongPressMove}
                            onMouseUp={handleLongPressEnd}
                            onMouseLeave={handleLongPressEnd}
                            onTouchStart={e => handleLongPressStart(spellsByLevel.id, e)}
                            onTouchMove={handleLongPressMove}
                            onTouchEnd={handleLongPressEnd}
                            onClick={() => {
                              if (spellsByLevel.restricted) {
                                setSelectedSpell(ALL_SPELLS.find(s => s.id === spellsByLevel.id) as SelectedSpellType)
                                setShowDisabledSpellToast(true)
                              } else if (spellsByLevel.id === 56) {
                                if (experiencedSpell && experiencedSpell.purchased >= experiencedMax) {
                                  notify(MAX_REACHED)
                                } else if (modifiedSpellListVerbals.length > 0) {
                                  setOpenExperiencedModal(true)
                                } else {
                                  notify(NO_EXPERIENCED_TARGET)
                                }
                              } else {
                                addSpellToList(spellsByLevel.id)
                              }
                            }}
                          >
                            <span
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                marginRight: '5px',
                                width: '100%',
                              }}
                            >
                              <span
                                style={{
                                  textDecoration: spellsByLevel.restricted ? 'line-through' : undefined,
                                }}
                              >
                                {spellName} {amountPurchased}
                              </span>
                              <span
                                className={spellsByLevel.restricted ? 'small ms-1' : 'text-secondary small'}
                                style={{ marginLeft: 3, color: spellsByLevel.restricted ? 'var(--sg-restricted-text)' : undefined }}
                              >
                                (cost: {spellCost})
                              </span>
                            </span>
                          </Button>
                        </Row>
                      )
                    })
                  ) : (
                    currentLevelSpells.map((spellsByLevel) => {
                      const spellName = getSpellName(spellsByLevel.id)
                      const amountPurchased = getAmountPurchased(spellsByLevel.id)
                      const spellCost =
                        spellsByClass
                          .flatMap(level => level.spells)
                          .find(spell => spell.id === spellsByLevel.id)?.cost ?? ''

                      return (
                        <Row className="d-flex justify-content-between" key={spellsByLevel.id}>
                          <Button
                            variant="unknown"
                            className="text-start border-bottom"
                            onMouseDown={e => handleLongPressStart(spellsByLevel.id, e)}
                            onMouseMove={handleLongPressMove}
                            onMouseUp={handleLongPressEnd}
                            onMouseLeave={handleLongPressEnd}
                            onTouchStart={e => handleLongPressStart(spellsByLevel.id, e)}
                            onTouchMove={handleLongPressMove}
                            onTouchEnd={handleLongPressEnd}
                            onClick={() => removeSpellFromList(spellsByLevel.id)}
                          >
                            {spellName} {amountPurchased} (cost: {spellCost})
                          </Button>
                        </Row>
                      )
                    })
                  )}
                </Accordion.Body>
              </Accordion.Item>
            </Accordion>
          )
        })}
        <div className="d-flex justify-content-center mt-3 mb-5">
          <Button variant="primary" onClick={() => {navigate(-1)}}>
            Done Editing
          </Button>
        </div>
      </Container>
    </Container>
  )
}

export default EditSpells
