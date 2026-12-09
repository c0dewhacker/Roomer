import { useState } from 'react'
import { Dices, Clock, XCircle, ArrowUp, ArrowDown } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  useAvailableBallots, useMyBallotEntries, useEnterBallot, useWithdrawBallotEntry, useDeclineBallotEntry,
  useAcceptBallotOffer, useLeaveBallotWaitlist, useUpdateBallotPreferences,
} from '@/hooks/useBallots'
import { formatCalendarDate, formatDateRange } from '@/lib/utils'
import type { BallotEntryStatus, BallotRun } from '@/types'

const ENTRY_STATUS_LABEL: Record<BallotEntryStatus, string> = {
  ENTERED: 'Entered — awaiting draw',
  WON: 'Won',
  DECLINED: 'Declined',
  LOST: 'Not selected',
  WAITLISTED: 'Waitlisted',
  OFFERED: 'Offer awaiting response',
  WITHDRAWN: 'Left waitlist',
  CANCELLED: 'Run cancelled',
  EXPIRED: 'Offer expired',
  REVOKED: 'Revoked',
}

const ENTRY_STATUS_VARIANT: Record<BallotEntryStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  ENTERED: 'outline', OFFERED: 'default', WON: 'default', DECLINED: 'destructive', LOST: 'secondary', WAITLISTED: 'secondary', REVOKED: 'destructive', WITHDRAWN: 'secondary', CANCELLED: 'secondary', EXPIRED: 'secondary',
}

function PreferencesDialog({ run, onClose }: { run: BallotRun | null; onClose: () => void }) {
  const [selected, setSelected] = useState<string[]>(run?.myEntry?.preferredBuildingIds ?? [])
  const [fallback, setFallback] = useState(run?.myEntry?.allowOtherBuildings ?? false)
  const enter = useEnterBallot()
  const update = useUpdateBallotPreferences()
  if (!run) return null
  const rules = run.rules ?? run.ballot
  const buildings = run.availableBuildings ?? []
  const required = rules?.preferenceMode === 'REQUIRED'
  const move = (id: string, direction: -1 | 1) => {
    const index = selected.indexOf(id)
    const next = [...selected]
    const other = index + direction
    if (other < 0 || other >= next.length) return
    ;[next[index], next[other]] = [next[other], next[index]]
    setSelected(next)
  }
  const submit = () => {
    const preferences = { preferredBuildingIds: selected, allowOtherBuildings: selected.length === 0 || (!!rules?.allowUnlistedFallback && fallback) }
    if (run.myEntry?.status === 'ENTERED') {
      update.mutate({ entryId: run.myEntry.id, preferences }, { onSuccess: onClose })
    } else {
      enter.mutate({ runId: run.id, preferences }, { onSuccess: onClose })
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Building preferences · {run.ballot?.name}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Choose acceptable buildings in preference order. You will remain waitlisted for your choices if none is available at the draw.</p>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {buildings.map((building) => {
            const position = selected.indexOf(building.id)
            return <div key={building.id} className="flex items-center gap-2 rounded border p-2 text-sm">
              <Button size="sm" variant={position >= 0 ? 'default' : 'outline'} onClick={() => setSelected(position >= 0 ? selected.filter((id) => id !== building.id) : [...selected, building.id])}>
                {position >= 0 ? `#${position + 1}` : 'Add'}
              </Button>
              <span className="flex-1">{building.name}</span>
              {position >= 0 && <>
                <Button size="icon" variant="ghost" aria-label={`Move ${building.name} up`} disabled={position === 0} onClick={() => move(building.id, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Move ${building.name} down`} disabled={position === selected.length - 1} onClick={() => move(building.id, 1)}><ArrowDown className="h-4 w-4" /></Button>
              </>}
            </div>
          })}
        </div>
        {rules?.allowUnlistedFallback && selected.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fallback} onChange={(event) => setFallback(event.target.checked)} /> Accept another eligible building if none of my choices is available</label>}
        {!required && selected.length === 0 && <p className="text-xs text-muted-foreground">With no preference selected, any eligible building is acceptable.</p>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={(required && selected.length === 0) || enter.isPending || update.isPending} onClick={submit}>{run.myEntry ? 'Save preferences' : 'Enter ballot'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// slotStartsAt/slotEndsAt are date-only fields (UTC midnight of the day
// picked, no meaningful time-of-day — see ballot.ts's computeSlotDates),
// same convention as RecurringBookingRule/BuildingLease's date fields.
// formatCalendarDate re-anchors them as local midnight before formatting;
// new Date(iso).toLocaleDateString() shifts the date itself back a day for
// any viewer behind UTC.
function formatSlotRange(startIso: string, endIso: string): string {
  const startLabel = formatCalendarDate(startIso)
  const endLabel = formatCalendarDate(endIso)
  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`
}

function OpenBallotsTab() {
  const [preferenceRun, setPreferenceRun] = useState<BallotRun | null>(null)
  const { data: runs, isLoading } = useAvailableBallots()
  const enter = useEnterBallot()
  const withdraw = useWithdrawBallotEntry()

  if (isLoading) return <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>
  if (!runs || runs.length === 0) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No ballots are open for entry right now.</CardContent></Card>
  }

  return (<>
    <div className="space-y-3">
      {runs.map((r) => {
        const entered = r.myEntry?.status === 'ENTERED'
        // The hourly draw sweep can lag registrationClosesAt by up to ~an
        // hour, and the backend list endpoint doesn't filter out a run in
        // that gap — without this check "Enter" stayed clickable the whole
        // time, and only submitting it revealed registration had actually
        // closed.
        const registrationClosed = new Date().getTime() >= new Date(r.registrationClosesAt).getTime()
        return (
          <Card key={r.id}>
            <CardContent className="py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium">{r.ballot?.name}</p>
                <p className="text-sm text-muted-foreground mt-1">Slot: {formatSlotRange(r.slotStartsAt, r.slotEndsAt)}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                  <Clock className="h-3 w-3" />
                  {registrationClosed
                    ? 'Registration closed — draw pending'
                    : `Registration closes ${new Date(r.registrationClosesAt).toLocaleString()}`}
                </p>
              </div>
              <div className="shrink-0">
                {entered ? (
                  // Withdraw has no registration-closed gate on the backend
                  // (DELETE /runs/:runId/enter only checks the entry hasn't
                  // been drawn yet) — a user can still back out during the
                  // gap before the hourly draw sweep reaches this run, so
                  // this button is deliberately NOT disabled by
                  // registrationClosed the way Enter is below.
                  <div className="flex gap-2">
                    {(r.rules?.preferenceMode ?? r.ballot?.preferenceMode) !== 'DISABLED' && <Button size="sm" variant="outline" disabled={registrationClosed} onClick={() => setPreferenceRun(r)}>Preferences</Button>}
                    <Button size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate(r.id)}>Withdraw</Button>
                  </div>
                ) : (
                  <Button size="sm" disabled={enter.isPending || registrationClosed} onClick={() => {
                    if ((r.rules?.preferenceMode ?? r.ballot?.preferenceMode) === 'DISABLED') enter.mutate({ runId: r.id })
                    else setPreferenceRun(r)
                  }}>
                    Enter
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
    <PreferencesDialog key={preferenceRun?.id ?? 'none'} run={preferenceRun} onClose={() => setPreferenceRun(null)} />
  </>)
}

function MyEntriesTab() {
  const { data: entries, isLoading } = useMyBallotEntries()
  const decline = useDeclineBallotEntry()
  const accept = useAcceptBallotOffer()
  const leave = useLeaveBallotWaitlist()

  if (isLoading) return <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
  if (!entries || entries.length === 0) {
    return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">You haven't entered any ballots yet.</CardContent></Card>
  }

  return (
    <div className="space-y-3">
      {entries.map((e) => (
        <Card key={e.id}>
          <CardContent className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{e.run?.ballot?.name}</span>
                <Badge variant={ENTRY_STATUS_VARIANT[e.status]} className="text-xs">
                  {ENTRY_STATUS_LABEL[e.status]}{e.status === 'WAITLISTED' && e.currentWaitlistPosition ? ` · draw priority #${e.currentWaitlistPosition}` : ''}
                </Badge>
              </div>
              {(e.status === 'WON' || e.status === 'OFFERED') && e.asset && e.booking && (
                <p className="text-sm text-muted-foreground mt-1">
                  {e.asset.name} · {formatDateRange(e.booking.startsAt, e.booking.endsAt, e.booking.resolvedTimezone)}
                </p>
              )}
              {!!e.preferredBuildingNames?.length && <p className="text-xs text-muted-foreground mt-1">Choices: {e.preferredBuildingNames.join(' → ')}{e.allowOtherBuildings ? ' → any other eligible building' : ' (strict)'}</p>}
              {e.status === 'OFFERED' && e.offerExpiresAt && <p className="text-xs text-muted-foreground mt-1">Respond by {new Date(e.offerExpiresAt).toLocaleString()}</p>}
              {e.status === 'WAITLISTED' && <p className="text-xs text-muted-foreground mt-1">Draw priority is overall; promotion also depends on which buildings you accept and which place becomes available.</p>}
            </div>
            {e.status === 'WAITLISTED' && <AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={leave.isPending}>Leave waitlist</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Leave this waitlist?</AlertDialogTitle><AlertDialogDescription>You will no longer be considered if a place becomes available in this run.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Stay waitlisted</AlertDialogCancel><AlertDialogAction onClick={() => leave.mutate(e.id)}>Leave waitlist</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}
            {e.status === 'OFFERED' && <div className="flex gap-2"><Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(e.id)}>Accept</Button><Button size="sm" variant="outline" disabled={decline.isPending} onClick={() => decline.mutate(e.id)}>Decline</Button></div>}
            {e.status === 'WON' && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="outline" disabled={decline.isPending} className="shrink-0">
                    <XCircle className="h-3.5 w-3.5 mr-1" /> Give up place
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Give up this ballot place?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Your {e.asset?.name} booking will be cancelled. The ballot's promotion setting determines whether the next waitlisted person is assigned automatically or an admin reviews the place. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={() => decline.mutate(e.id)}
                    >
                      Give up place
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

export default function BallotsPage() {
  const [tab, setTab] = useState<'open' | 'mine'>('open')

  return (
    <div className="p-6 space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Dices className="h-6 w-6" />
          Ballots
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Enter open draws for scarce assets like parking — winners are picked at random once registration closes.
        </p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'open' | 'mine')}>
        <TabsList>
          <TabsTrigger value="open">Open ballots</TabsTrigger>
          <TabsTrigger value="mine">My entries</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'open' ? <OpenBallotsTab /> : <MyEntriesTab />}
    </div>
  )
}
