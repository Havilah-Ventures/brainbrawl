'use client';

import type { CommandError } from '@quizcrown/contracts';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import formStyles from '@/components/ui/form.module.css';
import { Segmented } from '@/components/ui/segmented';
import { tc } from '@/copy/crew';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import type { CrewHome, CrewMemberShown } from '@/server/commands/crew';
import {
  deleteCrewAction,
  leaveCrewAction,
  makeRejoinLinkAction,
  removeMemberAction,
  renameCrewAction,
  renameMemberAction,
  resetCodeAction,
  setDeadlineAction,
} from './actions';
import { CrewAvatar } from './parts';
import { Sheet } from './sheet';
import styles from './crew.module.css';

type View =
  | { at: 'menu' }
  | { at: 'rename' }
  | { at: 'members' }
  | { at: 'memberName'; member: CrewMemberShown }
  | { at: 'rejoin'; member: CrewMemberShown; link: string | null }
  | { at: 'deadline' };

type Confirm = { kind: 'delete' } | { kind: 'remove'; member: CrewMemberShown } | null;

/**
 * C6 · Owner tools (design guide §20): rename, members (rename, remove, a rejoin link), the
 * defence deadline, a new invite code, and delete. The owner can never hand the crown to anyone.
 */
export function OwnerSheet({
  open,
  crew,
  origin,
  onChange,
  onClose,
}: {
  open: boolean;
  crew: CrewHome;
  origin: string;
  onChange: (crew: CrewHome) => void;
  onClose: () => void;
}) {
  const fieldId = useId();
  const [view, setView] = useState<View>({ at: 'menu' });
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const [status, setStatus] = useState('');
  const [confirm, setConfirm] = useState<Confirm>(null);

  function go(next: View, text = '') {
    setView(next);
    setDraft(text);
    setError(null);
    setStatus('');
  }
  function close() {
    go({ at: 'menu' });
    onClose();
  }

  async function run<T>(
    action: () => Promise<{ ok: true; value: T } | { ok: false; error: CommandError }>,
    done: (value: T) => void,
  ) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      // A screen a step behind (a member already gone): reload what the database holds.
      if (result.error === 'stale') window.location.reload();
      else setError(result.error);
      return;
    }
    done(result.value);
  }

  const others = crew.members.filter((m) => !m.isMe);
  const errorLine = error ? (
    <p className={cn(formStyles.message, formStyles.error)} role="alert">
      {errorText(error)}
    </p>
  ) : null;

  const nameField = (label: string, save: () => void) => (
    <form
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={fieldId}>
          {label}
        </label>
        <input
          id={fieldId}
          className={formStyles.input}
          value={draft}
          maxLength={28}
          autoComplete="off"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
        />
      </div>
      {errorLine}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            go({ at: 'menu' });
          }}
        >
          {tc('crew.owner.cancel')}
        </Button>
        <Button type="submit" disabled={busy || draft.trim().length < 2} aria-busy={busy}>
          {tc('crew.owner.save')}
        </Button>
      </div>
    </form>
  );

  let body: React.ReactNode;
  switch (view.at) {
    case 'menu':
      body = (
        <div className={styles.sheet}>
          <button
            type="button"
            className={styles.sheetButton}
            onClick={() => {
              go({ at: 'rename' }, crew.name);
            }}
          >
            {tc('crew.owner.rename')}
          </button>
          <button
            type="button"
            className={styles.sheetButton}
            onClick={() => {
              go({ at: 'members' });
            }}
          >
            {tc('crew.owner.members')}
          </button>
          <button
            type="button"
            className={styles.sheetButton}
            onClick={() => {
              go({ at: 'deadline' });
            }}
          >
            {tc('crew.owner.deadline')}
          </button>
          <button
            type="button"
            className={styles.sheetButton}
            disabled={busy}
            onClick={() =>
              void run(
                () => resetCodeAction({ crewId: crew.crewId }),
                ({ inviteCode }) => {
                  onChange({ ...crew, inviteCode });
                  setStatus(tc('crew.owner.resetDone', { code: inviteCode }));
                },
              )
            }
          >
            {tc('crew.owner.reset')}
          </button>
          <button
            type="button"
            className={cn(styles.sheetButton, styles.danger)}
            onClick={() => {
              setConfirm({ kind: 'delete' });
            }}
          >
            {tc('crew.owner.delete')}
          </button>
          {errorLine}
          <p role="status" className={styles.lead}>
            {status}
          </p>
        </div>
      );
      break;
    case 'rename':
      body = nameField(tc('crew.owner.renameLabel'), () => {
        void run(
          () => renameCrewAction({ crewId: crew.crewId, name: draft }),
          ({ name }) => {
            onChange({ ...crew, name });
            go({ at: 'menu' });
          },
        );
      });
      break;
    case 'memberName': {
      const { member } = view;
      body = nameField(tc('crew.owner.memberName', { name: member.nickname }), () => {
        void run(
          () =>
            renameMemberAction({ crewId: crew.crewId, memberId: member.memberId, nickname: draft }),
          ({ nickname }) => {
            onChange({
              ...crew,
              members: crew.members.map((m) =>
                m.memberId === member.memberId ? { ...m, nickname } : m,
              ),
            });
            go({ at: 'members' });
          },
        );
      });
      break;
    }
    case 'members':
      body = (
        <div>
          {crew.members.map((member) => (
            <div key={member.memberId} className={styles.memberLine}>
              <CrewAvatar avatar={member.avatar} size={32} />
              <b>{member.nickname}</b>
              <button
                type="button"
                className={styles.small}
                aria-label={`${tc('crew.owner.memberRename')}: ${member.nickname}`}
                onClick={() => {
                  go({ at: 'memberName', member }, member.nickname);
                }}
              >
                {tc('crew.owner.memberRename')}
              </button>
              {member.isMe ? (
                <span />
              ) : (
                <button
                  type="button"
                  className={styles.small}
                  aria-label={`${tc('crew.owner.memberRemove')}: ${member.nickname}`}
                  onClick={() => {
                    setConfirm({ kind: 'remove', member });
                  }}
                >
                  {tc('crew.owner.memberRemove')}
                </button>
              )}
            </div>
          ))}
          {others.length > 0 ? (
            <>
              <h3 className={cn(styles.sectionTitle, 'mt-4 mb-2')}>{tc('crew.owner.rejoin')}</h3>
              {others.map((member) => (
                <button
                  key={member.memberId}
                  type="button"
                  className={styles.sheetButton}
                  onClick={() => {
                    go({ at: 'rejoin', member, link: null });
                  }}
                >
                  {member.nickname}
                </button>
              ))}
            </>
          ) : null}
          {errorLine}
        </div>
      );
      break;
    case 'rejoin': {
      const { member, link } = view;
      body = (
        <div className="grid gap-3">
          <p className={styles.lead}>{tc('crew.owner.rejoinBody', { name: member.nickname })}</p>
          {link ? (
            <>
              <p className={styles.notice}>{link}</p>
              <Button
                type="button"
                block
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => {
                      setStatus(tc('crew.owner.rejoinCopied'));
                    })
                    .catch(() => undefined)
                }
              >
                {tc('crew.owner.rejoinCopy')}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              block
              disabled={busy}
              aria-busy={busy}
              onClick={() =>
                void run(
                  () => makeRejoinLinkAction({ crewId: crew.crewId, memberId: member.memberId }),
                  ({ token }) => {
                    setView({ at: 'rejoin', member, link: `${origin}/c/rejoin#${token}` });
                  },
                )
              }
            >
              {tc('crew.owner.rejoin')}
            </Button>
          )}
          {errorLine}
          <p role="status" className={styles.lead}>
            {status}
          </p>
        </div>
      );
      break;
    }
    case 'deadline':
      body = (
        <div className="grid gap-3">
          <Segmented
            label={tc('crew.owner.deadline')}
            options={([7, 14] as const).map((n) => ({
              value: n,
              label: tc('crew.new.days', { n }),
            }))}
            value={crew.deadlineDays === 14 ? 14 : 7}
            onChange={(days) =>
              void run(
                () => setDeadlineAction({ crewId: crew.crewId, deadlineDays: days }),
                () => {
                  onChange({ ...crew, deadlineDays: days });
                },
              )
            }
          />
          <p className={styles.lead}>{tc('crew.owner.deadlineLater')}</p>
          {errorLine}
        </div>
      );
      break;
  }

  const removing = confirm?.kind === 'remove' ? confirm.member : null;
  return (
    <>
      <Sheet
        open={open}
        title={tc('crew.owner.title')}
        closeLabel={tc('crew.owner.close')}
        onClose={close}
      >
        {body}
      </Sheet>
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title={tc('crew.owner.delete.title', { crew: crew.name })}
        body={tc('crew.owner.delete.body')}
        cancelLabel={tc('crew.owner.delete.keep')}
        confirmLabel={tc('crew.owner.delete.go')}
        busy={busy}
        onCancel={() => {
          setConfirm(null);
        }}
        onConfirm={() =>
          void run(
            () => deleteCrewAction({ crewId: crew.crewId }),
            () => {
              window.location.replace('/account');
            },
          )
        }
      />
      <ConfirmDialog
        open={removing !== null}
        title={removing ? tc('crew.owner.remove.title', { name: removing.nickname }) : ''}
        body={
          removing && crew.crown.kind !== 'none' && crew.crown.holder.memberId === removing.memberId
            ? `${tc('crew.owner.remove.body')} ${tc('crew.owner.remove.holder')}`
            : tc('crew.owner.remove.body')
        }
        cancelLabel={tc('crew.owner.remove.keep')}
        confirmLabel={tc('crew.owner.remove.go')}
        busy={busy}
        onCancel={() => {
          setConfirm(null);
        }}
        onConfirm={() => {
          if (!removing) return;
          void run(
            () => removeMemberAction({ crewId: crew.crewId, memberId: removing.memberId }),
            () => {
              setConfirm(null);
              // The crown may have gone vacant: read the crew again.
              window.location.reload();
            },
          );
        }}
      />
    </>
  );
}

/** C6 for members: leaving the crew. A leaving holder leaves the crown up for grabs. */
export function LeaveSheet({
  open,
  crew,
  holds,
  onClose,
}: {
  open: boolean;
  crew: CrewHome;
  holds: boolean;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  return (
    <>
      <Sheet
        open={open}
        title={tc('crew.owner.title')}
        closeLabel={tc('crew.owner.close')}
        onClose={onClose}
      >
        <div className={styles.sheet}>
          <button
            type="button"
            className={cn(styles.sheetButton, styles.danger)}
            onClick={() => {
              setConfirming(true);
            }}
          >
            {tc('crew.leave')}
          </button>
          {error ? (
            <p className={cn(formStyles.message, formStyles.error)} role="alert">
              {errorText(error)}
            </p>
          ) : null}
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirming}
        title={tc('crew.leave.title', { crew: crew.name })}
        body={holds ? `${tc('crew.leave.body')} ${tc('crew.leave.holder')}` : tc('crew.leave.body')}
        cancelLabel={tc('crew.leave.keep')}
        confirmLabel={tc('crew.leave.go')}
        busy={busy}
        onCancel={() => {
          setConfirming(false);
        }}
        onConfirm={() => {
          setBusy(true);
          void leaveCrewAction({ crewId: crew.crewId }).then((result) => {
            setBusy(false);
            if (result.ok) window.location.replace('/account');
            else {
              setConfirming(false);
              setError(result.error);
            }
          });
        }}
      />
    </>
  );
}
