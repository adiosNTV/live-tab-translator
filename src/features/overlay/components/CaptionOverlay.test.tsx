import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LAYOUT, DEFAULT_STYLE } from '@/shared/settings';
import { CaptionOverlay } from './CaptionOverlay';

function renderOverlay(overrides: Partial<Parameters<typeof CaptionOverlay>[0]> = {}) {
  const onLayoutChange = vi.fn();
  const utils = render(
    <CaptionOverlay
      text="Xin chào"
      style={DEFAULT_STYLE}
      layout={DEFAULT_LAYOUT}
      onLayoutChange={onLayoutChange}
      {...overrides}
    />,
  );
  return { ...utils, onLayoutChange, box: screen.getByRole('status') };
}

describe('CaptionOverlay', () => {
  afterEach(() => vi.useRealTimers());

  it('renders the caption with the default black/white style at the stored position', () => {
    const { box } = renderOverlay();
    expect(box).toHaveProperty('textContent', expect.stringContaining('Xin chào'));
    expect(box.style.background).toBe('rgba(0, 0, 0, 0.6)');
    expect(box.style.color).toBe('#ffffff');
    expect(box.style.left).toBe('50%');
    expect(box.style.top).toBe('85%');
  });

  it('shows the status text when there is no caption', () => {
    renderOverlay({ text: '', statusText: 'API key not valid' });
    expect(screen.getByText('API key not valid')).toBeTruthy();
  });

  it('drags the box and commits the new position once, on release', () => {
    const { box, onLayoutChange } = renderOverlay();
    fireEvent.pointerDown(box, { button: 0, pointerId: 1, clientX: 500, clientY: 600 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 500 + window.innerWidth * 0.1, clientY: 600 });
    expect(box.style.left).toBe('60%');
    expect(onLayoutChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(box, { pointerId: 1 });
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(onLayoutChange.mock.calls[0]![0].x).toBeCloseTo(0.6);
  });

  it('scales with Ctrl+wheel and commits after the wheel settles', () => {
    vi.useFakeTimers();
    const { box, onLayoutChange } = renderOverlay();
    const wheel = ({ ctrlKey = false, deltaY }: { ctrlKey?: boolean; deltaY: number }) => {
      const event = new WheelEvent('wheel', { cancelable: true, deltaY });
      // happy-dom drops ctrlKey from the WheelEvent init dict.
      Object.defineProperty(event, 'ctrlKey', { value: ctrlKey });
      act(() => void box.dispatchEvent(event));
    };
    wheel({ ctrlKey: true, deltaY: -500 });
    expect(box.style.transform).toContain('scale(1.5)');
    wheel({ deltaY: -500 }); // without Ctrl the page scrolls as usual
    expect(box.style.transform).toContain('scale(1.5)');
    act(() => vi.advanceTimersByTime(300));
    expect(onLayoutChange).toHaveBeenCalledWith(expect.objectContaining({ scale: 1.5 }));
  });

  it('dismiss button hides without starting a drag', () => {
    const onDismiss = vi.fn();
    const { onLayoutChange } = renderOverlay({ onDismiss });
    const button = screen.getByRole('button', { name: 'Hide captions' });
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.click(button);
    expect(onDismiss).toHaveBeenCalled();
    expect(onLayoutChange).not.toHaveBeenCalled();
  });
});
