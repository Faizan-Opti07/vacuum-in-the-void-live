/* Runs inside the page, after the fonts have loaded and before Chrome prints it. */
const space = sheet => sheet.querySelector('footer').offsetTop - sheet.querySelector('.sheet-body').getBoundingClientRect().bottom + sheet.getBoundingClientRect().top

function arrange() {
  // Notes get as much room as the page has.
  const tasks = document.querySelector('.task').closest('.sheet')
  for (let height = 21; height >= 11 && space(tasks) < 6; height -= 1) tasks.style.setProperty('--note', `${height}mm`)

  // Answers: start a new page when a block does not fit any more.
  let sheet = document.querySelector('[data-fill]')
  for (const block of [...sheet.querySelector('.sheet-body').children].slice(2)) {
    const body = sheet.querySelector('.sheet-body')
    if (body !== block.parentElement) body.append(block)
    let later = []
    for (let item = block.nextElementSibling; item; item = item.nextElementSibling) later.push(item)
    later.forEach(item => item.remove())
    if (space(sheet) < 4) {
      const next = sheet.cloneNode(true)
      next.querySelector('.sheet-body').replaceChildren(block)
      next.querySelector('footer span:last-child').textContent = Number(sheet.querySelector('footer span:last-child').textContent) + 1
      sheet.after(next)
      sheet = next
    }
    sheet.querySelector('.sheet-body').append(...later)
  }

  // Tell the build when something still does not fit.
  document.querySelectorAll('.sheet:not(.cover)').forEach((page, index) => {
    if (space(page) < 0) page.insertAdjacentHTML('beforeend', `<a class="field tick" style="position:absolute;top:0" href="https://field.invalid/full/${index + 2}/page">&nbsp;</a>`)
  })
}
arrange()
