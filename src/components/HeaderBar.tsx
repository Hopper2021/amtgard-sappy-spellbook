import { Button, Dropdown } from 'react-bootstrap'
import { Navbar, Container } from 'react-bootstrap'
import { useNavigate } from 'react-router-dom'
import { IoEllipsisVertical } from "react-icons/io5"
import { IoIosArrowBack } from "react-icons/io"
import { IS_APK } from '../appConstants'

const HeaderBar = () => {
  const navigate = useNavigate()
  const currentSetting = localStorage.getItem('enableTips')

  const changeTipsSettings = () => {
    if (currentSetting === 'true') {
      localStorage.setItem('enableTips', 'false')
    } else {
      localStorage.setItem('enableTips', 'true')
    }

    window.location.reload()
  }

  return (
    <>
      {/* header-bar (src/index.css) keeps the buttons below the status bar in the app. */}
      <Navbar className="d-flex header-bar" bg="primary" variant="dark">
        <Container className="align-items-center" >
            <Button
              className="align-items-center p-1"
              onClick={() => {
                if (window.history.length > 1) {
                  navigate(-1)
                } else {
                  navigate('/')
                }
              }}>
                <IoIosArrowBack size={30} color="white" />
            </Button>
            <Navbar.Brand href="/" className="m-0">Swiftgard</Navbar.Brand>
            <Dropdown drop="start" className="mt-auto mb-1">
              <Dropdown.Toggle bsPrefix="custom-dropdown-toggle">
                <IoEllipsisVertical size={25} className="me-0" color="white"/>
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={() => navigate('/patchNotes')}>{IS_APK ? 'Patch Notes' : 'Download App'}</Dropdown.Item>
                <Dropdown.Item onClick={() => changeTipsSettings()}>
                  {currentSetting === 'true' ? 'Disable' : 'Enable'} Tips
                </Dropdown.Item>
                <Dropdown.Item onClick={() => navigate('/bugsAndFeatures')}>Bug reporting</Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
        </Container>
      </Navbar>
    </>
  )
}

export default HeaderBar
