import { useState, type FormEvent } from "react";
import { AlertCircle, Timer, Trash2, X } from "lucide-react";
import {
  calculateCountdown,
  createIsoInTimezone,
  getCountdownConfig,
  parseIsoToPartsInTimezone,
  updateBoardWidgetWithCountdown,
} from "./countdown";
import { CoachMark } from "./CoachMark";
import { isTipDismissed, TIP_IDS } from "./guideState";
import { useAccessibleModal } from "./useAccessibleModal";
import { useFieldValidation } from "./useFieldValidation";
import { PersistenceErrorMessage } from "./PersistenceErrorMessage";
import type { BoardWidget, CountdownDisplayMode, GuideState } from "./types";

interface CountdownEditorProps {
  widget: BoardWidget;
  householdTimezone: string;
  persistenceError?: string | null;
  onDismissPersistenceError?: () => void;
  guideState?: GuideState;
  onDismissTip?: (tipId: string) => void;
  onSave: (updated: BoardWidget) => Promise<boolean>;
  onDelete: (widgetId: string) => void;
  onClose: () => void;
}

const COMMON_TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Asia/Dubai",
  "Australia/Sydney",
  "UTC",
];

export function CountdownEditor({
  widget,
  householdTimezone,
  persistenceError,
  onDismissPersistenceError,
  guideState,
  onDismissTip,
  onSave,
  onDelete,
  onClose,
}: CountdownEditorProps) {
  const initialConfig = getCountdownConfig(widget, householdTimezone);
  const initialParts = parseIsoToPartsInTimezone(
    initialConfig.targetAt,
    initialConfig.timezone || householdTimezone,
  );

  const [title, setTitle] = useState(initialConfig.title);
  const [date, setDate] = useState(initialParts.date);
  const [time, setTime] = useState(initialParts.time);
  const [timezone, setTimezone] = useState(initialConfig.timezone || householdTimezone);
  const [displayMode, setDisplayMode] = useState<CountdownDisplayMode>(initialConfig.displayMode);
  const [completionMessage, setCompletionMessage] = useState(initialConfig.completionMessage || "");
  const [saving, setSaving] = useState(false);
  const validation = useFieldValidation();

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezones = Array.from(
    new Set([householdTimezone, localTz, timezone, ...COMMON_TIMEZONES].filter(Boolean)),
  );

  // Compute live target ISO and display for preview & validation
  const previewIso =
    date && time ? createIsoInTimezone(date, time, timezone) : initialConfig.targetAt;
  const previewConfig = {
    title: title.trim() || "Countdown",
    targetAt: previewIso,
    displayMode,
    completionMessage: completionMessage.trim() || undefined,
    timezone,
  };
  const previewDisplay = calculateCountdown(previewConfig, new Date());
  const isPast = previewDisplay.isCompleted;

  const closeWhenIdle = () => {
    if (!saving) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      validation.showError("title", "Please provide a title for the countdown.");
      return;
    }
    if (!date) {
      validation.showError("date", "Please choose a target date.");
      return;
    }
    if (!time) {
      validation.showError("time", "Please choose a target time.");
      return;
    }

    const targetAt = createIsoInTimezone(date, time, timezone);
    const updated = updateBoardWidgetWithCountdown(widget, {
      title: title.trim(),
      targetAt,
      displayMode,
      completionMessage: completionMessage.trim() || undefined,
      timezone,
    });
    setSaving(true);
    try {
      if (await onSave(updated)) onClose();
    } finally {
      setSaving(false);
    }
  };

  const showCoachMark =
    guideState && onDismissTip && !isTipDismissed(guideState, TIP_IDS.COUNTDOWN_EDITOR);
  const dialogRef = useAccessibleModal<HTMLDivElement>({ enabled: true, onEscape: closeWhenIdle });

  return (
    <div className="dialog-backdrop" data-modal-layer onClick={(e) => e.target === e.currentTarget && closeWhenIdle()}>
      <div
        className="dialog countdown-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="countdown-dialog-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <header>
          <h2 id="countdown-dialog-title">Edit countdown</h2>
          <button className="icon-button" onClick={closeWhenIdle} aria-label="Close dialog" disabled={saving}>
            <X />
          </button>
        </header>

        {persistenceError && onDismissPersistenceError && (
          <PersistenceErrorMessage
            message={persistenceError}
            onDismiss={onDismissPersistenceError}
          />
        )}

        <form onSubmit={handleSubmit} className="editor-form">
          {showCoachMark && (
            <CoachMark
              tipId={TIP_IDS.COUNTDOWN_EDITOR}
              kicker="Countdown tip"
              message="Countdowns are live clocks! You can set an exact target time, timezone, and auto-adaptive display styles."
              onDismiss={onDismissTip}
            />
          )}
          <label>
            What are we counting down to?
            <input
              {...validation.inputProps("title")}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                validation.clearError("title");
              }}
              placeholder="e.g. Trip to the beach, Maya’s birthday"
              data-modal-initial-focus
              autoFocus
              disabled={saving}
              required
            />
          </label>

          <div className="form-row">
            <label>
              Target date
              <input
                {...validation.inputProps("date")}
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  validation.clearError("date");
                }}
                disabled={saving}
                required
              />
            </label>
            <label>
              Target time
              <input
                {...validation.inputProps("time")}
                type="time"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  validation.clearError("time");
                }}
                disabled={saving}
                required
              />
            </label>
            <label>
              Timezone
              <select value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={saving}>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz === householdTimezone ? `${tz} (Home)` : tz}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row form-row-2">
            <label>
              Display style
              <select
                value={displayMode}
                onChange={(e) => setDisplayMode(e.target.value as CountdownDisplayMode)}
                disabled={saving}
              >
                <option value="auto">Automatic (adaptive: days, day/hour/min, MM:SS)</option>
                <option value="days">Days only</option>
                <option value="digital">Digital clock</option>
              </select>
            </label>
            <label>
              Completion message <span className="optional">Optional</span>
              <input
                value={completionMessage}
                onChange={(e) => setCompletionMessage(e.target.value)}
                placeholder="e.g. At the beach!, The day is here!"
                disabled={saving}
              />
            </label>
          </div>

          {/* Validation notice for past dates with explicit choice */}
          {isPast && (
            <div className="countdown-past-banner" role="status">
              <AlertCircle size={20} aria-hidden="true" />
              <div className="past-banner-content">
                <strong>This countdown date has already passed.</strong>
                <p>
                  It will display on the board as completed ({previewDisplay.completionMessage}).
                  You can keep it to celebrate, or remove it from the board.
                </p>
                <div className="past-banner-actions">
                  <button
                    type="button"
                    className="danger-button text-btn"
                    disabled={saving}
                    onClick={() => {
                      if (!saving && window.confirm("Remove this countdown from the board?")) {
                        onDelete(widget.id);
                      }
                    }}
                  >
                    Remove completed countdown
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live card preview */}
          <div className="countdown-preview-container">
            <span className="preview-heading">Live card preview</span>
            <div className="countdown-preview-shell">
              <div className="simple-widget countdown-widget preview-card">
                <div className="countdown-header">
                  <div className="countdown-kicker">
                    <Timer aria-hidden="true" />
                    <span>{previewDisplay.isCompleted ? "COMPLETED" : "COUNTDOWN"}</span>
                  </div>
                </div>
                <div className="countdown-body" aria-hidden="true">
                  {previewDisplay.isCompleted ? (
                    <div className="countdown-complete-view">
                      <span className="countdown-complete-badge">Done!</span>
                      <p className="countdown-complete-msg">{previewDisplay.completionMessage}</p>
                      {previewDisplay.finishedTimeDisplay && (
                        <span className="countdown-finished-at">
                          Finished {previewDisplay.finishedTimeDisplay}
                        </span>
                      )}
                      <p className="countdown-target-name">{previewConfig.title}</p>
                    </div>
                  ) : (
                    <div className="countdown-active-view">
                      <div className="countdown-metric">
                        <span className={`countdown-digits mode-${displayMode}`}>
                          {previewDisplay.primaryText}
                        </span>
                        {previewDisplay.unitText && (
                          <span className="countdown-unit">{previewDisplay.unitText}</span>
                        )}
                      </div>
                      <p className="countdown-target-name">{previewDisplay.subText}</p>
                      {previewDisplay.targetDateDisplay && (
                        <span className="countdown-target-date">
                          {previewDisplay.targetDateDisplay}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {validation.error && (
            <p id={validation.errorId} className="form-error" role="alert">
              {validation.error.message}
            </p>
          )}

          <div className="dialog-actions">
            <button
              className="danger-button"
              type="button"
              onClick={() => {
                if (!saving && window.confirm("Remove this countdown from the board?")) {
                  onDelete(widget.id);
                }
              }}
              disabled={saving}
            >
              <Trash2 /> Delete
            </button>
            <span />
            <button className="secondary-button" type="button" onClick={closeWhenIdle} disabled={saving}>
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save countdown"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
