/* Every text about moves and rounds. The numbers are the names of the techniques in MITRE ATT&CK, the list security teams use all over the world. */
import { GOAL, links, targetOf, VALUE, WARNED, type Battle, type LinkId, type Machine, type Move, type Outcome, type Place } from './rules'

export const placeNames: Record<Place, string> = { net: 'Internet', web: 'Website', pc: 'Staff PC', files: 'File server', db: 'Database' }
const the = (place: Place) => `the ${placeNames[place].replace(/^(Website|File server|Database)$/, name => name.toLowerCase()).replace('Staff', 'staff')}`
export const linkName = (link: LinkId) => links[link].map(place => placeNames[place]).join(' – ')
const upper = (text: string) => text[0].toUpperCase() + text.slice(1)

/** What a move does, in a few words, for the player who is about to choose it. */
export function describe(move: Move, state: Battle): { title: string; text: string } {
  const inside = 'at' in move && state.held[move.at] > 0
  switch (move.type) {
    case 'exploit': return state.patched.includes(move.at)
      ? { title: 'Use your unknown flaw', text: 'Gets in although all updates are installed. Works once.' }
      : { title: 'Use a known flaw', text: 'Gets in if the updates are still missing.' }
    case 'login': return { title: 'Sign in with a stolen password', text: 'Looks like normal work in the logs.' }
    case 'phish': return { title: 'Send a fake email', text: 'Somebody on the staff opens it, unless they are warned.' }
    case 'dump': return { title: 'Copy saved passwords', text: 'Opens other machines that ask for a password only.' }
    case 'hide': return { title: 'Install a back door', text: 'You survive the first restore of this machine.' }
    case 'prepare': return { title: 'Search for an unknown flaw', text: 'It beats a machine that has all updates, once.' }
    case 'patch': return { title: 'Install updates', text: inside ? 'Closes the known flaws. Red is already in and stays.' : 'Closes the known flaws for the rest of the game.' }
    case 'mfa': return { title: 'Ask for a second factor', text: inside ? 'Stolen passwords stop working here. Red is already in and stays.' : 'Stolen passwords stop working here.' }
    case 'restore': return state.held[move.at] === 2
      ? { title: 'Restore from the backup', text: 'Removes the back door. Throwing Red out takes a second restore.' }
      : { title: 'Restore from the backup', text: 'Throws Red out of this machine.' }
    case 'watch': return { title: 'Watch the logs', text: inside ? 'Catches Red copying passwords or hiding here.' : 'Catches Red breaking in here this round.' }
    case 'cut': return { title: `Close ${linkName(move.link)}`, text: 'Red cannot use this way any more.' }
    case 'warn': return { title: 'Warn the staff', text: `Nobody opens fake emails for ${WARNED} rounds.` }
    case 'reset': return { title: 'Change all passwords', text: 'The stolen ones are worth nothing any more.' }
    default: return { title: 'Wait', text: 'Do nothing in this round.' }
  }
}

const hidingPlaces: Record<Machine, string> = { web: 'T1505.003', pc: 'T1547', files: 'T1053', db: 'T1053' }
/** The entry in MITRE ATT&CK: techniques for Red, mitigations for Blue. */
export function reference(move: Move): string | null {
  switch (move.type) {
    case 'exploit': return move.at === 'web' ? 'T1190' : 'T1210'
    case 'login': return 'T1078'
    case 'phish': return 'T1566'
    case 'dump': return 'T1003'
    case 'hide': return hidingPlaces[move.at]
    case 'prepare': return 'T1587.004'
    case 'patch': return 'M1051'
    case 'mfa': return 'M1032'
    case 'restore': return 'M1053'
    case 'watch': return 'M1047'
    case 'cut': return 'M1030'
    case 'warn': return 'M1017'
    case 'reset': return 'M1027'
    default: return null
  }
}
export const referenceLink = (id: string) => `https://attack.mitre.org/${id[0] === 'T' ? 'techniques' : 'mitigations'}/${id.replace('.', '/')}/`

function redStory({ red, result, after }: Outcome): string {
  const at = targetOf(red)
  const place = at ? the(at) : ''
  if (result === 'caught') return red.type === 'phish' ? 'A fake email was opened, but the attack was stopped on the staff PC at once.' : `Red was seen on ${place} and thrown out.`
  switch (red.type) {
    case 'exploit':
      if (result === 'cut') return `Red wanted to go on to ${place}, but the way had just been closed.`
      if (result === 'patched') return `Red tried a known flaw on ${place}. The update had just been installed.`
      return after.patched.includes(red.at) ? `Red used the unknown flaw and is on ${place} now.` : `Red used a known flaw and is on ${place} now.`
    case 'login':
      if (result === 'cut') return `Red had a password for ${place}, but the way had just been closed.`
      if (result === 'reset') return `Red tried a stolen password on ${place}. It had just been changed.`
      if (result === 'mfa') return `Red had the password for ${place}, but not the second factor.`
      return `Red signed in to ${place} with a stolen password.`
    case 'phish': return result === 'warned' ? 'Red sent a fake email. The staff had just been warned and reported it.' : 'Somebody opened a fake email. Red is on the staff PC now.'
    case 'dump': return `Red copied the passwords that were saved on ${place}.`
    case 'hide': return `Red installed a back door on ${place}.`
    case 'prepare': return 'Red found a flaw that nobody else knows.'
    default: return 'Red waited.'
  }
}
function blueStory({ blue, red, result, restored, before, after }: Outcome): string {
  switch (blue.type) {
    case 'patch': return `Blue installed the updates on ${the(blue.at)}.${after.held[blue.at] && before.held[blue.at] ? ' Red was already in and stays.' : ''}`
    case 'mfa': return `Blue asks for a second factor on ${the(blue.at)} from now on.`
    case 'restore': return restored === 'back-door' ? `Blue restored ${the(blue.at)}. Red came back through the back door, which is gone now.` : `Blue restored ${the(blue.at)} from the backup. Red is out.`
    case 'watch': return result === 'caught' ? `Blue was watching ${the(blue.at)}.` : red.type === 'login' && red.at === blue.at && result === 'done' ? `Blue watched ${the(blue.at)}, but a real password looks like normal work.` : `Blue watched ${the(blue.at)}. Nothing happened there.`
    case 'cut': return `Blue closed the way ${linkName(blue.link)}.`
    case 'warn': return `Blue warned the staff. It helps up to round ${after.warnedUntil}.`
    case 'reset': return 'Blue changed all passwords.'
    default: return 'Blue waited.'
  }
}
/** What a real security team can take from the round. */
function lesson({ red, blue, result, after }: Outcome): string {
  switch (result) {
    case 'caught': return 'Logs only help when somebody looks at them.'
    case 'patched': return 'Attackers look for machines that are late with an update. Machines on the internet come first.'
    case 'mfa': return 'A second factor stops a stolen password, also when nobody knows that it was stolen.'
    case 'warned': return 'Staff who report a fake email protect everybody else who got it.'
    case 'reset': return 'After a break-in, change every password that was saved on the machine.'
    case 'cut': return 'Machines that do not need each other should not reach each other.'
    default:
  }
  if (result === 'done') switch (red.type) {
    case 'exploit': return after.patched.includes(red.at) ? 'No update exists for an unknown flaw. Closed ways and somebody who watches still help.' : 'Known flaws have an update. Install it first on the machines that others can reach.'
    case 'login': return 'Nobody notices a real password in the logs. A second factor would have stopped it.'
    case 'phish': return 'Somebody always clicks. Plan for it: one PC must not open the whole company.'
    case 'dump': return 'Do not sign in with an admin account on a normal PC: its password may stay there.'
    case 'hide': return 'After a break-in, look for new accounts, scheduled tasks and programs that start by themselves.'
    default:
  }
  if (blue.type === 'restore') return 'A backup only helps if you have tried to restore it before.'
  if (blue.type === 'reset') return 'After a break-in, change every password that was saved on the machine.'
  return red.type === 'prepare' ? 'You cannot see this step from outside. Only layers of protection help against it.' : 'Quiet rounds are the time to get ready.'
}
export interface Story { red: string; blue: string; lesson: string }
export const tell = (outcome: Outcome): Story => ({ red: redStory(outcome), blue: blueStory(outcome), lesson: lesson(outcome) })

/** Where the stolen data came from, the largest part first. */
export function leaks(rounds: Outcome[]) {
  return (Object.keys(VALUE) as Machine[])
    .map(at => { const held = rounds.filter(({ after }) => after.held[at] > 0); return { at, gb: held.length * VALUE[at], rounds: held.map(({ round }) => round) } })
    .filter(({ gb }) => gb > 0).sort((a, b) => b.gb - a.gb)
}
/** One sentence about what the losing side could try next time. */
export function advice(battle: Battle, rounds: Outcome[]): string {
  if (battle.winner === 'red') {
    const [most] = leaks(rounds)
    if (!most) return 'Try to stay longer: the last rounds often turn a match.'
    const ignored = rounds.filter(({ blue }) => 'at' in blue && blue.at === most.at).length === 0
    return `${upper(the(most.at))} lost the most data: ${most.gb} GB. ${ignored ? 'Blue never looked after it.' : `Red held it for ${most.rounds.length} ${most.rounds.length === 1 ? 'round' : 'rounds'}.`}`
  }
  const caught = rounds.filter(({ result }) => result === 'caught').length
  if (caught > 2) return `Red was caught ${caught} times. A stolen password does not show up in the logs.`
  if (!rounds.some(({ after }) => after.held.db)) return 'Red never reached the database, which holds the most data.'
  if (!rounds.some(({ red }) => red.type === 'hide')) return 'Red never installed a back door, so one restore was always enough.'
  return `Red needed ${GOAL - battle.stolen} GB more.`
}
