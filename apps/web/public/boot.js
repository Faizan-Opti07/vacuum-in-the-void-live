/* Runs before anything is drawn. It chooses the colours of the opening splash and shows it once per browser tab, so a reload stays fast. */
(function () {
  var root = document.documentElement
  try {
    var theme = localStorage.getItem('vitv-theme')
    if (theme) root.dataset.theme = theme
    if (sessionStorage.getItem('vitv-splash')) return
    sessionStorage.setItem('vitv-splash', 'seen')
  } catch (error) { return } // Without storage it would come back on every page.
  performance.mark('splash')
  root.dataset.splash = 'show'
})()
