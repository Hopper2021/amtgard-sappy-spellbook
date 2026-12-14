import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import 'bootstrap/dist/css/bootstrap.min.css'
import App from './App'
import reportWebVitals from './reportWebVitals'
import { HashRouter } from 'react-router-dom'
import 'bootstrap/dist/css/bootstrap.min.css'
import { repairSavedLists } from './savedLists.ts'
import { setUpNativeApp } from './nativeApp.ts'
import { setUpTheme } from './theme.ts'
import { reopenUseMode } from './useCounts.ts'
import { moveToHttps, receiveMove } from './moveToHttps.ts'
import { setUpOfflineSite } from './offlineSite.ts'

async function start() {
  repairSavedLists()
  // The old http address moves the player to https, lists and all, and draws nothing.
  if (moveToHttps()) {
    document.getElementById('root').textContent = 'Opening the secure Swiftgard site.'
    return
  }
  // Lists that arrive in a move are brought up to date as they are added.
  if (await receiveMove()) repairSavedLists()
  setUpTheme()
  reopenUseMode()
  setUpNativeApp()
  setUpOfflineSite()

  const root = ReactDOM.createRoot(document.getElementById('root'))
  root.render(
    <React.StrictMode>
      <HashRouter basename={process.env.PUBLIC_URL}>
        <App />
      </HashRouter>
    </React.StrictMode>
  )
}
start()

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals()
