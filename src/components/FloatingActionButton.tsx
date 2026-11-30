import React from 'react'
import { Button } from 'react-bootstrap'
import { LuCirclePlus } from "react-icons/lu"
import { useNavigate } from 'react-router-dom'

const FloatingActionButton = () => {
  const navigate = useNavigate()

  // safe-fab (src/index.css) keeps the button above the navigation bar in the app.
  return (
    <Button
        variant="dark"
        className="position-fixed bottom-0 end-0 safe-fab rounded-circle d-flex justify-content-center align-items-center"
        style={{ width: '60px', height: '60px' }}
        onClick={() => navigate('/createList')}
    >
        <LuCirclePlus size={22} color="white" />
    </Button>
  )
}

export default FloatingActionButton
