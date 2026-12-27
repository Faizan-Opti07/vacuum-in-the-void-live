/** Terminal output that arrives line by line, like a real program printing. */
export function RevealLines({ text }: { text: string }) {
  return <>{text.split('\n').map((line, index) => <span className="reveal-line" key={index} style={{ animationDelay: `${Math.min(index, 28) * 28}ms` }}>{line}</span>)}</>
}
