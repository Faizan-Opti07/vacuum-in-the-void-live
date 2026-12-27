import { createApp } from './app.js'
import { environment } from './lib/config.js'

createApp().listen(environment.PORT, () => {
  console.log(`Vacuum API listening on http://localhost:${environment.PORT}`)
})
