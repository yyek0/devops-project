import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const sections = [
  { id: 'overview', label: 'Обзор', weight: 36, adminOnly: true },
  { id: 'leads', label: 'Заявки', weight: 40, adminOnly: false },
  { id: 'analytics', label: 'Аналитика', weight: 59, adminOnly: false },
  { id: 'users', label: 'Пользователи', weight: 77, adminOnly: true },
  { id: 'ai', label: 'Нейросети', weight: 60, adminOnly: true },
] as const;

export type DashboardSection = typeof sections[number]['id'];

function layoutSections(visible: readonly typeof sections[number][]) {
  const totalWeight = visible.reduce((total, item) => total + item.weight, 0);
  let offset = 0;
  return visible.map((item) => {
    const start = offset / totalWeight;
    offset += item.weight;
    return { ...item, start, fraction: item.weight / totalWeight };
  });
}

const adminSections = layoutSections(sections);
const managerSections = layoutSections(sections.filter((item) => !item.adminOnly));

export default function DashboardNavigation({ section, isAdmin, onSelect }: {
  section: DashboardSection;
  isAdmin: boolean;
  onSelect: (section: DashboardSection) => void;
}) {
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const dragged = useRef(false);
  const segments = isAdmin ? adminSections : managerSections;
  const activeIndex = segments.findIndex((item) => item.id === section);
  const active = segments[activeIndex];
  const thumbPosition = dragPosition === null
    ? active.start
    : Math.max(0, Math.min(1 - active.fraction, dragPosition - active.fraction / 2));

  function pointerPosition(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return (event.clientX - bounds.left) / bounds.width;
  }

  function startGesture(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    dragged.current = false;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  }

  function moveGesture(event: PointerEvent<HTMLDivElement>) {
    const press = gesture.current;
    if (press?.id !== event.pointerId || (event.buttons & 1) === 0) return;
    if (!press.dragging) {
      const horizontal = Math.abs(event.clientX - press.x);
      const vertical = Math.abs(event.clientY - press.y);
      if (horizontal < 6 || horizontal <= vertical) return;
      press.dragging = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDragPosition(pointerPosition(event));
  }

  function endGesture(event: PointerEvent<HTMLDivElement>) {
    const press = gesture.current;
    if (press?.id !== event.pointerId) return;
    gesture.current = null;
    if (!press.dragging) return;
    setDragPosition(null);
    if (event.type === 'pointerup') {
      const position = Math.max(0, pointerPosition(event));
      const next = segments.findLast((item) => item.start <= position);
      if (next) onSelect(next.id);
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    let index: number;
    switch (event.key) {
      case 'ArrowLeft': index = (activeIndex + segments.length - 1) % segments.length; break;
      case 'ArrowRight': index = (activeIndex + 1) % segments.length; break;
      case 'Home': index = 0; break;
      case 'End': index = segments.length - 1; break;
      default: return;
    }
    event.preventDefault();
    event.currentTarget.querySelectorAll('button')[index]?.focus();
    onSelect(segments[index].id);
  }

  return (
    <nav className="dashboard-navigation" aria-label="Разделы дашборда">
      <div
        className="dashboard-navigation-track"
        role="tablist"
        aria-label="Разделы дашборда"
        data-dragging={dragPosition !== null}
        style={{ gridTemplateColumns: segments.map((item) => `minmax(0, ${item.weight}fr)`).join(' ') }}
        onKeyDown={moveFocus}
        onPointerDown={startGesture}
        onPointerMove={moveGesture}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onClickCapture={(event) => {
          if (dragged.current && event.detail > 0) {
            event.stopPropagation();
            dragged.current = false;
          }
        }}
      >
        <span
          className="dashboard-navigation-thumb"
          aria-hidden="true"
          style={{ left: `${thumbPosition * 100}%`, width: `${active.fraction * 100}%` }}
        />
        {segments.map(({ id, label }) => (
          <button
            className="dashboard-navigation-tab"
            key={id}
            type="button"
            role="tab"
            id={`dashboard-tab-${id}`}
            aria-selected={id === section}
            tabIndex={id === section ? 0 : -1}
            aria-controls="dashboard-section-panel"
            onClick={() => onSelect(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}
