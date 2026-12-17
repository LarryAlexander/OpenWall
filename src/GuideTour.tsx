import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Grip,
  Plus,
  ShieldCheck,
  Sun,
  Timer,
  X,
} from "lucide-react";
import { useAccessibleModal } from "./useAccessibleModal";

interface TourStep {
  id: string;
  badge: string;
  title: string;
  lead: string;
  icon: React.ReactNode;
  highlights: { title: string; desc: string }[];
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "overview",
    badge: "Board overview",
    title: "Your home’s calm center",
    lead: "OpenWall gives your family one dependable, glanceable focal point for the day's schedule and little jobs.",
    icon: <Sun aria-hidden="true" />,
    highlights: [
      {
        title: "A living corkboard",
        desc: "Read the schedule, check off chores, and move cards directly whenever the board needs to change.",
      },
      {
        title: "Today’s timeline",
        desc: "Schedule items display chronologically with accessible member color dots and an indicator for what’s next.",
      },
      {
        title: "Member filters",
        desc: "Tap any person’s avatar along the top to filter the board to their items, or tap “All” to view the whole home.",
      },
    ],
    tip: "Tip: Tap the full-screen icon in the top right to turn any tablet or display into a dedicated wall board.",
  },
  {
    id: "add",
    badge: "Add to board",
    title: "Pin cards to your wall",
    lead: "Open the widget tray anytime to add new notes, checklists, events, meals, countdowns, or photos.",
    icon: <Plus aria-hidden="true" />,
    highlights: [
      {
        title: "Quick-add tray",
        desc: "Click “+ Add to board” in the toolbar to browse built-in card types designed for home coordination.",
      },
      {
        title: "Notes & checklists",
        desc: "Leave yellow sticky reminders or add shared to-dos with assignees that family members can check off.",
      },
      {
        title: "Instant placement",
        desc: "New cards appear right on your corkboard, ready to be positioned, resized, or filled with content.",
      },
    ],
    tip: "Tip: Use the “+” buttons inside the Schedule and To Do card headers to add items directly to existing cards.",
  },
  {
    id: "countdown",
    badge: "Countdown editing",
    title: "Real live countdown clocks",
    lead: "Countdowns aren’t just static text. They are live, timezone-aware clocks that build anticipation for big days.",
    icon: <Timer aria-hidden="true" />,
    highlights: [
      {
        title: "One-click editing",
        desc: "Click any countdown card in normal glance mode to set the event title, date, time, timezone, and style.",
      },
      {
        title: "Adaptive precision",
        desc: "Shows remaining days from afar, switches to hours & minutes under 48 hours, and becomes a digital clock in the final hour.",
      },
      {
        title: "Celebration & finish",
        desc: "When the clock reaches zero, it displays your custom completion message and the exact finished time.",
      },
    ],
    tip: "Tip: Urgency animations automatically pause when this device has reduced motion enabled.",
  },
  {
    id: "arrange",
    badge: "Direct arrangement",
    title: "Move it like a real corkboard",
    lead: "The board is always ready to reorganize—there is no separate mode to enter or remember to leave.",
    icon: <Grip aria-hidden="true" />,
    highlights: [
      {
        title: "Move cards your way",
        desc: "Drag the small grip, or open Move options to use keyboard-friendly arrow controls on the wall and Earlier or Later controls on tablets and phones.",
      },
      {
        title: "Resize in place",
        desc: "Select or hover over a card to reveal smaller and larger controls that work with touch, mouse, or keyboard.",
      },
      {
        title: "Lock & protect",
        desc: "Use the lock icon to freeze important cards. Unlock one whenever you want to move it again.",
      },
    ],
    tip: "Tip: Dragging starts only from the grip, so buttons and scrollable card content remain safe to use.",
  },
  {
    id: "offline-privacy",
    badge: "Offline, privacy & backups",
    title: "Your household data stays yours",
    lead: "OpenWall has no account or household-data server and uses no tracking. Household data stays in this browser profile; the static host serves app files, and selected weather lookups contact Open-Meteo.",
    icon: <ShieldCheck aria-hidden="true" />,
    highlights: [
      {
        title: "Household data stays local",
        desc: "Household records and board layout use IndexedDB in this browser profile. Version 5 backups include the board layout when available. After the app shell is cached, saved local features can reopen offline, subject to browser storage behavior.",
      },
      {
        title: "Versioned backups",
        desc: "Settings exports supported household records and the board layout when available. Guide and appearance preferences stay on this device and are not included in household backups.",
      },
      {
        title: "Safe restore",
        desc: "After confirmation, restore supported household records and board layout from a versioned backup onto another browser profile. Guide and appearance preferences stay on the original device.",
      },
    ],
    tip: "Tip: Visit Settings in the sidebar to download a backup file whenever you make major changes to your household.",
  },
];

export interface GuideTourProps {
  open: boolean;
  initialStep?: number;
  triggerElement?: HTMLElement | null;
  onClose: () => void;
  onComplete: () => void;
  onDismiss: () => void;
}

export function GuideTour({
  open,
  initialStep = 0,
  triggerElement,
  onClose,
  onComplete,
  onDismiss,
}: GuideTourProps) {
  const [step, setStep] = useState(initialStep);
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const triggerRef = useRef<HTMLElement | null>(triggerElement ?? null);

  // Sync triggerRef whenever triggerElement prop updates
  useEffect(() => {
    if (triggerElement) {
      triggerRef.current = triggerElement;
    } else if (open && !triggerRef.current && typeof document !== "undefined") {
      triggerRef.current = document.activeElement as HTMLElement | null;
    }
  }, [open, triggerElement]);

  // Reset step when opened with a new initialStep
  useEffect(() => {
    if (open) {
      setStep(Math.max(0, Math.min(initialStep, TOUR_STEPS.length - 1)));
    }
  }, [open, initialStep]);

  const handleFinish = () => {
    onComplete();
  };

  const handleSkip = () => {
    if (dontShowAgain) {
      onDismiss();
    } else {
      onClose();
    }
  };

  const dialogRef = useAccessibleModal<HTMLDivElement>({
    enabled: open,
    onEscape: handleSkip,
    returnFocusTo: triggerRef.current,
  });

  const handleNext = () => {
    setStep((current) => Math.min(current + 1, TOUR_STEPS.length - 1));
  };

  const handleBack = () => {
    setStep((current) => Math.max(current - 1, 0));
  };

  if (!open) return null;

  const currentStep = TOUR_STEPS[step];
  const isLastStep = step === TOUR_STEPS.length - 1;

  return (
    <div
      className="dialog-backdrop guide-tour-backdrop"
      data-modal-layer
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleSkip();
      }}
    >
      <div
        ref={dialogRef}
        className="dialog guide-tour-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-tour-title"
        aria-describedby="guide-tour-desc"
        tabIndex={-1}
      >
        <header className="guide-tour-header">
          <div className="guide-tour-header-meta">
            <span className="guide-tour-step-pill">
              Step {step + 1} of {TOUR_STEPS.length}
            </span>
            <span className="guide-tour-badge">{currentStep.badge}</span>
          </div>

          <div className="guide-tour-header-actions">
            <button type="button" className="text-button guide-tour-skip-btn" onClick={handleSkip}>
              Skip tour
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={handleSkip}
              aria-label="Close tour"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Step progress dots */}
        <div className="guide-tour-progress" role="tablist" aria-label="Tour step indicators">
          {TOUR_STEPS.map((s, index) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={index === step}
              aria-label={`Go to step ${index + 1}: ${s.badge}`}
              className={`guide-progress-dot ${index === step ? "is-active" : index < step ? "is-done" : ""}`}
              onClick={() => setStep(index)}
            />
          ))}
        </div>

        <div className="guide-tour-body">
          <div className="guide-step-banner">
            <div className="guide-step-icon-badge" aria-hidden="true">
              {currentStep.icon}
            </div>
            <div className="guide-step-heading">
              <h2 id="guide-tour-title">{currentStep.title}</h2>
              <p id="guide-tour-desc" className="guide-step-lead">
                {currentStep.lead}
              </p>
            </div>
          </div>

          <ul className="guide-step-highlights" aria-label="Key features">
            {currentStep.highlights.map((h, i) => (
              <li key={i} className="guide-highlight-item">
                <span className="guide-highlight-bullet" aria-hidden="true" />
                <div>
                  <strong>{h.title}:</strong> <span>{h.desc}</span>
                </div>
              </li>
            ))}
          </ul>

          <div className="guide-step-tip" role="note">
            <p>{currentStep.tip}</p>
          </div>
        </div>

        <footer className="guide-tour-footer">
          <label className="guide-tour-checkbox">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
            />
            <span>Don’t show automatically again</span>
          </label>

          <div className="guide-tour-nav-buttons">
            <button
              type="button"
              className="secondary-button guide-tour-back-btn"
              onClick={handleBack}
              disabled={step === 0}
              aria-label="Previous step"
            >
              <ChevronLeft aria-hidden="true" />
              <span>Back</span>
            </button>

            {isLastStep ? (
              <button
                type="button"
                className="primary-button guide-tour-primary-btn"
                data-modal-initial-focus
                onClick={handleFinish}
              >
                <Check aria-hidden="true" />
                <span>Finish</span>
              </button>
            ) : (
              <button
                type="button"
                className="primary-button guide-tour-primary-btn"
                data-modal-initial-focus
                onClick={handleNext}
              >
                <span>Next</span>
                <ChevronRight aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
