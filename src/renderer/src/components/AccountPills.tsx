import { Check } from 'lucide-react'
import type { AccountOption } from '../../../shared/start-accounts'
import type { LimitSnapshot } from '../../../shared/types'
import { accountTooltip, snapshotOf } from '../limits'
import { StartAccount } from './StartAccount'

export function AccountPills({
  accounts,
  value,
  best,
  limits,
  now,
  frozen,
  disabled,
  onChoose
}: {
  accounts: AccountOption[]
  value: string | undefined
  best: string | undefined
  limits: LimitSnapshot[]
  now: number
  frozen: (accountId: string) => boolean
  disabled: boolean
  onChoose: (accountId: string) => void
}): React.JSX.Element {
  return (
    <>
      {accounts.map((account) => (
        <button
          key={account.id}
          type="button"
          role="radio"
          aria-checked={value === account.id}
          disabled={disabled || frozen(account.id)}
          title={accountTooltip(snapshotOf(limits, account.id), new Date(now))}
          onClick={() => onChoose(account.id)}
          className="option-card"
        >
          <StartAccount
            account={account}
            now={now}
            snapshot={snapshotOf(limits, account.id)}
            best={best === account.id}
            frozen={frozen(account.id)}
          />
          {value === account.id && <Check aria-hidden className="ml-auto" />}
        </button>
      ))}
    </>
  )
}
