import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Col, Container, Form, Row } from 'react-bootstrap'
import { useParams } from 'react-router-dom'
import { SavedSpellList } from '../spellUses.ts'
import { PrintOptions, SIZE_ORDER, Show, SizeKey, buildPrintJob, printInBrowser, sizeName } from '../print.ts'
import { setPrintOption, useOptions } from '../options.ts'
import { printNatively, printsNatively } from '../device.ts'

// The print screen: pick a size and a few choices, see the card at real size
// (scaled to the screen), and print it. The card itself is made in src/print.ts.

const readList = (id: number): SavedSpellList | null => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return (Array.isArray(lists) && lists.find((list: any) => list && list.id === id)) || null
  } catch {
    return null
  }
}

const joinWords = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)

/** The card at real size, shrunk to fit the screen's width. */
const Preview = ({ html, page, pages }: { html: string; page: { w: number; h: number }; pages: number }) => {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const pageW = page.w * 96
  const pageH = page.h * 96
  const scale = width ? Math.min(1, width / pageW) : 0
  const fullH = pages * (pageH + 24)
  return (
    <div ref={box} className="print-preview" style={{ height: scale ? fullH * scale : 0 }}>
      {scale > 0 && (
        <iframe
          title="Print preview"
          srcDoc={html}
          tabIndex={-1}
          style={{ width: pageW, height: fullH, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0', display: 'block', pointerEvents: 'none' }}
        />
      )}
    </div>
  )
}

/** A choice that follows the size unless it is turned on or off. */
const ShowSelect = ({ id, label, value, onChange }: { id: string; label: string; value: Show; onChange: (value: Show) => void }) => (
  <Col xs={12} sm={6}>
    <Form.Label htmlFor={id} className="mb-1">
      {label}
    </Form.Label>
    <Form.Select id={id} value={value} onChange={event => onChange(event.target.value as Show)}>
      <option value="auto">Default for the size</option>
      <option value="on">On</option>
      <option value="off">Off</option>
    </Form.Select>
  </Col>
)

const PrintList = () => {
  const { id: idParam } = useParams()
  const id = parseInt(idParam || '0')
  const list = useMemo(() => readList(id), [id])
  const options = useOptions()
  const choice = options.general.print
  const [problem, setProblem] = useState('')
  const [more, setMore] = useState(false)

  const job = useMemo(() => (list ? buildPrintJob(list, choice) : null), [list, choice])
  if (!list || !job) return null

  const set =
    <K extends keyof PrintOptions>(key: K) =>
    (value: PrintOptions[K]) =>
      setPrintOption(key, value)
  const isCard = choice.size !== 'half' && choice.size !== 'full'

  const print = async () => {
    setProblem('')
    if (!printsNatively) {
      printInBrowser(job)
      return
    }
    try {
      await printNatively(job.html, `Swiftgard ${list.name}`, job.media)
    } catch {
      setProblem('The print dialog did not open. Try again, or print from swiftgard.com on a computer.')
    }
  }

  const fitLine = job.fit.ok
    ? `Text ${job.fit.pt} pt, ${job.fit.sides === 1 ? 'one side' : 'two sides'}.`
    : 'This does not fit at a readable size. Pick a bigger size or turn incantations off.'

  return (
    <Container className="p-3 pb-5" style={{ maxWidth: 900 }}>
      <h4 className="mb-1">Print</h4>
      <p className="text-body-secondary mb-3">{list.name}</p>

      <Row className="g-2 mb-2">
        <Col xs={12} sm={6}>
          <Form.Label htmlFor="printSize" className="mb-1">
            Size
          </Form.Label>
          <Form.Select id="printSize" value={choice.size} onChange={event => set('size')(event.target.value as SizeKey)}>
            {SIZE_ORDER.map(key => (
              <option key={key} value={key}>
                {sizeName(key)}
              </option>
            ))}
          </Form.Select>
        </Col>
        <Col xs={12} sm={6}>
          <Form.Label htmlFor="printPaper" className="mb-1">
            Paper
          </Form.Label>
          <Form.Select id="printPaper" value={choice.paper} onChange={event => set('paper')(event.target.value as PrintOptions['paper'])}>
            <option value="letter">Letter (8.5 x 11 in)</option>
            <option value="a4">A4 (210 x 297 mm)</option>
          </Form.Select>
        </Col>
        {isCard && (
          <Col xs={12} sm={6}>
            <Form.Label htmlFor="printOutput" className="mb-1">
              Print on
            </Form.Label>
            <Form.Select id="printOutput" value={choice.output} onChange={event => set('output')(event.target.value as PrintOptions['output'])}>
              <option value="cut">A full sheet, to cut out</option>
              <option value="card">Card-size paper</option>
            </Form.Select>
          </Col>
        )}
        <ShowSelect id="printIncantations" label="Incantations" value={choice.incantations} onChange={set('incantations')} />
        <Col xs={12} sm={6}>
          <Form.Label htmlFor="printUses" className="mb-1">
            Uses shown as
          </Form.Label>
          <Form.Select id="printUses" value={choice.uses} onChange={event => set('uses')(event.target.value as PrintOptions['uses'])}>
            <option value="circles">Circles to tick</option>
            <option value="number">A number</option>
          </Form.Select>
        </Col>
        <Col xs={12} sm={6} className="d-flex align-items-end">
          <Form.Check
            type="switch"
            id="printColour"
            label="Colour for balls and strips"
            checked={choice.colour}
            onChange={event => set('colour')(event.target.checked)}
          />
        </Col>
      </Row>
      <Button variant="link" className="px-0 mb-2" aria-expanded={more} aria-controls="printMore" onClick={() => setMore(!more)}>
        {more ? 'Fewer choices' : 'More choices'}
      </Button>
      {more && (
        <Row className="g-2 mb-3" id="printMore">
          <ShowSelect id="printMaterials" label="Materials" value={choice.materials} onChange={set('materials')} />
          <ShowSelect id="printKind" label="Type and school" value={choice.kind} onChange={set('kind')} />
          <ShowSelect id="printRules" label="Rules text (effect, limitation and notes)" value={choice.rules} onChange={set('rules')} />
          <Col xs={12} sm={6}>
            <Form.Label htmlFor="printTextSize" className="mb-1">
              Text size
            </Form.Label>
            <Form.Select id="printTextSize" value={choice.textSize} onChange={event => set('textSize')(event.target.value as PrintOptions['textSize'])}>
              <option value="auto">Automatic</option>
              <option value="smaller">Smaller</option>
              <option value="larger">Larger</option>
            </Form.Select>
          </Col>
          {isCard && choice.output === 'cut' && (
            <Col xs={12} sm={6}>
              <Form.Label htmlFor="printCopies" className="mb-1">
                Copies on the sheet
              </Form.Label>
              <Form.Select id="printCopies" value={choice.copies} onChange={event => set('copies')(event.target.value as PrintOptions['copies'])}>
                <option value="one">1</option>
                <option value="fill">As many as fit</option>
              </Form.Select>
            </Col>
          )}
          <Col xs={12} sm={6} className="d-flex align-items-end">
            <Form.Check
              type="switch"
              id="printCharge"
              label="Charge incantation at the bottom"
              checked={choice.charge}
              onChange={event => set('charge')(event.target.checked)}
            />
          </Col>
        </Row>
      )}

      <p className="mb-1">
        {job.sizeName}: {joinWords(job.shows)}.{job.copies > 1 ? ` ${job.copies} copies on the sheet.` : ''}
      </p>
      <p className={job.fit.ok ? 'mb-3' : 'mb-3 text-danger fw-semibold'} role={job.fit.ok ? undefined : 'alert'}>
        {fitLine}
      </p>

      <Button className="mb-3 px-4" onClick={print}>
        Print
      </Button>
      {problem && <Alert variant="danger">{problem}</Alert>}
      {isCard && choice.output === 'cut' && (
        <p className="text-body-secondary small">The card prints at real size on a full sheet. Cut on the corner marks{job.fit.sides === 2 ? ', then fold on the dashed line' : ''}.</p>
      )}

      <Preview html={job.preview} page={job.card} pages={job.sides} />
    </Container>
  )
}

export default PrintList
