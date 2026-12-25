import github from '@lobehub/icons-static-svg/icons/github.svg'
import { Clapperboard } from 'lucide-react'
import jira from 'simple-icons/icons/jira.svg'
import linear from 'simple-icons/icons/linear.svg'
import type { AccountKind } from '../../../shared/types'
import { AgentLogo } from './AgentLogo'

const SERVICE_LOGOS = { github, jira, linear }

type Service = AccountKind | 'linear' | 'jira' | 'higgsfield'

function ServiceLogo({ service }: { service: Service }): React.JSX.Element {
  switch (service) {
    case 'claude':
    case 'codex':
    case 'grok':
      return <AgentLogo agent={service} title={null} decorative />
    case 'higgsfield':
      return <Clapperboard size={14} aria-hidden="true" />
    default:
      return (
        <span
          aria-hidden="true"
          className="agent-logo"
          style={{ maskImage: `url("${SERVICE_LOGOS[service]}")` }}
        />
      )
  }
}

export function AccountSection({
  service,
  title,
  children
}: {
  service: Service
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section aria-label={title} className="card flex flex-col gap-2 p-4">
      <h3 className="flex items-center gap-2 text-[13px] font-medium text-fg">
        <ServiceLogo service={service} />
        {title}
      </h3>
      {children}
    </section>
  )
}
