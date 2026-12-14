import React, { useEffect, useState } from 'react'
import { Button, Container } from 'react-bootstrap'
import { useNavigate, useParams } from 'react-router-dom'
import { CURRENT_AMTGARD_VERSION } from '../appConstants'
import { ListCheck, addLists, listFromPayload, listPath, sameSavedList } from '../shareLists.ts'

// Opened from a share link (src/shareLists.ts): shows the list and asks
// before adding it.

const OpenSharedList = () => {
  const { data } = useParams()
  const navigate = useNavigate()
  const [check, setCheck] = useState<ListCheck | null>(null)

  useEffect(() => {
    let current = true
    listFromPayload(data || '').then(result => current && setCheck(result))
    return () => {
      current = false
    }
  }, [data])

  const home = () => navigate('/', { replace: true })

  if (!check) return <Container className="p-3">Opening the list.</Container>

  if (!check.ok) {
    return (
      <Container className="p-3" style={{ maxWidth: 600 }}>
        <h4 className="mb-3">A shared list</h4>
        <p role="alert">
          {check.problem === 'newer'
            ? 'This list was made with a newer version of Swiftgard. Update Swiftgard, then open the link again.'
            : 'This link is not complete. Ask for the link again.'}
        </p>
        <Button onClick={home}>Go to my lists</Button>
      </Container>
    )
  }

  const list = check.list
  const already = sameSavedList(list)
  const add = () => {
    const [id] = addLists([list])
    navigate(listPath(list, id), { replace: true })
  }

  return (
    <Container className="p-3" style={{ maxWidth: 600 }}>
      <h4 className="mb-3">A shared list</h4>
      <p className="fs-5 mb-0">{list.name}</p>
      <p className="text-body-secondary">
        {list.class}, level {list.maxLevel}
        {list.lookThePart ? ', Look The Part' : ''}
      </p>
      {list.version === undefined && <p>This list is from before Swiftgard kept the rulebook version, so it opens read-only.</p>}
      {list.version !== undefined && list.version !== CURRENT_AMTGARD_VERSION && (
        <p>
          It was made for Amtgard {list.version}. Adding it brings it up to {CURRENT_AMTGARD_VERSION}.
        </p>
      )}
      {already !== null ? (
        <>
          <p>You already have this list.</p>
          <div className="d-flex gap-2 flex-wrap">
            <Button onClick={() => navigate(listPath(list, already), { replace: true })}>Open it</Button>
            <Button variant="outline-secondary" onClick={add}>
              Add a copy
            </Button>
          </div>
        </>
      ) : (
        <div className="d-flex gap-2 flex-wrap">
          <Button onClick={add}>Add to my lists</Button>
          <Button variant="outline-secondary" onClick={home}>
            Cancel
          </Button>
        </div>
      )}
    </Container>
  )
}

export default OpenSharedList
