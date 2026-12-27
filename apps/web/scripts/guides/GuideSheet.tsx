import type { ReactNode } from 'react'
import { isOffensive } from '@/features/ethics/pledge'
import { labTasks } from '@/features/labs/catalog/labTasks'
import type { Lab } from '@/features/labs/catalog/labs'
import { LabArt } from '@/features/labs/LabArt'
import { guides } from '@/features/labs/guide/guides'
import { Flow, PictureView } from '@/features/labs/guide/parts'
import { playGuide } from '@/features/labs/guide/play'
import { photoOf } from '@/features/labs/photos'
import { fieldUrl } from './pdfFields'

/** An empty link that pdfFields.ts turns into a real form field of the PDF. */
const Field = ({ kind, name, label }: { kind: 'tick' | 'note' | 'line' | 'cover'; name: string; label: string }) => <a className={`field ${kind}`} href={fieldUrl(kind, name, label)}>&nbsp;</a>

function Page({ lab, number, fill, children }: { lab: Lab; number: number; fill?: boolean; children: ReactNode }) {
  return <section className="sheet" data-fill={fill ? '' : undefined}><div className="sheet-body">{children}</div><footer><span>Vacuum in the Void</span><b>{lab.title}</b><span>{number}</span></footer></section>
}

/** The PDF of one lab: cover, preparation, tasks, and the answers on their own pages at the end. */
export function GuideSheet({ lab, photo }: { lab: Lab; photo: string }) {
  const guide = guides[lab.slug]
  const tasks = labTasks[lab.slug]
  const solved = playGuide(lab.slug)
  const credit = photoOf(lab)

  const answer = (index: number) => {
    const task = guide.tasks[index]
    const steps = task.steps ?? (tasks[index].shell ? [tasks[index].hint] : [])
    return (
      <article className="answer" id={`answer-${index + 1}`} key={index}>
        <header><i>{index + 1}</i><h3>{tasks[index].title}</h3><a href={`#task-${index + 1}`}>Back to the task</a></header>
        <div className="answer-body">
          {steps.length > 0 && <div className="steps"><b>On the screen</b>{steps.length === 1 ? <p>{steps[0]}</p> : <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>}</div>}
          <PictureView picture={solved[index].picture} most={13} />
          <p className="look">{guide.tasks[index].look}</p>
          <p className="why"><b>At work:</b> {tasks[index].why}</p>
          <Field kind="cover" name={String(index + 1)} label={`Open answer ${index + 1}`} />
        </div>
      </article>
    )
  }

  return (
    <div className={`guide tone-${lab.tone}`}>
      <section className="sheet cover">
        <div className="cover-photo"><img src={photo} alt="" data-photo="" /><div className="cover-art"><LabArt slug={lab.slug} /></div></div>
        <div className="cover-text">
          <p className="meta">{lab.category}<i />{lab.difficulty}<i />{lab.duration} min<i />{lab.xp} XP</p>
          <h1>{lab.title}</h1>
          <p className="idea">{guide.idea}</p>
          <h2>The way through</h2>
          <Flow steps={guide.flow} />
        </div>
        <footer><span>Vacuum in the Void · lab guide</span><span>Photo: {credit.shows}, {credit.by} ({credit.licence})</span></footer>
      </section>

      <Page lab={lab} number={2}>
        <h2 id="start">How to use this guide</h2>
        <ol className="ladder">
          <li><b>Try</b><span>Open the lab and work on the task. Ten minutes are enough.</span></li>
          <li><b>Write</b><span>Type in this PDF what you tried. Your notes stay in the file when you save it.</span></li>
          <li><b>Look</b><span>Only then go to the answers. They are on the last pages.</span></li>
        </ol>
        <h2>Three words you will need</h2>
        <dl className="words">{guide.words.map(([word, meaning]) => <div key={word}><dt>{word}</dt><dd>{meaning}</dd></div>)}</dl>
        <aside className="trap"><h3>A common trap</h3><p>{guide.trap}</p></aside>
        {isOffensive(lab) && <aside className="rules"><h3>Only with permission</h3><p>These techniques are for systems you own or have written permission to test. Everywhere else they are a crime, also when you mean well. In this lab every target is simulated.</p></aside>}
        <h2>When you have finished, you can</h2>
        <ul className="goals">{lab.objectives.map((item, index) => <li key={item}><Field kind="tick" name={`goal${index + 1}`} label={item} />{item}</li>)}</ul>
        <p className="after">Tick them off at the end, when you could explain them to a friend.</p>
      </Page>

      <Page lab={lab} number={3}>
        <h2>Your tasks</h2>
        {tasks.map((task, index) => (
          <article className="task" id={`task-${index + 1}`} key={task.title}>
            <header><i>{index + 1}</i><h3>{task.title}</h3></header>
            <p>{task.instruction}</p>
            <p className="think">{guide.tasks[index].think}</p>
            <p className="nudge"><b>A nudge, if you are stuck:</b> {guide.tasks[index].nudge}</p>
            <div className="notes"><small>What I tried, and what happened</small><Field kind="note" name={String(index + 1)} label={`What I tried in task ${index + 1}`} /></div>
            <div className="task-end"><Field kind="tick" name={`tried${index + 1}`} label={`I tried task ${index + 1}`} /><span>I tried it</span><a href={`#answer-${index + 1}`}>Go to answer {index + 1}</a></div>
          </article>
        ))}
      </Page>

      {/* layout.js moves these blocks to a new page when one is full. */}
      <Page lab={lab} number={4} fill>
        <div className="stop"><h2>Stop. Did you try it first?</h2><p>An answer you worked for stays in your head. An answer you only read is gone tomorrow.</p></div>
        {[0, 1, 2].map(answer)}
        <article className="final"><h2>The final question is yours</h2><p>{lab.checkpoint.question}</p><Field kind="line" name="final" label="My answer to the final question" /><small>{lab.checkpoint.hint} Type the same answer in the lab to earn {lab.xp} XP.</small></article>
      </Page>
    </div>
  )
}
