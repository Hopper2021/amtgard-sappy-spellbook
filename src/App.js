import './App.css'
import React from 'react'
import HeaderBar from './components/HeaderBar.tsx'
import Home from './components/Home.tsx'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import CreateSpellList from './components/CreateSpellList.tsx'
import SpellListDetails from './components/SpellListDetails.tsx'
import EditSpells from './components/EditSpells.tsx'
import ModifySpellList from './components/ModifySpellList.tsx'
import PatchNotes from './components/PatchNotes.tsx'
import EditMartialList from './components/EditMartialList.tsx'
import LegacySpellListDetails from './components/LegacySpellListDetails.tsx'
import BugsAndFeatures from './components/BugsAndFeatures.tsx'
import Options from './components/Options.tsx'
import UseMode from './components/UseMode.tsx'
import PrintList from './components/PrintList.tsx'
import ShareList from './components/ShareList.tsx'
import OpenSharedList from './components/OpenSharedList.tsx'
import SiteNotices from './components/SiteNotices.tsx'
import PracticeList from './components/PracticeList.tsx'

// A list screen opened for a list that is not saved (an old bookmark, or the
// back button after a delete) goes to the home screen.
const SavedList = ({ children }) => {
  const { id } = useParams()
  const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
  const exists = Array.isArray(lists) && lists.some(list => list && list.id === parseInt(id || '0'))
  return exists ? children : <Navigate to="/" replace />
}

const App = () => {
  // Use mode fills the screen, so it has no header.
  const inUseMode = useLocation().pathname.startsWith('/use/')
  return (
    <>
      {!inUseMode && <HeaderBar />}
      <SiteNotices />
        <Routes>
          <Route path="/*" element={<Home />}/>
          <Route path="/listDetails/:id" element={<SavedList><SpellListDetails /></SavedList>}/>
          <Route path="/legacyListDetails/:id" element={<SavedList><LegacySpellListDetails /></SavedList>}/>
          <Route path="/createList" element={<CreateSpellList />}/>
          <Route path="/editList/:id" element={<SavedList><EditSpells /></SavedList>}/>
          <Route path="/modifyList/:id" element={<SavedList><ModifySpellList /></SavedList>}/>
          <Route path="/editMartialList/:id" element={<SavedList><EditMartialList /></SavedList>}/>
          <Route path="/patchNotes" element={<PatchNotes />}/>
          <Route path="/bugsAndFeatures" element={<BugsAndFeatures />}/>
          <Route path="/options" element={<Options />}/>
          <Route path="/use/:id" element={<SavedList><UseMode /></SavedList>}/>
          <Route path="/print/:id" element={<SavedList><PrintList /></SavedList>}/>
          <Route path="/shareList/:id" element={<SavedList><ShareList /></SavedList>}/>
          <Route path="/share/:data" element={<OpenSharedList />}/>
          <Route path="/practice/:id" element={<SavedList><PracticeList /></SavedList>}/>
        </Routes>
    </>
  )
}

export default App
