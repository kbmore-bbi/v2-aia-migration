'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AiaBox, AiaButton, AiaCircularProgress, AiaIconButton, AiaInput, useAiaAssistantDock } from '@/components/ui';
import { AiaText } from '@/components/ui/aia-text';
import { CheckCircleRoundedIcon, CloseOutlinedIcon, ErrorOutlineRoundedIcon } from '@/utils/icons';

export type DerivedSourceNameConflict = {
  existingId: string;
  existingName: string;
  existingVersion: number;
  suggestedName: string;
};

export type DerivedSourceSaveNotice = {
  title: string;
  message: string;
  emphasis?: string;
  tone: 'progress' | 'success' | 'error';
};

type DerivedSourceConflictDialogProps = {
  conflict: DerivedSourceNameConflict | null;
  progressMessage?: string | null;
  onClose: () => void;
  onSaveAsNewVersion: () => void;
  onOverwrite: () => void;
};

/** Asked when a derived source with the same name already exists in the project. */
export function DerivedSourceConflictDialog({
  conflict,
  progressMessage = null,
  onClose,
  onSaveAsNewVersion,
  onOverwrite,
}: DerivedSourceConflictDialogProps) {
  const { dockWidth: assistantDockWidth } = useAiaAssistantDock();
  if (!conflict) {
    return null;
  }
  const working = Boolean(progressMessage);
  const title = progressMessage || 'This CTE already exists';

  return (
    <AiaBox
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={working ? undefined : onClose}
      sx={{
        position: 'fixed',
        inset: 0,
        right: assistantDockWidth ? `${assistantDockWidth}px` : 0,
        zIndex: 1400,
        px: 2,
        py: 4,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.42)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <AiaBox
        onClick={(event) => event.stopPropagation()}
        sx={{
          width: '100%',
          maxWidth: 480,
          borderRadius: '16px',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          boxShadow: '0 30px 60px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
          backgroundColor: '#FFFFFF',
        }}
      >
        <AiaBox
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 1.5,
            px: 2.5,
            py: 2,
            borderBottom: '1px solid #EEF2F7',
          }}
        >
          <AiaText sx={{ fontSize: 16, fontWeight: 600, color: 'var(--aia-text-color)' }}>{title}</AiaText>
          {!working ? (
          <AiaIconButton
            onClick={onClose}
            aria-label="Close"
            sx={{
              width: 32,
              height: 32,
              border: '1px solid #E2E8F0',
              color: '#64748B',
              bgcolor: '#FFFFFF',
              '&:hover': { bgcolor: '#F8FAFC' },
            }}
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </AiaIconButton>
          ) : <AiaBox sx={{ width: 32, height: 32 }} />}
        </AiaBox>

        <AiaBox sx={{ px: 2.5, py: 2.25 }}>
          {working ? (
            <AiaBox sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <AiaCircularProgress size={18} />
              <AiaText sx={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>{progressMessage}</AiaText>
            </AiaBox>
          ) : (
            <AiaText sx={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
              It's already saved. Overwrite it, or save as a new CTE.
            </AiaText>
          )}
        </AiaBox>

        {working ? null : (
        <AiaBox
          sx={{
            px: 2.5,
            py: 2,
            borderTop: '1px solid #EEF2F7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 1.25,
          }}
        >
          <AiaButton
            variant="outlined"
            onClick={onClose}
            sx={{ minWidth: 88, height: 38, borderRadius: '10px', borderColor: '#dbe2ea', color: '#334155', fontSize: 14, fontWeight: 600, textTransform: 'none' }}
          >
            Cancel
          </AiaButton>
          <AiaButton
            variant="outlined"
            onClick={onOverwrite}
            sx={{ minWidth: 110, height: 38, borderRadius: '10px', fontSize: 14, fontWeight: 600, textTransform: 'none' }}
          >
            Overwrite
          </AiaButton>
          <AiaButton
            variant="contained"
            color="primary"
            onClick={onSaveAsNewVersion}
            autoFocus
            sx={{ minWidth: 150, height: 38, borderRadius: '10px', fontSize: 14, fontWeight: 700, textTransform: 'none' }}
          >
            Save as new
          </AiaButton>
        </AiaBox>
        )}
      </AiaBox>
    </AiaBox>
  );
}

export function DerivedSourceNewNameDialog({
  open,
  name,
  error,
  progressMessage,
  onNameChange,
  onClose,
  onSave,
}: {
  open: boolean;
  name: string;
  error?: string | null;
  progressMessage?: string | null;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const { dockWidth: assistantDockWidth } = useAiaAssistantDock();
  useEffect(() => {
    if (!open || progressMessage) return;
    const timer = window.setTimeout(() => {
      document.querySelector<HTMLInputElement>('[data-cte-name-input="true"] input')?.focus();
      document.querySelector<HTMLInputElement>('[data-cte-name-input="true"] input')?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, progressMessage]);
  if (!open) return null;
  const working = Boolean(progressMessage);
  return (
    <AiaBox
      role="dialog"
      aria-modal="true"
      aria-label="Save as a new CTE"
      sx={{
        position: 'fixed',
        inset: 0,
        right: assistantDockWidth ? `${assistantDockWidth}px` : 0,
        zIndex: 1600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <AiaBox sx={{ position: 'absolute', inset: 0, zIndex: 0, bgcolor: 'rgba(15, 23, 42, 0.45)' }} />
      <AiaBox
        onMouseDown={(event) => event.stopPropagation()}
        sx={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: 480,
          borderRadius: '16px',
          bgcolor: '#FFFFFF',
          border: '1px solid #E5E7EB',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
        }}
      >
        <AiaBox sx={{ px: 2.5, py: 2, borderBottom: '1px solid #F1F5F9' }}>
          <AiaText sx={{ fontSize: 16, fontWeight: 600, color: 'var(--aia-text-color)' }}>Save as a new CTE</AiaText>
        </AiaBox>
        <AiaBox sx={{ px: 2.5, py: 2.25 }}>
          {working ? (
            <AiaBox sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <AiaCircularProgress size={18} />
              <AiaText sx={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>{progressMessage}</AiaText>
            </AiaBox>
          ) : (
            <>
              <AiaBox data-cte-name-input="true" onMouseDown={(event) => event.stopPropagation()}>
                <AiaInput
                  label="CTE name"
                  value={name}
                  onChange={onNameChange}
                  fullWidth
                  size="small"
                />
                {error ? (
                  <AiaText sx={{ mt: 0.75, fontSize: 13, color: '#DC2626', lineHeight: 1.45 }}>{error}</AiaText>
                ) : null}
              </AiaBox>
            </>
          )}
        </AiaBox>
        {working ? null : (
        <AiaBox sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25, px: 2.5, py: 2, borderTop: '1px solid #F1F5F9', bgcolor: '#FAFBFC' }}>
          <AiaButton
            variant="outlined"
            onClick={onClose}
            sx={{ minWidth: 96, height: 38, borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}
          >
            Cancel
          </AiaButton>
          <AiaButton
            variant="contained"
            onClick={onSave}
            disabled={!name.trim()}
            sx={{ minWidth: 96, height: 38, borderRadius: '10px', textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}
          >
            Save
          </AiaButton>
        </AiaBox>
        )}
      </AiaBox>
    </AiaBox>
  );
}

export function DerivedSourceColumnUseDialog({
  targets,
  onClose,
  onOverwrite,
  onSaveAsNew,
}: {
  targets: string[] | null;
  onClose: () => void;
  onOverwrite: () => void;
  onSaveAsNew: () => void;
}) {
  const { dockWidth: assistantDockWidth } = useAiaAssistantDock();
  if (!targets?.length) return null;
  return (
    <AiaBox
      role="dialog"
      aria-modal="true"
      aria-label="This CTE column is used on this mapping"
      sx={{
        position: 'fixed',
        inset: 0,
        right: assistantDockWidth ? `${assistantDockWidth}px` : 0,
        zIndex: 1600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <AiaBox sx={{ position: 'absolute', inset: 0, bgcolor: 'rgba(15, 23, 42, 0.45)' }} />
      <AiaBox
        onMouseDown={(event) => event.stopPropagation()}
        sx={{
          position: 'relative',
          width: '100%',
          maxWidth: 480,
          borderRadius: '16px',
          bgcolor: '#FFFFFF',
          border: '1px solid #E5E7EB',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
        }}
      >
        <AiaBox sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, px: 2.5, py: 2, borderBottom: '1px solid #F1F5F9' }}>
          <AiaText sx={{ fontSize: 16, fontWeight: 600, color: 'var(--aia-text-color)' }}>This column is used on this mapping</AiaText>
          <AiaIconButton onClick={onClose} aria-label="Close" sx={{ width: 32, height: 32, border: '1px solid #E2E8F0', color: '#64748B' }}>
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </AiaIconButton>
        </AiaBox>
        <AiaBox sx={{ px: 2.5, py: 2.25 }}>
          <AiaText sx={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
            Overwrite updates these rows on this mapping. Other mappings stay as they are.
          </AiaText>
          <AiaBox component="ul" sx={{ m: 0, mt: 1.5, pl: 2.5, maxHeight: 160, overflowY: 'auto' }}>
            {targets.map((target) => (
              <AiaBox component="li" key={target} sx={{ fontSize: 14, color: '#334155', lineHeight: 1.6 }}>{target}</AiaBox>
            ))}
          </AiaBox>
          <AiaText sx={{ mt: 1.5, fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
            Save as a new CTE if these mappings should keep the current column.
          </AiaText>
        </AiaBox>
        <AiaBox sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25, px: 2.5, py: 2, borderTop: '1px solid #F1F5F9' }}>
          <AiaButton variant="outlined" onClick={onClose} sx={{ minWidth: 96, height: 38, borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}>Cancel</AiaButton>
          <AiaButton variant="outlined" onClick={onSaveAsNew} sx={{ minWidth: 120, height: 38, borderRadius: '10px', textTransform: 'none', fontWeight: 600 }}>Save as new</AiaButton>
          <AiaButton variant="contained" onClick={onOverwrite} sx={{ minWidth: 110, height: 38, borderRadius: '10px', textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}>Overwrite</AiaButton>
        </AiaBox>
      </AiaBox>
    </AiaBox>
  );
}

export function DerivedSourceSaveNoticeDialog({
  notice,
  onClose,
}: {
  notice: DerivedSourceSaveNotice | null;
  onClose: () => void;
}) {
  const { dockWidth: assistantDockWidth } = useAiaAssistantDock();
  if (!notice || typeof document === 'undefined') {
    return null;
  }
  const working = notice.tone === 'progress';
  const failed = notice.tone === 'error';
  const dismiss = () => {
    if (!working) onClose();
  };
  return createPortal(
    <AiaBox
      role="dialog"
      aria-modal="true"
      aria-label={notice.title}
      onMouseDown={dismiss}
      sx={{
        position: 'fixed',
        inset: 0,
        right: assistantDockWidth ? `${assistantDockWidth}px` : 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
        bgcolor: 'rgba(15, 23, 42, 0.45)',
      }}
    >
      <AiaBox
        onMouseDown={(event) => event.stopPropagation()}
        sx={{
          width: '100%',
          maxWidth: 480,
          borderRadius: '16px',
          bgcolor: '#FFFFFF',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          boxShadow: '0 30px 60px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
        }}
      >
        <AiaBox sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, py: 2 }}>
          <AiaBox
            sx={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: failed ? '#FEE2E2' : working ? 'transparent' : '#ECFDF5',
              color: failed ? '#DC2626' : '#16A34A',
            }}
          >
            {working ? (
              <AiaCircularProgress size={22} />
            ) : failed ? (
              <ErrorOutlineRoundedIcon sx={{ fontSize: 20 }} />
            ) : (
              <CheckCircleRoundedIcon sx={{ fontSize: 20 }} />
            )}
          </AiaBox>
          <AiaText sx={{ flex: 1, fontSize: 14, fontWeight: 500, color: 'var(--aia-text-color)', lineHeight: 1.45 }}>
            {notice.emphasis && notice.message.includes(notice.emphasis) ? (
              <>
                {notice.message.slice(0, notice.message.indexOf(notice.emphasis))}
                <AiaBox component="span" sx={{ fontWeight: 700 }}>{notice.emphasis}</AiaBox>
                {notice.message.slice(notice.message.indexOf(notice.emphasis) + notice.emphasis.length)}
              </>
            ) : notice.message}
          </AiaText>
          {working ? null : (
            <AiaIconButton
              onClick={onClose}
              aria-label="Close"
              sx={{
                width: 32,
                height: 32,
                flexShrink: 0,
                border: '1px solid #E2E8F0',
                color: '#64748B',
                bgcolor: '#FFFFFF',
                '&:hover': { bgcolor: '#F8FAFC' },
              }}
            >
              <CloseOutlinedIcon sx={{ fontSize: 18 }} />
            </AiaIconButton>
          )}
        </AiaBox>
      </AiaBox>
    </AiaBox>,
    document.body,
  );
}
