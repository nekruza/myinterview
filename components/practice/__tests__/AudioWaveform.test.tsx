/**
 * @jest-environment jsdom
 */
import { act, render } from "@testing-library/react";
import { AudioWaveform } from "../AudioWaveform";

function barHeights(container: HTMLElement): number[] {
  const bars = container.firstElementChild!.children;
  return Array.from(bars, (bar) => parseFloat((bar as HTMLElement).style.height));
}

describe("AudioWaveform", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe('variant="ai"', () => {
    it("renders flat bars while inactive", () => {
      const { container } = render(<AudioWaveform variant="ai" isActive={false} barCount={5} />);
      expect(barHeights(container)).toEqual([4, 4, 4, 4, 4]);
    });

    it("animates the bars within 3–17px while active", () => {
      const { container } = render(<AudioWaveform variant="ai" isActive barCount={5} />);
      act(() => jest.advanceTimersByTime(200));
      const heights = barHeights(container);
      expect(heights).toHaveLength(5);
      expect(heights.some((h) => h !== 4)).toBe(true);
      heights.forEach((h) => {
        expect(h).toBeGreaterThanOrEqual(3);
        expect(h).toBeLessThanOrEqual(17);
      });
    });

    it("drops back to flat bars and stops animating when it goes inactive", () => {
      const { container, rerender } = render(<AudioWaveform variant="ai" isActive barCount={5} />);
      act(() => jest.advanceTimersByTime(200));
      expect(barHeights(container).some((h) => h !== 4)).toBe(true);

      rerender(<AudioWaveform variant="ai" isActive={false} barCount={5} />);
      expect(barHeights(container)).toEqual([4, 4, 4, 4, 4]);

      act(() => jest.advanceTimersByTime(200));
      expect(barHeights(container)).toEqual([4, 4, 4, 4, 4]);
    });
  });

  describe('variant="user"', () => {
    const analyserData = new Uint8Array([255, 0, 128, 64]);

    it("maps analyser levels to bar heights while active (minimum 4px)", () => {
      const { container } = render(
        <AudioWaveform variant="user" isActive analyserData={analyserData} barCount={4} />
      );
      expect(barHeights(container)).toEqual([32, 4, (128 / 255) * 32, (64 / 255) * 32]);
    });

    it("renders flat bars while inactive", () => {
      const { container } = render(
        <AudioWaveform variant="user" isActive={false} analyserData={analyserData} barCount={4} />
      );
      expect(barHeights(container)).toEqual([4, 4, 4, 4]);
    });
  });
});
