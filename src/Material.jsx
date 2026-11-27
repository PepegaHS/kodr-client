import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { safeUrl } from './domain'

export function Material({ children }) {
  return <div className="material">
    <Markdown skipHtml remarkPlugins={[remarkGfm]} urlTransform={safeUrl}
      components={{
        a: ({ href, children }) => href
          ? <a href={href} target="_blank" rel="noreferrer">{children}</a>
          : <span>{children}</span>,
        img: ({ alt }) => alt ? <span>{alt}</span> : null,
      }}>
      {children || ''}
    </Markdown>
  </div>
}

